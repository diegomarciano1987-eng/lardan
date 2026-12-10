CREATE SEQUENCE IF NOT EXISTS public.comercial_item_seq;

CREATE TABLE public.comercial_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE,
  nome text NOT NULL,
  tipo text NOT NULL DEFAULT 'outro' CHECK (tipo IN ('sacola','embalagem','caixa','brinde','impresso','outro')),
  unidade text NOT NULL DEFAULT 'un',
  saldo integer NOT NULL DEFAULT 0 CHECK (saldo >= 0),
  custo_medio_cents bigint NOT NULL DEFAULT 0 CHECK (custo_medio_cents >= 0),
  minimo integer NOT NULL DEFAULT 0 CHECK (minimo >= 0),
  observacao text,
  ativo boolean NOT NULL DEFAULT true,
  created_by uuid, updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX comercial_itens_nome_unico ON public.comercial_itens (lower(btrim(nome))) WHERE ativo;

CREATE TABLE public.comercial_movimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.comercial_itens(id),
  tipo text NOT NULL CHECK (tipo IN ('entrada','consumo','ajuste','estorno')),
  quantidade integer NOT NULL CHECK (quantidade <> 0),
  saldo_apos integer NOT NULL,
  custo_unit_cents bigint NOT NULL DEFAULT 0,
  cycle_id uuid REFERENCES public.kit_cycles(id),
  party_id uuid REFERENCES public.parties(id),
  fornecedor text, documento text, observacao text,
  estorno_de uuid REFERENCES public.comercial_movimentos(id),
  idempotency_key text UNIQUE,
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comercial_mov_item ON public.comercial_movimentos (item_id, created_at DESC);
CREATE INDEX comercial_mov_ciclo ON public.comercial_movimentos (cycle_id) WHERE cycle_id IS NOT NULL;
CREATE INDEX comercial_mov_party ON public.comercial_movimentos (party_id) WHERE party_id IS NOT NULL;
CREATE UNIQUE INDEX comercial_mov_estorno_unico ON public.comercial_movimentos (estorno_de) WHERE estorno_de IS NOT NULL;

ALTER TABLE public.comercial_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comercial_movimentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.comercial_itens, public.comercial_movimentos FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.comercial_itens, public.comercial_movimentos TO service_role;
GRANT USAGE ON SEQUENCE public.comercial_item_seq TO service_role;

-- movimentos nunca mudam nem somem
CREATE FUNCTION public.comercial_mov_imutavel() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Movimento do estoque comercial não pode ser alterado nem apagado; use o estorno.'; END $$;
CREATE TRIGGER comercial_mov_imutavel BEFORE UPDATE OR DELETE ON public.comercial_movimentos
  FOR EACH ROW EXECUTE FUNCTION public.comercial_mov_imutavel();

