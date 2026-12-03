-- 0455 — Recompra do mesmo fornecedor: referência do fornecedor, entradas de compra,
-- custo médio ponderado, margem mínima e vínculo entre cadastros. Nada é apagado:
-- entrada desfeita fica guardada com motivo e o custo anterior volta.

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS supplier_reference text;
COMMENT ON COLUMN public.products.supplier_reference IS 'Referência da peça no fornecedor; cadastros com a mesma referência ficam ligados (0455).';
GRANT SELECT (supplier_reference) ON public.products TO authenticated;
CREATE INDEX IF NOT EXISTS products_supplier_reference_idx
  ON public.products (upper(btrim(supplier_reference))) WHERE supplier_reference IS NOT NULL;

CREATE TABLE public.produto_compras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  tipo text NOT NULL DEFAULT 'compra' CHECK (tipo IN ('compra', 'saldo_anterior')),
  data_compra date NOT NULL,
  quantidade integer NOT NULL CHECK (quantidade > 0),
  custo_unit_cents integer NOT NULL CHECK (custo_unit_cents > 0),
  nota_numero text,
  observacao text,
  custo_base_cents integer,
  custo_pelo_banho_base boolean,
  custo_antes_cents integer,
  custo_depois_cents integer,
  preco_venda_cents integer,
  margem_depois numeric(10,2),
  margem_minima numeric(10,2),
  abaixo_da_margem boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  estornada_em timestamptz,
  estornada_por uuid,
  estorno_motivo text
);
GRANT ALL ON public.produto_compras TO service_role;
ALTER TABLE public.produto_compras ENABLE ROW LEVEL SECURITY;
CREATE INDEX produto_compras_product_idx ON public.produto_compras (product_id, data_compra DESC, created_at DESC);
CREATE INDEX produto_compras_supplier_idx ON public.produto_compras (supplier_id);
COMMENT ON TABLE public.produto_compras IS 'Entradas de compra por produto (0455). Sem acesso direto: leitura por produto_compras_ler, escrita por produto_compra_registrar/estornar. Não movimenta estoque.';

CREATE OR REPLACE FUNCTION public.produto_tem_compras(_product uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.produto_compras c
                  WHERE c.product_id = _product AND c.tipo = 'compra' AND c.estornada_em IS NULL);
$$;

CREATE OR REPLACE FUNCTION public.produto_estoque_total(_product uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(sum(b.quantity), 0)::integer
    FROM public.product_variants v JOIN public.stock_balances b ON b.variant_id = v.id
   WHERE v.product_id = _product;
$$;

-- Produto com entrada de compra: o custo é a média das entradas e não muda por outro caminho.
CREATE OR REPLACE FUNCTION public.products_custo_pelo_banho()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE pode boolean;
BEGIN
  -- camada só faz sentido para dourado e prata banhada
  IF NEW.banho_tipo IS NULL OR NEW.banho_tipo NOT IN ('dourado', 'prata_banhada') THEN NEW.banho_camada := NULL; END IF;

  IF coalesce(current_setting('lardan.custo_compra', true), '') = 'on' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND public.produto_tem_compras(NEW.id) THEN
    NEW.cost_price_cents := OLD.cost_price_cents;
    NEW.custo_pelo_banho := false;
    RETURN NEW;
  END IF;

  pode := NEW.custo_pelo_banho
          OR (TG_OP = 'INSERT' AND NEW.cost_price_cents IS NULL)
          OR (TG_OP = 'UPDATE' AND OLD.cost_price_cents IS NULL AND NOT OLD.custo_pelo_banho);
  IF pode AND NEW.raw_weight_grams IS NOT NULL AND NEW.banho_valor_grama_cents IS NOT NULL AND NEW.raw_piece_cost_cents IS NOT NULL THEN
    NEW.cost_price_cents := round(NEW.raw_weight_grams * NEW.banho_valor_grama_cents)::integer + NEW.raw_piece_cost_cents;
    NEW.custo_pelo_banho := true;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.catalog_margem_minima_get()
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT (public.can_view_costs(auth.uid()) OR public.has_capability(auth.uid(), 'product.manage')) THEN
    RAISE EXCEPTION 'Seu perfil não tem permissão para consultar a margem mínima.' USING errcode = '42501';
  END IF;
  RETURN (SELECT nullif(value->>'percent', '')::numeric FROM public.site_settings WHERE key = 'catalogo.margem_minima');
END $$;

CREATE OR REPLACE FUNCTION public.catalog_margem_minima_set(_percent numeric)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _v numeric := round(_percent, 2);
BEGIN
  IF NOT public.has_capability(auth.uid(), 'product.manage') THEN
    RAISE EXCEPTION 'Somente o perfil Master pode alterar a margem mínima.' USING errcode = '42501';
  END IF;
  IF _v IS NOT NULL AND (_v < 0 OR _v > 10000) THEN
    RAISE EXCEPTION 'Informe uma margem mínima entre 0%% e 10000%%.' USING errcode = '23514';
  END IF;
  INSERT INTO public.site_settings (key, value, is_public, updated_by, updated_at)
  VALUES ('catalogo.margem_minima', jsonb_build_object('percent', _v), false, auth.uid(), now())
  ON CONFLICT (key) DO UPDATE SET value = excluded.value, is_public = false, updated_by = auth.uid(), updated_at = now();
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'catalogo.margem_minima.alterar', 'site_settings', 'catalogo.margem_minima', jsonb_build_object('percent', _v));
  RETURN _v;
