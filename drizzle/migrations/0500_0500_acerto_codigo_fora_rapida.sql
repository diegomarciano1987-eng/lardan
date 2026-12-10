-- 0500: acerto_codigo_fora mais rápida — filtra primeiro por trecho do código (barato) e só depois normaliza e olha se é anel.
CREATE OR REPLACE FUNCTION public.acerto_codigo_fora(_cycle uuid, _code text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE ids uuid[]; rem uuid; n text := public.codigo_leitura_norm(_code); n2 text := public.codigo_leitura_norm(_code, true);
        miolo text; vs uuid[]; pecas jsonb; onde jsonb;
BEGIN
  IF NOT public.acerto_pode(_cycle) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  IF n = '' THEN RETURN jsonb_build_object('pecas', '[]'::jsonb, 'onde', '[]'::jsonb); END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT remessa_id INTO rem FROM kit_cycles WHERE id = _cycle;
  -- todo código que casa contém o código lido sem o U e sem zeros na frente
  miolo := '%' || replace(replace(replace(n2, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  WITH cand AS MATERIALIZED (
    SELECT v.id, v.is_default, p.id AS pid, v.barcode AS vb,
           ARRAY[v.barcode, v.sku, v.reference_code, p.reference_code, p.internal_code, p.barcode, p.legacy_code::text] AS cs
      FROM product_variants v JOIN products p ON p.id = v.product_id
     WHERE v.is_active AND (upper(v.barcode) LIKE miolo OR upper(v.sku) LIKE miolo OR upper(v.reference_code) LIKE miolo
        OR upper(p.reference_code) LIKE miolo OR upper(p.internal_code) LIKE miolo OR upper(p.barcode) LIKE miolo
        OR upper(p.legacy_code::text) LIKE miolo)
     LIMIT 2000),
  casa AS MATERIALIZED (
    SELECT c.id, c.is_default, c.pid, c.vb,
           EXISTS (SELECT 1 FROM unnest(c.cs) x WHERE public.codigo_leitura_norm(x) = n) AS exato,
           EXISTS (SELECT 1 FROM unnest(c.cs) x WHERE public.codigo_leitura_norm(x, true) = n2) AS sem_u
      FROM cand c)
  SELECT array_agg(q.id) INTO vs FROM (
    SELECT k.id FROM casa k
     -- o "U" de unidade no fim só vale para peça que não é anel
     WHERE k.exato OR (k.sem_u AND NOT public.anel_eh_produto(k.pid))
     ORDER BY (public.codigo_leitura_norm(k.vb) = n) DESC, k.is_default DESC LIMIT 12) q;
  IF vs IS NULL THEN RETURN jsonb_build_object('pecas', '[]'::jsonb, 'onde', '[]'::jsonb); END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id', v.id, 'nome', p.name, 'variante', v.label,
           'referencia', coalesce(nullif(btrim(v.reference_code), ''), nullif(btrim(p.reference_code), '')))), '[]'::jsonb) INTO pecas
    FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ANY (vs);
  SELECT coalesce(jsonb_agg(DISTINCT jsonb_build_object('maleta', k.code,
           'consultora', CASE WHEN pa.id IS NULL THEN 'sem consultora' ELSE '[Cód. ' || coalesce(pa.code, '—') || '] ' || pa.display_name END)), '[]'::jsonb) INTO onde
    FROM kit_cycles c JOIN kits k ON k.id = c.kit_id LEFT JOIN parties pa ON pa.id = c.consultora_party_id
   WHERE rem IS NOT NULL AND c.remessa_id = rem AND NOT (c.id = ANY (ids))
     AND c.status::text NOT IN ('cancelada', 'encerrada', 'rascunho')
     AND (EXISTS (SELECT 1 FROM kit_balances b WHERE b.cycle_id = c.id AND b.variant_id = ANY (vs) AND greatest(b.qty_allocated, b.qty_accepted) > 0)
          OR EXISTS (SELECT 1 FROM kit_compositions kc JOIN kit_composition_items i ON i.composition_id = kc.id
                      WHERE kc.cycle_id = c.id AND i.variant_id = ANY (vs) AND i.quantity > 0));
  RETURN jsonb_build_object('pecas', pecas, 'onde', onde);
END $fn$;