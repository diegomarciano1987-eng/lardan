-- 0503: remarcar também vale no acerto feito na Lardan (maleta conferida na hora): a peça já voltou ao depósito e sai dele para a maleta nova.
CREATE OR REPLACE FUNCTION public.remarcacao_livre(_status text, _devolvida integer, _enviada integer, _vendida integer, _lida integer, _pre_baixa uuid, _variant uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT greatest(CASE WHEN _status = 'fechada' THEN coalesce(_devolvida, _enviada - _vendida)
                       WHEN _status IN ('encerrada', 'pendencia') THEN coalesce(_lida, 0) ELSE 0 END
                  - public.remarcadas_qtd(_pre_baixa, _variant), 0)::int
$function$;
REVOKE ALL ON FUNCTION public.remarcacao_livre(text, integer, integer, integer, integer, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remarcacao_livre(text, integer, integer, integer, integer, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.acerto_remarcar(_cycle uuid, _itens jsonb, _observacao text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); ids uuid[]; l record; it record; resto int; x int; cons uuid; lote uuid := gen_random_uuid();
  disp int; nome text; destino uuid; entrou int := 0; total int := 0;
BEGIN
  IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  IF _itens IS NULL OR jsonb_typeof(_itens) <> 'array' OR jsonb_array_length(_itens) = 0 THEN RAISE EXCEPTION 'Escolha as peças que ficam com a consultora.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(_itens) e WHERE coalesce(e->>'variant_id', '') !~* '^[0-9a-f-]{36}$' OR coalesce(e->>'qtd', '') !~ '^[1-9][0-9]{0,3}$') THEN
    RAISE EXCEPTION 'Peças inválidas.'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT consultora_party_id INTO cons FROM kit_cycles WHERE id = _cycle;
  IF cons IS NULL THEN RAISE EXCEPTION 'Maleta sem consultora.'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(ids) cc LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = cc WHERE pb.id IS NULL OR pb.status = 'aberta') THEN
    RAISE EXCEPTION 'Feche o acerto antes de remarcar peças.'; END IF;
  PERFORM 1 FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) FOR UPDATE OF i;
  FOR l IN SELECT lower(e->>'variant_id')::uuid vid, sum((e->>'qtd')::int)::int q FROM jsonb_array_elements(_itens) e GROUP BY 1 LOOP
    SELECT coalesce(pr.name || coalesce(' ' || nullif(pv.label, ''), ''), l.vid::text) INTO nome
      FROM product_variants pv JOIN products pr ON pr.id = pv.product_id WHERE pv.id = l.vid;
    -- só o que voltou (não vendido) e ainda não foi remarcado; maleta já conferida: o que a equipe leu e voltou ao depósito
    SELECT coalesce(sum(public.remarcacao_livre(p.status, i.qtd_devolvida_campo, i.qtd_enviada, i.qtd_vendida, i.qtd_lida, p.id, i.variant_id)), 0)::int INTO disp
      FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) AND i.variant_id = l.vid;
    IF l.q > disp THEN RAISE EXCEPTION '%: só % peça(s) voltaram neste acerto e ainda podem ser remarcadas.', nome, disp; END IF;
    resto := l.q;
    FOR it IN SELECT i.pre_baixa_id, p.cycle_id, i.preco_cents,
                     public.remarcacao_livre(p.status, i.qtd_devolvida_campo, i.qtd_enviada, i.qtd_vendida, i.qtd_lida, p.id, i.variant_id) AS livre
                FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id
               WHERE p.cycle_id = ANY (ids) AND i.variant_id = l.vid ORDER BY array_position(ids, p.cycle_id) LOOP
      x := least(resto, it.livre);
      IF x > 0 THEN
        INSERT INTO kit_remarcacoes (origem_cycle_id, pre_baixa_id, consultora_party_id, variant_id, quantidade, preco_cents, lote, observacao, criado_por)
        VALUES (it.cycle_id, it.pre_baixa_id, cons, l.vid, x, it.preco_cents, lote, left(nullif(trim(_observacao), ''), 500), uid);
        resto := resto - x; total := total + x;
      END IF;
    END LOOP;
  END LOOP;
  INSERT INTO kit_events (cycle_id, kind, actor_user_id, payload)
  VALUES (_cycle, 'acerto.remarcada', uid, jsonb_build_object('lote', lote, 'pecas', total, 'itens', _itens));
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'acerto.remarcada', 'kit_cycles', _cycle::text, jsonb_build_object('lote', lote, 'ciclos', to_jsonb(ids), 'pecas', total, 'itens', _itens, 'observacao', _observacao));
  destino := public.remarcacao_destino(cons, ids);
  IF destino IS NOT NULL THEN entrou := public.remarcacao_aplicar(cons, destino, uid); END IF;
  RETURN public.acerto_remarcadas(_cycle) || jsonb_build_object('remarcadas_agora', total, 'entraram_na_maleta', entrou);