END $$;

-- Média ponderada das entradas ativas: (Σ qtd × custo) ÷ (Σ qtd). Uso interno.
CREATE OR REPLACE FUNCTION public.produto_custo_medio_aplicar(_product uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _q bigint; _v numeric; _m integer;
BEGIN
  SELECT sum(quantidade), sum(quantidade::numeric * custo_unit_cents) INTO _q, _v
    FROM public.produto_compras WHERE product_id = _product AND estornada_em IS NULL;
  IF coalesce(_q, 0) = 0 THEN RETURN NULL; END IF;
  _m := round(_v / _q)::integer;
  PERFORM set_config('lardan.custo_compra', 'on', true);
  UPDATE public.products SET cost_price_cents = _m, custo_pelo_banho = false WHERE id = _product;
  PERFORM set_config('lardan.custo_compra', 'off', true);
  RETURN _m;
END $$;

CREATE OR REPLACE FUNCTION public.produto_compras_ler(_product uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _p public.products%rowtype; _min numeric; _margem numeric; _linhas jsonb; _q bigint; _v numeric; _ult record; _n integer;
BEGIN
  IF NOT public.can_view_costs(auth.uid()) THEN
    RAISE EXCEPTION 'Seu perfil não tem permissão para consultar custos.' USING errcode = '42501';
  END IF;
  SELECT * INTO _p FROM public.products WHERE id = _product;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado.' USING errcode = 'P0002'; END IF;
  _min := (SELECT nullif(value->>'percent', '')::numeric FROM public.site_settings WHERE key = 'catalogo.margem_minima');
  IF coalesce(_p.cost_price_cents, 0) > 0 AND coalesce(_p.price_cents, 0) > 0 THEN
    _margem := round((_p.price_cents - _p.cost_price_cents)::numeric * 100 / _p.cost_price_cents, 2);
  END IF;
  SELECT sum(quantidade), sum(quantidade::numeric * custo_unit_cents), count(*) FILTER (WHERE tipo = 'compra')
    INTO _q, _v, _n FROM public.produto_compras WHERE product_id = _product AND estornada_em IS NULL;
  SELECT c.custo_unit_cents, c.data_compra INTO _ult FROM public.produto_compras c
   WHERE c.product_id = _product AND c.estornada_em IS NULL AND c.tipo = 'compra'
   ORDER BY c.data_compra DESC, c.created_at DESC LIMIT 1;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'tipo', c.tipo, 'data', c.data_compra, 'fornecedor_id', c.supplier_id, 'fornecedor', s.name,
      'quantidade', c.quantidade, 'custo_unit_cents', c.custo_unit_cents, 'nota', c.nota_numero, 'observacao', c.observacao,
      'custo_antes_cents', c.custo_antes_cents, 'custo_depois_cents', c.custo_depois_cents,
      'margem_depois', c.margem_depois, 'margem_minima', c.margem_minima, 'abaixo_da_margem', c.abaixo_da_margem,
      'lancado_por', pr.full_name, 'lancado_em', c.created_at,
      'estornada_em', c.estornada_em, 'estorno_motivo', c.estorno_motivo)
      ORDER BY c.data_compra DESC, c.created_at DESC), '[]'::jsonb) INTO _linhas
    FROM public.produto_compras c
    LEFT JOIN public.suppliers s ON s.id = c.supplier_id
    LEFT JOIN public.profiles pr ON pr.id = c.created_by
   WHERE c.product_id = _product;
  RETURN jsonb_build_object(
    'resumo', jsonb_build_object(
      'entradas', coalesce(_n, 0),
      'quantidade_total', coalesce(_q, 0),
      'valor_total_cents', coalesce(_v, 0),
      'custo_medio_cents', CASE WHEN coalesce(_n, 0) > 0 THEN round(_v / _q)::integer END,
      'ultimo_custo_cents', _ult.custo_unit_cents,
      'ultima_data', _ult.data_compra,
      'custo_atual_cents', _p.cost_price_cents,
      'preco_cents', _p.price_cents,
      'margem', _margem,
      'margem_minima', _min,
      'abaixo_da_margem', (_min IS NOT NULL AND _margem IS NOT NULL AND _margem < _min),
      'estoque_atual', public.produto_estoque_total(_product),
      'fornecedor_padrao_id', _p.raw_supplier_id),
    'linhas', _linhas);