CREATE FUNCTION public.comercial_pode(_acao text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND CASE _acao
    WHEN 'ver' THEN public.has_capability(auth.uid(),'stock.view') OR public.has_capability(auth.uid(),'kit.manage') OR public.has_capability(auth.uid(),'kit.view')
    WHEN 'gerir' THEN public.has_capability(auth.uid(),'stock.operate')
    WHEN 'ajustar' THEN public.has_capability(auth.uid(),'stock.adjust')
    WHEN 'maleta' THEN public.has_capability(auth.uid(),'kit.manage')
    ELSE false END IS TRUE
$$;
REVOKE ALL ON FUNCTION public.comercial_pode(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.comercial_pode(text) TO authenticated, service_role;

-- núcleo: trava o item, confere o saldo e grava o movimento
CREATE FUNCTION public.comercial_mov_gravar(_item uuid, _tipo text, _qtd integer, _custo bigint, _cycle uuid, _party uuid,
  _fornecedor text, _documento text, _obs text, _estorno_de uuid, _chave text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i public.comercial_itens; novo integer; mid uuid; custo bigint;
BEGIN
  SELECT * INTO i FROM public.comercial_itens WHERE id = _item FOR UPDATE;
  IF i.id IS NULL THEN RAISE EXCEPTION 'Item do estoque comercial não encontrado.'; END IF;
  novo := i.saldo + _qtd;
  IF novo < 0 THEN
    RAISE EXCEPTION 'Saldo insuficiente de "%": tem % e a saída pede %. Dê entrada antes.', i.nome, i.saldo, -_qtd;
  END IF;
  custo := CASE WHEN _tipo = 'entrada' THEN coalesce(_custo, 0) ELSE coalesce(_custo, i.custo_medio_cents) END;
  INSERT INTO public.comercial_movimentos (item_id, tipo, quantidade, saldo_apos, custo_unit_cents, cycle_id, party_id,
    fornecedor, documento, observacao, estorno_de, idempotency_key, actor_user_id)
  VALUES (_item, _tipo, _qtd, novo, custo, _cycle, _party, nullif(btrim(_fornecedor),''), nullif(btrim(_documento),''),
    nullif(btrim(_obs),''), _estorno_de, _chave, auth.uid())
  RETURNING id INTO mid;
  UPDATE public.comercial_itens SET saldo = novo,
    custo_medio_cents = CASE WHEN _tipo = 'entrada' AND novo > 0
      THEN round((i.saldo::numeric * i.custo_medio_cents + _qtd::numeric * custo) / novo)::bigint ELSE custo_medio_cents END,
    updated_at = now(), updated_by = auth.uid()
   WHERE id = _item;
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.comercial_mov_gravar(uuid,text,integer,bigint,uuid,uuid,text,text,text,uuid,text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.comercial_itens_lista(_busca text DEFAULT NULL, _inativos boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE custo boolean;
BEGIN
  IF NOT public.comercial_pode('ver') THEN RAISE EXCEPTION 'Sem permissão para ver o estoque comercial.' USING errcode='42501'; END IF;
  custo := public.has_capability(auth.uid(),'stock.cost.view') IS TRUE;
  RETURN jsonb_build_object(
    'pode_gerir', public.comercial_pode('gerir'), 'pode_ajustar', public.comercial_pode('ajustar'), 've_custo', custo,
    'itens', coalesce((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'codigo', i.codigo, 'nome', i.nome, 'tipo', i.tipo,
        'unidade', i.unidade, 'saldo', i.saldo, 'minimo', i.minimo, 'ativo', i.ativo, 'observacao', i.observacao,
        'custo_medio_cents', CASE WHEN custo THEN i.custo_medio_cents END,
        'valor_estoque_cents', CASE WHEN custo THEN i.saldo * i.custo_medio_cents END,
        'enviado_30d', (SELECT coalesce(-sum(m.quantidade),0) FROM public.comercial_movimentos m
                         WHERE m.item_id = i.id AND (m.tipo = 'consumo' OR (m.tipo='estorno' AND m.cycle_id IS NOT NULL)) AND m.created_at >= now() - interval '30 days'),
        'ultima_entrada', (SELECT max(m.created_at) FROM public.comercial_movimentos m WHERE m.item_id = i.id AND m.tipo = 'entrada'))
        ORDER BY i.ativo DESC, i.nome)
      FROM public.comercial_itens i
      WHERE (_inativos OR i.ativo)
        AND (coalesce(btrim(_busca),'') = '' OR public.busca_casa(i.nome || ' ' || i.codigo, _busca))), '[]'::jsonb));
END $$;

CREATE FUNCTION public.comercial_item_salvar(_id uuid, _dados jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i public.comercial_itens; antes jsonb; nome text := btrim(coalesce(_dados->>'nome',''));
BEGIN
  IF NOT public.comercial_pode('gerir') THEN RAISE EXCEPTION 'Sem permissão para cadastrar itens do estoque comercial.' USING errcode='42501'; END IF;
  IF length(nome) < 2 THEN RAISE EXCEPTION 'Informe o nome do item.'; END IF;
  IF length(nome) > 120 THEN RAISE EXCEPTION 'Nome muito longo (até 120 letras).'; END IF;
  IF coalesce(_dados->>'tipo','outro') NOT IN ('sacola','embalagem','caixa','brinde','impresso','outro') THEN RAISE EXCEPTION 'Tipo de item inválido.'; END IF;
  IF coalesce((_dados->>'minimo')::integer, 0) < 0 THEN RAISE EXCEPTION 'Estoque mínimo inválido.'; END IF;
  IF EXISTS (SELECT 1 FROM public.comercial_itens x WHERE x.ativo AND lower(btrim(x.nome)) = lower(nome) AND x.id IS DISTINCT FROM _id)
     AND coalesce((_dados->>'ativo')::boolean, true) THEN
    RAISE EXCEPTION 'Já existe um item ativo com este nome.';
  END IF;
  IF _id IS NULL THEN
    INSERT INTO public.comercial_itens (codigo, nome, tipo, unidade, minimo, observacao, created_by, updated_by)
    VALUES ('EC-' || lpad(nextval('public.comercial_item_seq')::text, 5, '0'), nome, coalesce(_dados->>'tipo','outro'),
      coalesce(nullif(btrim(_dados->>'unidade'),''),'un'), coalesce((_dados->>'minimo')::integer,0), nullif(btrim(_dados->>'observacao'),''), auth.uid(), auth.uid())
    RETURNING * INTO i;
  ELSE
    SELECT to_jsonb(x) INTO antes FROM public.comercial_itens x WHERE x.id = _id FOR UPDATE;
    IF antes IS NULL THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
    UPDATE public.comercial_itens SET nome = nome_novo.v, tipo = coalesce(_dados->>'tipo', tipo),
      unidade = coalesce(nullif(btrim(_dados->>'unidade'),''), unidade), minimo = coalesce((_dados->>'minimo')::integer, minimo),
      observacao = CASE WHEN _dados ? 'observacao' THEN nullif(btrim(_dados->>'observacao'),'') ELSE observacao END,
      ativo = coalesce((_dados->>'ativo')::boolean, ativo), updated_at = now(), updated_by = auth.uid()
     FROM (SELECT nome AS v) nome_novo WHERE id = _id RETURNING comercial_itens.* INTO i;
  END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), CASE WHEN _id IS NULL THEN 'estoque_comercial.item.criar' ELSE 'estoque_comercial.item.alterar' END,
    'comercial_itens', i.id::text, jsonb_build_object('antes', antes, 'depois', to_jsonb(i)));
  RETURN jsonb_build_object('id', i.id, 'codigo', i.codigo);
END $$;

CREATE FUNCTION public.comercial_entrada(_item uuid, _qtd integer, _custo_unit_cents bigint, _fornecedor text, _documento text, _obs text, _chave text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mid uuid; ja public.comercial_movimentos;
BEGIN
  IF NOT public.comercial_pode('gerir') THEN RAISE EXCEPTION 'Sem permissão para dar entrada no estoque comercial.' USING errcode='42501'; END IF;
  IF coalesce(_qtd,0) <= 0 OR _qtd > 100000 THEN RAISE EXCEPTION 'Informe a quantidade da entrada.'; END IF;
  IF coalesce(_custo_unit_cents,0) < 0 THEN RAISE EXCEPTION 'Custo inválido.'; END IF;
  IF coalesce(btrim(_chave),'') = '' THEN RAISE EXCEPTION 'Entrada sem chave de repetição.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('comercial:' || _chave, 0));
  SELECT * INTO ja FROM public.comercial_movimentos WHERE idempotency_key = _chave;
  IF ja.id IS NOT NULL THEN RETURN jsonb_build_object('movimento', ja.id, 'repetida', true, 'saldo', ja.saldo_apos); END IF;
  mid := public.comercial_mov_gravar(_item, 'entrada', _qtd, coalesce(_custo_unit_cents,0), NULL, NULL, _fornecedor, _documento, _obs, NULL, _chave);
  RETURN jsonb_build_object('movimento', mid, 'repetida', false, 'saldo', (SELECT saldo FROM public.comercial_itens WHERE id = _item));
END $$;

CREATE FUNCTION public.comercial_ajuste(_item uuid, _contado integer, _motivo text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE atual integer; mid uuid;
BEGIN
  IF NOT public.comercial_pode('ajustar') THEN RAISE EXCEPTION 'Sem permissão para ajustar o estoque comercial.' USING errcode='42501'; END IF;
  IF _contado IS NULL OR _contado < 0 THEN RAISE EXCEPTION 'Informe a quantidade contada.'; END IF;
  IF length(btrim(coalesce(_motivo,''))) < 5 THEN RAISE EXCEPTION 'Explique o motivo do ajuste.'; END IF;
  SELECT saldo INTO atual FROM public.comercial_itens WHERE id = _item FOR UPDATE;
  IF atual IS NULL THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
  IF atual = _contado THEN RETURN jsonb_build_object('sem_diferenca', true, 'saldo', atual); END IF;
  mid := public.comercial_mov_gravar(_item, 'ajuste', _contado - atual, NULL, NULL, NULL, NULL, NULL, _motivo, NULL, NULL);
  RETURN jsonb_build_object('movimento', mid, 'saldo', _contado, 'diferenca', _contado - atual);
END $$;

CREATE FUNCTION public.comercial_movimentos_lista(_item uuid DEFAULT NULL, _limite integer DEFAULT 200) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE custo boolean;
BEGIN
  IF NOT public.comercial_pode('ver') THEN RAISE EXCEPTION 'Sem permissão para ver o estoque comercial.' USING errcode='42501'; END IF;
  custo := public.has_capability(auth.uid(),'stock.cost.view') IS TRUE;
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.created_at DESC) FROM (
    SELECT m.id, m.created_at, m.tipo, m.quantidade, m.saldo_apos, m.fornecedor, m.documento, m.observacao, m.cycle_id, m.party_id,
      i.codigo AS item_codigo, i.nome AS item, i.unidade,
      CASE WHEN custo THEN m.custo_unit_cents END AS custo_unit_cents,
      k.code AS maleta, r.numero AS remessa, p.display_name AS pessoa, p.code AS pessoa_codigo,
      (SELECT pr.display_name FROM public.profiles pr WHERE pr.id = m.actor_user_id) AS autor,
      EXISTS (SELECT 1 FROM public.comercial_movimentos e WHERE e.estorno_de = m.id) AS estornado
    FROM public.comercial_movimentos m JOIN public.comercial_itens i ON i.id = m.item_id
    LEFT JOIN public.kit_cycles c ON c.id = m.cycle_id LEFT JOIN public.kits k ON k.id = c.kit_id
    LEFT JOIN public.remessas r ON r.id = c.remessa_id LEFT JOIN public.parties p ON p.id = m.party_id
    WHERE (_item IS NULL OR m.item_id = _item)
      AND (m.cycle_id IS NULL OR public.has_capability(auth.uid(),'stock.view') IS TRUE OR public.kit_cycle_in_scope(m.cycle_id))
    ORDER BY m.created_at DESC LIMIT least(greatest(coalesce(_limite,200),1),500)) x), '[]'::jsonb);
END $$;

-- maleta: o que já foi e o que dá para mandar
CREATE FUNCTION public.comercial_maleta_ler(_cycle uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.kit_cycles; custo boolean;
BEGIN
  IF NOT public.comercial_pode('ver') OR NOT coalesce(public.kit_cycle_in_scope(_cycle), false) THEN
    RAISE EXCEPTION 'Sem permissão para ver os itens comerciais desta maleta.' USING errcode='42501';
  END IF;
  SELECT * INTO c FROM public.kit_cycles WHERE id = _cycle;
  custo := public.has_capability(auth.uid(),'stock.cost.view') IS TRUE;
  RETURN jsonb_build_object(
    'pode_adicionar', public.comercial_pode('maleta') AND c.status::text NOT IN ('rascunho','cancelada'),
    've_custo', custo,
    'enviados', coalesce((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'created_at', m.created_at, 'item_id', m.item_id, 'item', i.nome,
        'codigo', i.codigo, 'unidade', i.unidade, 'quantidade', -m.quantidade, 'observacao', m.observacao,
        'custo_cents', CASE WHEN custo THEN -m.quantidade * m.custo_unit_cents END,
        'autor', (SELECT pr.display_name FROM public.profiles pr WHERE pr.id = m.actor_user_id),
        'estornado', EXISTS (SELECT 1 FROM public.comercial_movimentos e WHERE e.estorno_de = m.id)) ORDER BY m.created_at)
      FROM public.comercial_movimentos m JOIN public.comercial_itens i ON i.id = m.item_id
      WHERE m.cycle_id = _cycle AND m.tipo = 'consumo'), '[]'::jsonb),
    'disponiveis', coalesce((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'codigo', i.codigo, 'nome', i.nome, 'tipo', i.tipo,
        'unidade', i.unidade, 'saldo', i.saldo) ORDER BY i.nome) FROM public.comercial_itens i WHERE i.ativo), '[]'::jsonb));
