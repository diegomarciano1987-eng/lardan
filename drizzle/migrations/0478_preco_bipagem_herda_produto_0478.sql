-- 0478 — o leitor de montagem devolve o MESMO preço que kit_item_upsert grava (kit_reference_price):
-- lista pública > preço da variação > preço do produto. Antes devolvia v.price_cents cru, que é nulo
-- na variação padrão de produto novo (herda do produto) e a tela mostrava R$ 0,00.

CREATE OR REPLACE FUNCTION public.anel_aro_variante(_product uuid, _tamanho text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r jsonb; v public.product_variants; p public.products;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'catalog.view') AND NOT public.has_capability(auth.uid(), 'stock.operate') THEN
    RAISE EXCEPTION 'Sem permissão para consultar peças.' USING errcode = '42501';
  END IF;
  r := public.anel_aro_garantir(_product, _tamanho, 'aro escolhido: ' || coalesce(_tamanho,''), false, 'escolha');
  IF coalesce((r->>'precisa_criar')::boolean, false) THEN
    IF NOT public.anel_pode_registrar_aro() THEN
      RAISE EXCEPTION 'Sem permissão para registrar o tamanho do anel.' USING errcode = '42501';
    END IF;
    r := public.anel_aro_garantir(_product, _tamanho, 'aro escolhido: ' || coalesce(_tamanho,''), true, 'escolha');
  END IF;
  SELECT * INTO v FROM public.product_variants WHERE id = (r->>'variant_id')::uuid;
  SELECT * INTO p FROM public.products WHERE id = v.product_id;
  RETURN jsonb_build_object('encontrado', true, 'product_id', p.id, 'produto', p.name, 'variant_id', v.id,
    'variante', v.label, 'tamanho', r->>'tamanho', 'barcode', v.barcode, 'codigo_lido', v.barcode, 'unidade', false,
    'forma', 'anel_tamanho', 'variante_criada', coalesce((r->>'criada')::boolean, false),
    'codigo_proprio', coalesce((r->>'codigo_proprio')::boolean, false),
    'categoria_nome', public.categoria_por_nome(p.name), 'preco_cents', public.kit_reference_price(v.id));
END $function$;