END $$;

CREATE OR REPLACE FUNCTION public.produto_compra_registrar(
  _product uuid, _supplier uuid, _data date, _quantidade integer, _custo_unit_cents integer,
  _nota text DEFAULT NULL, _observacao text DEFAULT NULL, _chave uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _p public.products%rowtype; _base integer; _base_banho boolean; _tem boolean; _est integer; _novo integer;
        _min numeric; _margem numeric; _id uuid := coalesce(_chave, gen_random_uuid());
        _hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT (public.has_capability(auth.uid(), 'product.manage') AND public.can_view_costs(auth.uid())) THEN
    RAISE EXCEPTION 'Seu perfil não pode lançar entrada de compra.' USING errcode = '42501';
  END IF;
  SELECT * INTO _p FROM public.products WHERE id = _product FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado.' USING errcode = 'P0002'; END IF;
  IF EXISTS (SELECT 1 FROM public.produto_compras WHERE id = _id) THEN
    RETURN public.produto_compras_ler(_product);            -- mesmo clique repetido: nada novo
  END IF;
  IF _supplier IS NULL OR NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = _supplier) THEN
    RAISE EXCEPTION 'Escolha o fornecedor da compra.' USING errcode = '23514';
  END IF;
  IF _data IS NULL OR _data > _hoje OR _data < DATE '2000-01-01' THEN
    RAISE EXCEPTION 'Informe a data da compra (não pode ser futura).' USING errcode = '23514';
  END IF;
  IF coalesce(_quantidade, 0) <= 0 OR _quantidade > 1000000 THEN
    RAISE EXCEPTION 'Informe a quantidade comprada.' USING errcode = '23514';
  END IF;
  IF coalesce(_custo_unit_cents, 0) <= 0 THEN
    RAISE EXCEPTION 'Informe o custo unitário da compra.' USING errcode = '23514';
  END IF;

  _tem := public.produto_tem_compras(_product);
  IF _tem THEN
    SELECT custo_base_cents, custo_pelo_banho_base INTO _base, _base_banho FROM public.produto_compras
     WHERE product_id = _product AND estornada_em IS NULL ORDER BY created_at LIMIT 1;
  ELSE
    _base := _p.cost_price_cents; _base_banho := _p.custo_pelo_banho;
    _est := public.produto_estoque_total(_product);
    -- peças que já estavam na casa entram na média pelo custo que o produto tinha
    IF coalesce(_p.cost_price_cents, 0) > 0 AND _est > 0 THEN
      INSERT INTO public.produto_compras (product_id, tipo, data_compra, quantidade, custo_unit_cents, observacao,
        custo_base_cents, custo_pelo_banho_base, custo_antes_cents, created_by, created_at)
      VALUES (_product, 'saldo_anterior', _hoje, _est, _p.cost_price_cents,
        'Peças que já estavam no estoque, pelo custo anterior do cadastro.',
        _base, _base_banho, _p.cost_price_cents, auth.uid(), now() - interval '1 millisecond');
    END IF;
  END IF;

  INSERT INTO public.produto_compras (id, product_id, supplier_id, tipo, data_compra, quantidade, custo_unit_cents,
    nota_numero, observacao, custo_base_cents, custo_pelo_banho_base, custo_antes_cents, preco_venda_cents, created_by)
  VALUES (_id, _product, _supplier, 'compra', _data, _quantidade, _custo_unit_cents,
    nullif(btrim(coalesce(_nota, '')), ''), nullif(btrim(coalesce(_observacao, '')), ''),
    _base, _base_banho, _p.cost_price_cents, _p.price_cents, auth.uid());

  _novo := public.produto_custo_medio_aplicar(_product);
  _min := (SELECT nullif(value->>'percent', '')::numeric FROM public.site_settings WHERE key = 'catalogo.margem_minima');
  IF coalesce(_novo, 0) > 0 AND coalesce(_p.price_cents, 0) > 0 THEN
    _margem := round((_p.price_cents - _novo)::numeric * 100 / _novo, 2);
  END IF;
  UPDATE public.produto_compras SET custo_depois_cents = _novo, margem_depois = _margem, margem_minima = _min,
         abaixo_da_margem = (_min IS NOT NULL AND _margem IS NOT NULL AND _margem < _min)
   WHERE id = _id;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'catalogo.produto.compra', 'products', _product::text,
    jsonb_build_object('compra', _id, 'quantidade', _quantidade, 'custo_unit_cents', _custo_unit_cents,
      'custo_antes_cents', _p.cost_price_cents, 'custo_depois_cents', _novo));
  RETURN public.produto_compras_ler(_product);