END $$;

CREATE FUNCTION public.comercial_maleta_adicionar(_cycle uuid, _itens jsonb, _obs text, _chave text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.kit_cycles; it jsonb; n integer := 0; total integer := 0; destino uuid; q integer;
BEGIN
  IF NOT public.comercial_pode('maleta') OR NOT coalesce(public.kit_cycle_in_scope(_cycle), false) THEN
    RAISE EXCEPTION 'Sem permissão para adicionar itens comerciais a esta maleta.' USING errcode='42501';
  END IF;
  IF coalesce(btrim(_chave),'') = '' THEN RAISE EXCEPTION 'Operação sem chave de repetição.'; END IF;
  IF jsonb_typeof(_itens) <> 'array' OR jsonb_array_length(_itens) = 0 THEN RAISE EXCEPTION 'Escolha ao menos um item.'; END IF;
  IF jsonb_array_length(_itens) > 50 THEN RAISE EXCEPTION 'Itens demais em um único envio.'; END IF;
  SELECT * INTO c FROM public.kit_cycles WHERE id = _cycle FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Maleta não encontrada.'; END IF;
  IF c.status::text IN ('rascunho','cancelada') THEN RAISE EXCEPTION 'Esta maleta não aceita itens comerciais na situação atual.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('comercial:' || _chave, 0));
  IF EXISTS (SELECT 1 FROM public.comercial_movimentos WHERE idempotency_key LIKE _chave || ':%') THEN
    RETURN jsonb_build_object('repetida', true);
  END IF;
  destino := coalesce(c.consultora_party_id, c.custodian_party_id, c.representante_party_id);
  FOR it IN SELECT * FROM jsonb_array_elements(_itens) LOOP
    n := n + 1; q := coalesce((it->>'quantidade')::integer, 0);
    IF q <= 0 OR q > 10000 THEN RAISE EXCEPTION 'Quantidade inválida no item %.', n; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.comercial_itens WHERE id = (it->>'item_id')::uuid AND ativo) THEN
      RAISE EXCEPTION 'Item % não está ativo no estoque comercial.', n;
    END IF;
    PERFORM public.comercial_mov_gravar((it->>'item_id')::uuid, 'consumo', -q, NULL, _cycle, destino, NULL, NULL, _obs, NULL, _chave || ':' || n);
    total := total + q;
  END LOOP;
  INSERT INTO public.kit_events (cycle_id, kind, actor_user_id, payload)
  VALUES (_cycle, 'maleta.consumo_comercial', auth.uid(), jsonb_build_object('itens', n, 'quantidade', total, 'destino', destino, 'detalhe', _itens));
  RETURN jsonb_build_object('repetida', false, 'itens', n, 'quantidade', total);