CREATE OR REPLACE FUNCTION public.barcode_resolver(_code text, _criar boolean DEFAULT false, _interativo boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  bruto text := upper(btrim(coalesce(_code,'')));
  sem_u text; unidade boolean := false;
  v public.product_variants; p public.products; cat text; criada boolean := false; proprio boolean := false;
  forma text := 'exato';
  p2 uuid; b2 text; t2 text; p1 uuid; b1 text; t1 text;
  alvo uuid; tam text; base text; r jsonb;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'catalog.view') AND NOT public.has_capability(auth.uid(), 'stock.operate') THEN
    RAISE EXCEPTION 'Sem permissão para consultar peças.' USING errcode = '42501';
  END IF;
  IF bruto = '' THEN RETURN jsonb_build_object('encontrado', false, 'motivo', 'Código vazio'); END IF;
  sem_u := bruto;
  IF bruto ~ '[0-9]U$' THEN sem_u := left(bruto, length(bruto) - 1); unidade := true; END IF;

  SELECT pv.* INTO v FROM public.product_variants pv
   WHERE pv.is_active AND upper(pv.barcode) IN (bruto, sem_u)
   ORDER BY (upper(pv.barcode) = bruto) DESC, pv.is_default DESC LIMIT 1;
  IF v.id IS NOT NULL THEN
    forma := CASE WHEN upper(v.barcode) = bruto THEN 'exato' ELSE 'unidade' END;
  ELSE
    SELECT pv.* INTO v FROM public.product_variants pv JOIN public.products pp ON pp.id = pv.product_id
     WHERE pv.is_active AND (upper(pv.sku) IN (bruto, sem_u) OR upper(pv.reference_code) IN (bruto, sem_u)
        OR upper(pp.internal_code) IN (bruto, sem_u) OR upper(pp.barcode) IN (bruto, sem_u)
        OR upper(pp.reference_code) IN (bruto, sem_u))
     ORDER BY pv.is_default DESC, pv.position LIMIT 1;
    IF v.id IS NOT NULL THEN forma := 'referencia'; END IF;
  END IF;

  IF v.id IS NOT NULL THEN
    -- Base de anel lida (ou referência digitada) sem aro: na montagem, pergunta o aro em vez de entrar sem tamanho.
    IF _interativo AND v.size IS NULL AND public.anel_eh_produto(v.product_id) THEN
      SELECT * INTO p FROM public.products WHERE id = v.product_id;
      IF NOT public.anel_ajustavel(p.name) AND NOT public.anel_ajustavel(v.label) THEN
        RETURN jsonb_build_object('encontrado', true, 'pede_aro', true, 'product_id', p.id, 'produto', p.name,
          'variant_id_base', v.id, 'variante', v.label, 'codigo_base', v.barcode, 'codigo_lido', bruto, 'forma', forma,
          'preco_cents', public.kit_reference_price(v.id), 'categoria_nome', public.categoria_por_nome(p.name),
          'aros_existentes', coalesce((SELECT jsonb_agg(public.anel_tamanho_norm(x.size) ORDER BY public.anel_tamanho_norm(x.size))
                                         FROM public.product_variants x
                                        WHERE x.product_id = p.id AND x.is_active AND public.anel_tamanho_norm(x.size) IS NOT NULL), '[]'::jsonb));
      END IF;
    END IF;
  ELSIF sem_u ~ '^[0-9]{3,}$' THEN
    -- Anel com aro no fim do código: base + 2 dígitos (1846104) ou base + 1 dígito (184614).
    b2 := left(sem_u, length(sem_u) - 2); t2 := public.anel_tamanho_norm(right(sem_u, 2));
    IF t2 IS NOT NULL THEN
      SELECT pv.product_id INTO p2 FROM public.product_variants pv
       WHERE pv.is_active AND pv.barcode = b2 AND public.anel_eh_produto(pv.product_id)
       ORDER BY pv.is_default DESC LIMIT 1;
    END IF;
    b1 := left(sem_u, length(sem_u) - 1); t1 := public.anel_tamanho_norm(right(sem_u, 1));
    IF t1 IS NOT NULL THEN
      SELECT pv.product_id INTO p1 FROM public.product_variants pv
       WHERE pv.is_active AND pv.barcode = b1 AND public.anel_eh_produto(pv.product_id)
       ORDER BY pv.is_default DESC LIMIT 1;
    END IF;
    IF p2 IS NOT NULL AND p1 IS NOT NULL AND _interativo THEN
      RETURN jsonb_build_object('encontrado', true, 'ambiguo', true, 'codigo_lido', bruto, 'opcoes', jsonb_build_array(
        jsonb_build_object('product_id', p2, 'produto', (SELECT name FROM public.products WHERE id = p2), 'tamanho', t2, 'codigo_base', b2),
        jsonb_build_object('product_id', p1, 'produto', (SELECT name FROM public.products WHERE id = p1), 'tamanho', t1, 'codigo_base', b1)));
    END IF;
    IF p2 IS NOT NULL THEN alvo := p2; tam := t2; base := b2;
    ELSIF p1 IS NOT NULL THEN alvo := p1; tam := t1; base := b1; END IF;

    IF alvo IS NOT NULL THEN
      forma := 'anel_tamanho';
      r := public.anel_aro_garantir(alvo, tam, bruto, false, 'leitor');
      IF coalesce((r->>'precisa_criar')::boolean, false) THEN
        IF NOT _criar THEN
          SELECT * INTO p FROM public.products WHERE id = alvo;
          RETURN jsonb_build_object('encontrado', true, 'precisa_criar', true, 'product_id', p.id, 'produto', p.name,
            'tamanho', tam, 'codigo_base', base, 'unidade', unidade, 'forma', forma, 'categoria_nome', public.categoria_por_nome(p.name));
        END IF;
        IF NOT public.anel_pode_registrar_aro() THEN
          RAISE EXCEPTION 'Sem permissão para registrar o tamanho do anel.' USING errcode = '42501';
        END IF;
        r := public.anel_aro_garantir(alvo, tam, bruto, true, 'leitor');
      END IF;
      criada := coalesce((r->>'criada')::boolean, false);
      proprio := coalesce((r->>'codigo_proprio')::boolean, false);
      SELECT * INTO v FROM public.product_variants WHERE id = (r->>'variant_id')::uuid;
    END IF;
  END IF;

  IF v.id IS NULL THEN RETURN jsonb_build_object('encontrado', false, 'motivo', 'Código não cadastrado'); END IF;
  SELECT * INTO p FROM public.products WHERE id = v.product_id;
  cat := public.categoria_por_nome(p.name);
  RETURN jsonb_build_object('encontrado', true, 'product_id', p.id, 'produto', p.name, 'variant_id', v.id,
    'variante', v.label, 'tamanho', CASE WHEN forma = 'anel_tamanho' THEN tam ELSE v.size END,
    'barcode', v.barcode, 'codigo_lido', bruto, 'unidade', unidade, 'forma', forma,
    'variante_criada', criada, 'codigo_proprio', proprio, 'categoria_nome', cat, 'preco_cents', public.kit_reference_price(v.id));
END $function$;