END $$;

CREATE OR REPLACE FUNCTION public.produto_compra_estornar(_compra uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _c public.produto_compras%rowtype; _antes integer; _depois integer; _m text := btrim(coalesce(_motivo, ''));
BEGIN
  IF NOT (public.has_capability(auth.uid(), 'product.manage') AND public.can_view_costs(auth.uid())) THEN
    RAISE EXCEPTION 'Seu perfil não pode desfazer entrada de compra.' USING errcode = '42501';
  END IF;
  IF length(_m) < 3 THEN RAISE EXCEPTION 'Escreva o motivo para desfazer a entrada.' USING errcode = '23514'; END IF;
  SELECT * INTO _c FROM public.produto_compras WHERE id = _compra;
  IF NOT FOUND OR _c.tipo <> 'compra' THEN RAISE EXCEPTION 'Entrada de compra não encontrada.' USING errcode = 'P0002'; END IF;
  SELECT cost_price_cents INTO _antes FROM public.products WHERE id = _c.product_id FOR UPDATE;
  SELECT * INTO _c FROM public.produto_compras WHERE id = _compra;
  IF _c.estornada_em IS NOT NULL THEN RETURN public.produto_compras_ler(_c.product_id); END IF;

  UPDATE public.produto_compras SET estornada_em = now(), estornada_por = auth.uid(), estorno_motivo = _m WHERE id = _compra;
  IF public.produto_tem_compras(_c.product_id) THEN
    _depois := public.produto_custo_medio_aplicar(_c.product_id);
  ELSE
    -- última compra desfeita: o custo volta ao que era antes das entradas
    UPDATE public.produto_compras SET estornada_em = now(), estornada_por = auth.uid(),
           estorno_motivo = 'Automático: a última entrada de compra foi desfeita.'
     WHERE product_id = _c.product_id AND tipo = 'saldo_anterior' AND estornada_em IS NULL;
    PERFORM set_config('lardan.custo_compra', 'on', true);
    UPDATE public.products SET cost_price_cents = _c.custo_base_cents, custo_pelo_banho = coalesce(_c.custo_pelo_banho_base, false)
     WHERE id = _c.product_id;
    PERFORM set_config('lardan.custo_compra', 'off', true);
    _depois := _c.custo_base_cents;
  END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'catalogo.produto.compra.desfazer', 'products', _c.product_id::text,
    jsonb_build_object('compra', _compra, 'motivo', _m, 'custo_antes_cents', _antes, 'custo_depois_cents', _depois));
  RETURN public.produto_compras_ler(_c.product_id);