END $$;

CREATE FUNCTION public.comercial_maleta_estornar(_movimento uuid, _motivo text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.comercial_movimentos; mid uuid;
BEGIN
  SELECT * INTO m FROM public.comercial_movimentos WHERE id = _movimento;
  IF m.id IS NULL OR m.tipo <> 'consumo' OR m.cycle_id IS NULL THEN RAISE EXCEPTION 'Envio não encontrado.'; END IF;
  IF NOT public.comercial_pode('maleta') OR NOT coalesce(public.kit_cycle_in_scope(m.cycle_id), false) THEN
    RAISE EXCEPTION 'Sem permissão para estornar este envio.' USING errcode='42501';
  END IF;
  IF length(btrim(coalesce(_motivo,''))) < 5 THEN RAISE EXCEPTION 'Explique o motivo do estorno.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('comercial-est:' || _movimento::text, 0));
  IF EXISTS (SELECT 1 FROM public.comercial_movimentos WHERE estorno_de = _movimento) THEN RAISE EXCEPTION 'Este envio já foi estornado.'; END IF;
  mid := public.comercial_mov_gravar(m.item_id, 'estorno', -m.quantidade, m.custo_unit_cents, m.cycle_id, m.party_id, NULL, NULL, _motivo, m.id, NULL);
  INSERT INTO public.kit_events (cycle_id, kind, actor_user_id, payload)
  VALUES (m.cycle_id, 'maleta.consumo_comercial.estorno', auth.uid(), jsonb_build_object('movimento', m.id, 'estorno', mid, 'quantidade', -m.quantidade, 'motivo', btrim(_motivo)));
  RETURN jsonb_build_object('estorno', mid);
END $$;

-- cockpit da consultora: tudo o que ela recebeu
CREATE FUNCTION public.consultora_consumo_comercial(_party uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE custo boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.cob_pode(auth.uid()) IS TRUE OR public.has_capability(auth.uid(),'registry.finance.view') IS TRUE
     OR public.has_capability(auth.uid(),'stock.view') IS TRUE
     OR (public.has_capability(auth.uid(),'kit.view') IS TRUE AND public.colab_party_ok(_party) IS TRUE)) THEN
    RAISE EXCEPTION 'Sem permissão para ver o consumo comercial.' USING errcode='42501';
  END IF;
  custo := public.has_capability(auth.uid(),'stock.cost.view') IS TRUE;
  RETURN (WITH base AS (
      SELECT m.*, i.nome, i.codigo, i.unidade, i.tipo AS item_tipo, k.code AS maleta, r.numero AS remessa,
             EXISTS (SELECT 1 FROM public.comercial_movimentos e WHERE e.estorno_de = m.id) AS estornado
        FROM public.comercial_movimentos m JOIN public.comercial_itens i ON i.id = m.item_id
        LEFT JOIN public.kit_cycles c ON c.id = m.cycle_id LEFT JOIN public.kits k ON k.id = c.kit_id LEFT JOIN public.remessas r ON r.id = c.remessa_id
       WHERE m.tipo = 'consumo' AND (m.party_id = _party OR c.consultora_party_id = _party))
    SELECT jsonb_build_object('ve_custo', custo,
      'total_itens', coalesce((SELECT -sum(quantidade) FROM base WHERE NOT estornado), 0),
      'total_custo_cents', CASE WHEN custo THEN coalesce((SELECT -sum(quantidade * custo_unit_cents) FROM base WHERE NOT estornado), 0) END,
      'por_item', coalesce((SELECT jsonb_agg(x ORDER BY x.quantidade DESC) FROM (SELECT nome AS item, codigo, unidade, -sum(quantidade) AS quantidade,
            CASE WHEN custo THEN -sum(quantidade * custo_unit_cents) END AS custo_cents FROM base WHERE NOT estornado GROUP BY nome, codigo, unidade) x), '[]'::jsonb),
      'linhas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'created_at', created_at, 'item', nome, 'codigo', codigo, 'unidade', unidade,
            'quantidade', -quantidade, 'custo_cents', CASE WHEN custo THEN -quantidade * custo_unit_cents END, 'cycle_id', cycle_id,
            'maleta', maleta, 'remessa', remessa, 'observacao', observacao, 'estornado', estornado,
            'autor', (SELECT pr.display_name FROM public.profiles pr WHERE pr.id = base.actor_user_id)) ORDER BY created_at DESC) FROM base), '[]'::jsonb)));
END $$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['comercial_itens_lista(text,boolean)','comercial_item_salvar(uuid,jsonb)','comercial_entrada(uuid,integer,bigint,text,text,text,text)',
    'comercial_ajuste(uuid,integer,text)','comercial_movimentos_lista(uuid,integer)','comercial_maleta_ler(uuid)',
    'comercial_maleta_adicionar(uuid,jsonb,text,text)','comercial_maleta_estornar(uuid,text)','consultora_consumo_comercial(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END $$;