END $function$;

CREATE OR REPLACE FUNCTION public.acerto_remarcadas(_cycle uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; cons uuid; v_disp jsonb; v_feitas jsonb; destino uuid;
BEGIN
  IF NOT public.acerto_pode(_cycle, false) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT consultora_party_id INTO cons FROM kit_cycles WHERE id = _cycle;
  SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id', q.variant_id, 'produto', pr.name, 'variante', v.label,
           'referencia', public.peca_referencia_etiqueta(v.reference_code, pr.reference_code), 'barcode', v.barcode, 'sku', v.sku,
           'preco_cents', q.preco, 'disponivel', q.livre) ORDER BY pr.name, v.label), '[]'::jsonb) INTO v_disp
    FROM (SELECT i.variant_id, max(i.preco_cents) preco,
                 sum(public.remarcacao_livre(p.status, i.qtd_devolvida_campo, i.qtd_enviada, i.qtd_vendida, i.qtd_lida, p.id, i.variant_id))::int livre
            FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id
           WHERE p.cycle_id = ANY (ids) GROUP BY 1) q
    JOIN product_variants v ON v.id = q.variant_id JOIN products pr ON pr.id = v.product_id WHERE q.livre > 0;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'variant_id', r.variant_id, 'produto', pr.name, 'variante', v.label,
           'referencia', public.peca_referencia_etiqueta(v.reference_code, pr.reference_code), 'quantidade', r.quantidade, 'preco_cents', r.preco_cents,
           'status', r.status, 'maleta_destino', dk.code, 'destino_cycle_id', r.destino_cycle_id, 'quando', r.created_at,
           'por', (SELECT full_name FROM profiles WHERE id = r.criado_por)) ORDER BY r.created_at, pr.name), '[]'::jsonb) INTO v_feitas
    FROM kit_remarcacoes r JOIN product_variants v ON v.id = r.variant_id JOIN products pr ON pr.id = v.product_id
    LEFT JOIN kit_cycles dc ON dc.id = r.destino_cycle_id LEFT JOIN kits dk ON dk.id = dc.kit_id
   WHERE r.origem_cycle_id = ANY (ids) AND r.status <> 'cancelada';
  destino := public.remarcacao_destino(cons, ids);
  RETURN jsonb_build_object('disponiveis', v_disp, 'remarcadas', v_feitas,
    'fechado', NOT EXISTS (SELECT 1 FROM unnest(ids) cc LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = cc WHERE pb.id IS NULL OR pb.status = 'aberta'),
    'maleta_nova', (SELECT jsonb_build_object('cycle_id', c.id, 'maleta', k.code, 'status', c.status) FROM kit_cycles c JOIN kits k ON k.id = c.kit_id WHERE c.id = destino));
END $function$;

CREATE OR REPLACE FUNCTION public.acerto_remarcacao_cancelar(_id uuid, _motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r kit_remarcacoes; uid uuid := auth.uid();
BEGIN
  SELECT * INTO r FROM kit_remarcacoes WHERE id = _id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Remarcação não encontrada.'; END IF;
  IF NOT public.acerto_pode(r.origem_cycle_id, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  IF length(trim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (pelo menos 5 letras).'; END IF;
  IF r.status = 'cancelada' THEN RAISE EXCEPTION 'Esta remarcação já foi desfeita.'; END IF;
  IF r.status = 'na_maleta' THEN RAISE EXCEPTION 'A peça já entrou na maleta nova. Para tirar, use a devolução da maleta nova.'; END IF;
  IF EXISTS (SELECT 1 FROM kit_pre_baixas p WHERE p.id = r.pre_baixa_id AND p.status IN ('encerrada', 'pendencia') AND r.created_at < p.conferida_em) THEN
    RAISE EXCEPTION 'A maleta antiga já foi conferida contando esta peça como remarcada.'; END IF;
  UPDATE kit_remarcacoes SET status = 'cancelada', cancelada_em = now(), cancelada_por = uid, cancelada_motivo = left(trim(_motivo), 500) WHERE id = _id;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'acerto.remarcada.desfeita', 'kit_remarcacoes', _id::text, jsonb_build_object('motivo', trim(_motivo), 'variant_id', r.variant_id, 'quantidade', r.quantidade));
  RETURN public.acerto_remarcadas(r.origem_cycle_id);
END $function$;