END $$;

-- Cadastros que usam a mesma referência do fornecedor (aviso "já existe" e vínculo entre etiquetas).
CREATE OR REPLACE FUNCTION public.produto_ref_fornecedor_buscar(_ref text, _exceto uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n text := upper(btrim(coalesce(_ref, ''))); _custos boolean; _estoque boolean;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'catalog.view') THEN
    RAISE EXCEPTION 'Seu perfil não tem acesso ao cadastro de produtos.' USING errcode = '42501';
  END IF;
  IF n = '' THEN RETURN '[]'::jsonb; END IF;
  _custos := public.can_view_costs(auth.uid());
  _estoque := public.has_capability(auth.uid(), 'stock.view');
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'nome', p.name, 'referencia', p.reference_code, 'codigo_legado', p.legacy_code,
      'status', p.status, 'preco_cents', p.price_cents, 'criado_em', p.created_at,
      'sem_estoque', e.est = 0,
      'estoque', CASE WHEN _estoque THEN e.est END,
      'custo_cents', CASE WHEN _custos THEN p.cost_price_cents END,
      'entradas', CASE WHEN _custos THEN (SELECT count(*) FROM public.produto_compras c
                        WHERE c.product_id = p.id AND c.tipo = 'compra' AND c.estornada_em IS NULL) END)
      ORDER BY p.created_at DESC), '[]'::jsonb)
    FROM public.products p
    CROSS JOIN LATERAL (SELECT public.produto_estoque_total(p.id) AS est) e
   WHERE upper(btrim(p.supplier_reference)) = n
     AND (_exceto IS NULL OR p.id <> _exceto)
     AND NOT ('demo-video' = ANY (coalesce(p.tags, '{}'::text[]))));
END $$;

CREATE OR REPLACE FUNCTION public.produto_ref_fornecedor_definir(_product uuid, _ref text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n text := nullif(upper(btrim(regexp_replace(coalesce(_ref, ''), '\s+', ' ', 'g'))), '');
BEGIN
  IF NOT public.has_capability(auth.uid(), 'product.manage') THEN
    RAISE EXCEPTION 'Somente o perfil Master pode criar ou editar produtos.' USING errcode = '42501';
  END IF;
  IF n IS NOT NULL AND length(n) > 60 THEN
    RAISE EXCEPTION 'Referência do fornecedor muito longa (até 60 caracteres).' USING errcode = '23514';
  END IF;
  UPDATE public.products SET supplier_reference = n, updated_at = now()
   WHERE id = _product AND supplier_reference IS DISTINCT FROM n;
  IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM public.products WHERE id = _product) THEN
    RAISE EXCEPTION 'Produto não encontrado.' USING errcode = 'P0002';
  END IF;
  RETURN jsonb_build_object('referencia_fornecedor', n,
    'vinculados', CASE WHEN n IS NULL THEN '[]'::jsonb ELSE public.produto_ref_fornecedor_buscar(n, _product) END);
END $$;

REVOKE ALL ON FUNCTION public.produto_custo_medio_aplicar(uuid), public.produto_estoque_total(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.produto_custo_medio_aplicar(uuid), public.produto_estoque_total(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.produto_tem_compras(uuid), public.catalog_margem_minima_get(), public.catalog_margem_minima_set(numeric),
  public.produto_compras_ler(uuid), public.produto_compra_registrar(uuid, uuid, date, integer, integer, text, text, uuid),
  public.produto_compra_estornar(uuid, text), public.produto_ref_fornecedor_buscar(text, uuid),
  public.produto_ref_fornecedor_definir(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.produto_tem_compras(uuid), public.catalog_margem_minima_get(), public.catalog_margem_minima_set(numeric),
  public.produto_compras_ler(uuid), public.produto_compra_registrar(uuid, uuid, date, integer, integer, text, text, uuid),
  public.produto_compra_estornar(uuid, text), public.produto_ref_fornecedor_buscar(text, uuid),
  public.produto_ref_fornecedor_definir(uuid, text) TO authenticated, service_role;

-- Busca geral de peças também acha pela referência do fornecedor.
CREATE OR REPLACE FUNCTION public.pecas_buscar(_termo text, _limite integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  t text := btrim(regexp_replace(coalesce(_termo, ''), '[%_,()]', ' ', 'g'));
  n text;
  lim int := least(greatest(coalesce(_limite, 30), 1), 60);
  res jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre para buscar peças.' USING errcode = '42501'; END IF;
  n := public.cidade_norm(t);
  SELECT coalesce(jsonb_agg(to_jsonb(x) - 'ordem' ORDER BY x.ordem, x.produto, x.label), '[]'::jsonb) INTO res
  FROM (
    SELECT v.id, v.product_id, p.name AS produto, v.label, v.sku, v.barcode,
      coalesce(nullif(v.reference_code, ''), p.reference_code) AS referencia,
      v.size AS tamanho,
      p.supplier_reference AS ref_fornecedor,
      CASE
        WHEN length(t) >= 2 AND (coalesce(v.barcode, '') = t
          OR upper(coalesce(nullif(v.reference_code, ''), p.reference_code, '')) = upper(t)
          OR upper(coalesce(v.sku, '')) = upper(t)) THEN 0
        WHEN length(t) >= 2 AND (upper(coalesce(nullif(v.reference_code, ''), p.reference_code, '')) LIKE upper(t) || '%'
          OR coalesce(v.barcode, '') LIKE t || '%') THEN 1
        ELSE 2
      END AS ordem
    FROM public.product_variants v
    JOIN public.products p ON p.id = v.product_id
    WHERE v.is_active
      AND NOT ('demo-video' = ANY (coalesce(p.tags, '{}'::text[])))
      AND (
        length(t) < 2
        OR upper(coalesce(v.reference_code, '')) LIKE '%' || upper(t) || '%'
        OR upper(coalesce(p.reference_code, '')) LIKE '%' || upper(t) || '%'
        OR coalesce(v.barcode, '') LIKE t || '%'
        OR upper(coalesce(v.sku, '')) LIKE '%' || upper(t) || '%'
        OR upper(coalesce(p.internal_code, '')) LIKE '%' || upper(t) || '%'
        OR upper(coalesce(p.supplier_reference, '')) LIKE '%' || upper(t) || '%'
        OR NOT EXISTS (
          SELECT 1 FROM unnest(string_to_array(n, ' ')) w
          WHERE w <> '' AND public.cidade_norm(p.name || ' ' || coalesce(v.label, '') || ' ' || coalesce(nullif(v.reference_code, ''), p.reference_code, '')) NOT LIKE '%' || w || '%')
      )
    ORDER BY 10, p.name, v.label
    LIMIT lim
  ) x;
  RETURN res;
END
$function$;