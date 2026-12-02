ALTER TABLE public.fin_cheques ADD COLUMN IF NOT EXISTS installment_id uuid REFERENCES public.financial_installments(id);
COMMENT ON COLUMN public.fin_cheques.installment_id IS '0444: parcela que este cheque paga (acerto de maleta). Usada na compensação.';
CREATE INDEX IF NOT EXISTS fin_cheques_installment_idx ON public.fin_cheques (installment_id) WHERE installment_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.acerto_pode(_cycle uuid, _escrever boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT auth.uid() IS NOT NULL AND (
 (public.has_capability(auth.uid(), 'kit.manage') AND public.kit_cycle_in_scope(_cycle))
 OR EXISTS (SELECT 1 FROM kit_cycles c JOIN consultant_profiles cp ON cp.party_id = c.consultora_party_id WHERE c.id = _cycle AND cp.representative_party_id IS NOT NULL AND public.rep_portal_pode(cp.representative_party_id))
 OR (NOT _escrever AND (public.has_capability(auth.uid(), 'kit.view.all') OR public.cob_pode(auth.uid())) AND public.kit_cycle_in_scope(_cycle)))
$$;
REVOKE ALL ON FUNCTION public.acerto_pode(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_pode(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.acerto_parcela(_inst uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c uuid;
BEGIN
 SELECT p.cycle_id INTO c FROM kit_pre_baixas p WHERE p.installment_id = _inst AND p.status IN ('fechada', 'encerrada', 'pendencia') ORDER BY p.created_at LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'Esta parcela não é de um acerto de maleta.'; END IF;
 IF NOT public.acerto_pode(c, true) THEN RAISE EXCEPTION 'Sem acesso a este acerto.' USING errcode = '42501'; END IF;
 RETURN c;
END $$;
REVOKE ALL ON FUNCTION public.acerto_parcela(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_parcela(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.acerto_nome_curto(_n text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN coalesce(btrim(_n), '') = '' THEN 'Cliente' ELSE split_part(btrim(_n), ' ', 1) || coalesce(' ' || nullif(left(split_part(btrim(_n), ' ', 2), 1), '') || '.', '') END
$$;

CREATE OR REPLACE FUNCTION public.acerto_conferido(_cycle uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ids uuid[]; party uuid; rem uuid; pbs kit_pre_baixas[]; n_pb int; n_ids int; calc jsonb; g jsonb; sit text; st text;
 hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; acerto date; recebida date; inst uuid; pb_ids uuid[];
 app jsonb; adis jsonb; pag jsonb; fin jsonb; itens jsonb; maletas jsonb; ciclo jsonb; escaneado boolean; rec_atual bigint := 0; i int;
BEGIN
 IF NOT public.acerto_pode(_cycle) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
 ids := public.pre_baixa_grupo_ciclos(_cycle);
 n_ids := coalesce(array_length(ids, 1), 0);
 SELECT consultora_party_id, remessa_id INTO party, rem FROM kit_cycles WHERE id = _cycle;
 SELECT array_agg(pb ORDER BY array_position(ids, pb.cycle_id)) INTO pbs FROM kit_pre_baixas pb WHERE pb.cycle_id = ANY (ids);
 n_pb := coalesce(array_length(pbs, 1), 0);
 SELECT array_agg(x.id) INTO pb_ids FROM unnest(pbs) x;
 escaneado := n_pb = n_ids AND NOT EXISTS (SELECT 1 FROM unnest(pbs) x WHERE x.campo_em IS NULL AND x.status = 'aberta');
 IF n_ids > 1 THEN
  g := public.pre_baixa_grupo_ler(_cycle); calc := g->'calculo'; sit := g->>'situacao'; st := g->>'status';
 ELSIF n_pb = 0 THEN
  calc := jsonb_build_object('vendido_cents', 0, 'base_faixa_cents', 0, 'comissao_pct', 0, 'comissao_cents', 0, 'recebido_lardan_cents', 0, 'aguardando_lardan_cents', 0, 'adiantado_consultora_cents', 0, 'valor_pagar_cents', 0); sit := NULL; st := 'aberta';
 ELSIF pbs[1].status = 'aberta' THEN
  calc := public.pre_baixa_calculo(pbs[1].id); sit := 'aberta'; st := 'aberta';
 ELSE
  calc := jsonb_build_object('vendido_cents', pbs[1].total_vendido_cents, 'base_faixa_cents', pbs[1].base_faixa_cents, 'comissao_pct', pbs[1].comissao_pct, 'comissao_cents', pbs[1].comissao_cents, 'recebido_lardan_cents', coalesce(pbs[1].recebido_lardan_cents, 0), 'aguardando_lardan_cents', 0, 'adiantado_consultora_cents', coalesce(pbs[1].adiantado_cents, 0), 'valor_pagar_cents', pbs[1].valor_pagar_cents); sit := public.pre_baixa_situacao(pbs[1]); st := 'fechada';
 END IF;
 IF st = 'aberta' AND n_pb > 0 AND NOT escaneado THEN sit := 'aberta'; END IF;
 SELECT min((c.received_at AT TIME ZONE 'America/Sao_Paulo')::date) INTO recebida FROM kit_cycles c WHERE c.id = ANY (ids);
 acerto := (public.pre_baixa_janela(_cycle)->>'acerto_em')::date;
 FOR i IN 1 .. n_ids LOOP rec_atual := rec_atual + public.pre_baixa_recebido_lardan(ids[i]); END LOOP;
 SELECT jsonb_build_object(
 'pedidos', coalesce(jsonb_agg(jsonb_build_object('pedido', x.code, 'criado_em', x.created_at, 'pago_em', x.pay_paid_at, 'cliente', public.acerto_nome_curto(x.customer_name), 'forma', x.pay_method, 'pecas', x.pecas, 'valor_cents', x.valor, 'tipo', x.tipo, 'fora_do_ciclo', (recebida IS NOT NULL AND (x.created_at AT TIME ZONE 'America/Sao_Paulo')::date < recebida) OR (acerto IS NOT NULL AND (coalesce(x.pay_paid_at, x.created_at) AT TIME ZONE 'America/Sao_Paulo')::date > acerto)) ORDER BY x.created_at), '[]'::jsonb),
 'total_cents', coalesce(sum(x.valor) FILTER (WHERE x.tipo <> 'sem_pagamento'), 0), 'pecas', coalesce(sum(x.pecas) FILTER (WHERE x.tipo <> 'sem_pagamento'), 0), 'pago_lardan_cents', coalesce(sum(x.valor) FILTER (WHERE x.tipo = 'pago_lardan'), 0), 'aguardando_cents', coalesce(sum(x.valor) FILTER (WHERE x.tipo = 'aguardando'), 0), 'com_consultora_cents', coalesce(sum(x.valor) FILTER (WHERE x.tipo = 'com_consultora'), 0), 'sem_pagamento_cents', coalesce(sum(x.valor) FILTER (WHERE x.tipo = 'sem_pagamento'), 0)) INTO app
 FROM (SELECT o.id, o.code, o.created_at, o.pay_paid_at, o.customer_name, o.pay_method, sum(it.quantity)::int pecas, sum(it.quantity::bigint * it.unit_price_cents)::bigint valor,
 CASE WHEN o.payment_status = 'pago' AND o.pay_installment_id IS NOT NULL AND coalesce(o.pay_method, '') <> 'dinheiro' THEN 'pago_lardan' WHEN o.payment_status = 'pendente' AND o.pay_installment_id IS NOT NULL AND coalesce(o.pay_method, '') <> 'dinheiro' THEN 'aguardando' WHEN o.status = 'concluido' OR o.payment_status = 'pago' THEN 'com_consultora' ELSE 'sem_pagamento' END tipo
 FROM sales_order_items it JOIN sales_orders o ON o.id = it.order_id WHERE it.cycle_id = ANY (ids) AND o.status <> 'cancelado' GROUP BY o.id) x;
 app := app || jsonb_build_object('pago_depois_do_fechamento_cents', CASE WHEN st = 'fechada' THEN greatest(rec_atual - coalesce((calc->>'recebido_lardan_cents')::bigint, 0), 0) ELSE 0 END);
 SELECT coalesce(jsonb_agg(jsonb_build_object('em', a.criado_em, 'valor_cents', a.valor_cents, 'usado_cents', u.usado, 'usado_neste_cents', u.neste, 'disponivel_cents', a.valor_cents - u.usado) ORDER BY a.criado_em), '[]'::jsonb) INTO adis
 FROM asaas_maleta_adiantamentos a CROSS JOIN LATERAL (SELECT coalesce(sum(us.valor_cents), 0)::bigint usado, coalesce(sum(us.valor_cents) FILTER (WHERE us.pre_baixa_id = ANY (coalesce(pb_ids, ARRAY[]::uuid[]))), 0)::bigint neste FROM asaas_adiantamento_usos us WHERE us.adiantamento_id = a.id) u
 WHERE a.desfeito_em IS NULL AND a.party_id = ANY (coalesce(public.party_e_unificadas(party), ARRAY[]::uuid[]) || party) AND (a.valor_cents - u.usado > 0 OR u.neste > 0);
 SELECT x.installment_id INTO inst FROM unnest(pbs) x WHERE x.installment_id IS NOT NULL LIMIT 1;
 IF inst IS NOT NULL THEN
 pag := jsonb_build_object('installment_id', inst, 'saldo_cents', public.fin_installment_saldo(inst), 'situacao', (SELECT settlement_status FROM financial_installments WHERE id = inst), 'vencimento', (SELECT vencimento FROM financial_installments WHERE id = inst),
 'recebimentos', coalesce((SELECT jsonb_agg(jsonb_build_object('data', s.data, 'valor_cents', al.valor_cents, 'referencia', s.referencia, 'conta', fa.nome) ORDER BY s.data, s.created_at) FROM financial_allocations al JOIN financial_settlements s ON s.id = al.settlement_id LEFT JOIN financial_accounts fa ON fa.id = s.financial_account_id WHERE al.installment_id = inst AND NOT coalesce(s.is_reversal, false) AND NOT EXISTS (SELECT 1 FROM financial_settlements r WHERE r.reversed_of = s.id)), '[]'::jsonb),
 'cobrancas', coalesce((SELECT jsonb_agg(jsonb_build_object('forma', ch.billing_type, 'parcelas', ch.installment_count, 'valor_cents', ch.value_cents, 'situacao', ch.external_status, 'link', ch.invoice_url, 'vence', ch.due_date) ORDER BY ch.imported_at DESC) FROM asaas_charges ch WHERE ch.installment_id = inst AND ch.external_status NOT IN ('DELETED')), '[]'::jsonb),
 'cheques', coalesce((SELECT jsonb_agg(jsonb_build_object('numero', q.numero, 'valor_cents', q.valor_cents, 'bom_para', q.bom_para, 'situacao', q.status) ORDER BY q.created_at) FROM fin_cheques q WHERE q.installment_id = inst), '[]'::jsonb));
 END IF;
 IF EXISTS (SELECT 1 FROM unnest(pbs) x WHERE x.status IN ('encerrada', 'pendencia')) THEN
 SELECT jsonb_build_object('vendido_final_cents', sum(coalesce(x.vendido_final_cents, x.total_vendido_cents)), 'valor_final_cents', sum(coalesce(x.valor_final_cents, x.valor_pagar_cents)), 'diferenca_cents', sum(coalesce(x.diferenca_cents, 0)), 'motivo', string_agg(x.pendencia_motivo, ' · '), 'conferida_em', max(x.conferida_em)) INTO fin FROM unnest(pbs) x;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('cycle_id', c.id, 'maleta', k.code, 'pecas', c.quantity_total, 'valor_cents', c.reference_total_cents, 'status', c.status) ORDER BY array_position(ids, c.id)), '[]'::jsonb) INTO maletas FROM kit_cycles c JOIN kits k ON k.id = c.kit_id WHERE c.id = ANY (ids);
 IF n_pb > 0 THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('cycle_id', x.cycle_id, 'maleta', k.code, 'variant_id', it.variant_id, 'sku', coalesce(nullif(v.sku, ''), pr.internal_code), 'barcode', v.barcode, 'produto', pr.name, 'variante', v.label, 'enviada', it.qtd_enviada, 'app', it.qtd_app, 'vendida', it.qtd_vendida, 'devolvida', coalesce(it.qtd_devolvida_campo, it.qtd_lida, it.qtd_enviada - it.qtd_vendida), 'preco_cents', it.preco_cents) ORDER BY pr.name, v.label, k.code), '[]'::jsonb) INTO itens
 FROM kit_pre_baixa_itens it JOIN kit_pre_baixas x ON x.id = it.pre_baixa_id JOIN kit_cycles c ON c.id = x.cycle_id JOIN kits k ON k.id = c.kit_id JOIN product_variants v ON v.id = it.variant_id JOIN products pr ON pr.id = v.product_id WHERE x.cycle_id = ANY (ids);
 ELSE
 SELECT coalesce(jsonb_agg(jsonb_build_object('cycle_id', b.cycle_id, 'maleta', k.code, 'variant_id', b.variant_id, 'sku', coalesce(nullif(v.sku, ''), pr.internal_code), 'barcode', v.barcode, 'produto', pr.name, 'variante', v.label, 'enviada', b.qty_accepted, 'app', least(public.pre_baixa_qtd_app(b.cycle_id, b.variant_id), b.qty_accepted), 'vendida', 0, 'devolvida', 0, 'preco_cents', public.kit_preco(b.cycle_id, b.variant_id)) ORDER BY pr.name, v.label, k.code), '[]'::jsonb) INTO itens
 FROM kit_balances b JOIN kit_cycles c ON c.id = b.cycle_id JOIN kits k ON k.id = c.kit_id JOIN product_variants v ON v.id = b.variant_id JOIN products pr ON pr.id = v.product_id WHERE b.cycle_id = ANY (ids) AND b.qty_accepted > 0;
 END IF;
 ciclo := jsonb_build_object('remessa', (SELECT numero FROM remessas WHERE id = rem), 'remessa_id', rem, 'recebida_em', recebida, 'acerto_em', acerto, 'dias_para_acerto', acerto - hoje, 'vencido', acerto IS NOT NULL AND acerto < hoje);
 RETURN jsonb_build_object('cycle_id', _cycle, 'grupo', n_ids > 1, 'consultora', (SELECT '[Cód. ' || coalesce(code, '—') || '] ' || display_name FROM parties WHERE id = party), 'party_id', party, 'situacao', coalesce(sit, 'sem_pre_baixa'), 'status', st, 'escaneado', escaneado, 'origem', (SELECT string_agg(DISTINCT x.origem, ',') FROM unnest(pbs) x), 'ciclo', ciclo, 'maletas', maletas, 'calculo', calc,
 'faixas', coalesce((SELECT jsonb_agg(jsonb_build_object('min_cents', min_vendido_cents, 'percentual', percentual) ORDER BY min_vendido_cents) FROM consultora_comissao_faixas), '[]'::jsonb),
 'pecas', jsonb_build_object('enviadas', (SELECT coalesce(sum((e->>'enviada')::int), 0) FROM jsonb_array_elements(itens) e), 'devolvidas', (SELECT coalesce(sum((e->>'devolvida')::int), 0) FROM jsonb_array_elements(itens) e), 'vendidas', (SELECT coalesce(sum((e->>'vendida')::int), 0) FROM jsonb_array_elements(itens) e)), 'vendas_app', app, 'adiantamentos', adis, 'pagamento', pag, 'final', fin, 'itens', itens, 'pode', jsonb_build_object('escrever', public.acerto_pode(_cycle, true), 'conferir_aqui', public.has_capability(auth.uid(), 'kit.manage')));
END $$;
REVOKE ALL ON FUNCTION public.acerto_conferido(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_conferido(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.acerto_devolucao(_cycle uuid, _leituras jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); ids uuid[]; c uuid; v uuid; l record; it record; resto int; x int; aloc jsonb := '{}'::jsonb; desconhecida text; enviada int; app int; nome text; equipe boolean := public.has_capability(auth.uid(), 'kit.manage');
BEGIN
 IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
 IF _leituras IS NULL OR jsonb_typeof(_leituras) <> 'array' THEN RAISE EXCEPTION 'Leituras inválidas.'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(_leituras) e WHERE coalesce(e->>'variant_id', '') !~* '^[0-9a-f-]{36}$' OR coalesce(e->>'qtd', '') !~ '^[0-9]{1,4}$') THEN RAISE EXCEPTION 'Leituras inválidas.'; END IF;
 ids := public.pre_baixa_grupo_ciclos(_cycle);
 IF EXISTS (SELECT 1 FROM kit_cycles WHERE id = ANY (ids) AND status NOT IN ('recebida', 'operacao', 'acerto')) THEN RAISE EXCEPTION 'Uma das maletas deste acerto não está com a consultora.'; END IF;
 FOREACH c IN ARRAY ids LOOP
 v := public.pre_baixa_abrir(c);
 IF (SELECT status FROM kit_pre_baixas WHERE id = v) <> 'aberta' THEN RAISE EXCEPTION 'O acerto desta maleta já foi fechado.'; END IF;
 END LOOP;
 PERFORM 1 FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) FOR UPDATE OF i;
 SELECT string_agg(DISTINCT e->>'variant_id', ', ') INTO desconhecida FROM jsonb_array_elements(_leituras) e WHERE NOT EXISTS (SELECT 1 FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) AND i.variant_id::text = lower(e->>'variant_id'));
 IF desconhecida IS NOT NULL THEN RAISE EXCEPTION 'Peça lida que não é deste acerto: %.', desconhecida; END IF;
 FOR l IN SELECT lower(e->>'variant_id')::uuid vid, sum((e->>'qtd')::int)::int q FROM jsonb_array_elements(_leituras) e GROUP BY 1 LOOP
 SELECT sum(i.qtd_enviada)::int, sum(i.qtd_app)::int INTO enviada, app FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) AND i.variant_id = l.vid;
 SELECT coalesce(pr.name || coalesce(' ' || nullif(pv.label, ''), ''), l.vid::text) INTO nome FROM product_variants pv JOIN products pr ON pr.id = pv.product_id WHERE pv.id = l.vid;
 IF l.q > enviada THEN RAISE EXCEPTION '%: leu %, mas foram % no acerto.', nome, l.q, enviada; END IF;
 resto := l.q;
 FOR it IN SELECT i.pre_baixa_id, i.qtd_enviada, i.qtd_app FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) AND i.variant_id = l.vid ORDER BY array_position(ids, p.cycle_id) LOOP
 x := least(resto, greatest(it.qtd_enviada - it.qtd_app, 0)); aloc := aloc || jsonb_build_object(it.pre_baixa_id::text || ':' || l.vid::text, x); resto := resto - x;
 END LOOP;
 IF resto > 0 THEN RAISE EXCEPTION '% voltou, mas tem % venda(s) paga(s) pelo app. Confira com a consultora antes de fechar.', nome, app; END IF;
 END LOOP;
 UPDATE kit_pre_baixa_itens i SET qtd_devolvida_campo = coalesce((aloc->>(i.pre_baixa_id::text || ':' || i.variant_id::text))::int, 0), qtd_vendida = i.qtd_enviada - coalesce((aloc->>(i.pre_baixa_id::text || ':' || i.variant_id::text))::int, 0) FROM kit_pre_baixas p WHERE p.id = i.pre_baixa_id AND p.cycle_id = ANY (ids);
 UPDATE kit_pre_baixas SET origem = CASE WHEN equipe THEN 'balcao' ELSE 'campo' END, campo_por = uid, campo_em = now(), updated_at = now() WHERE cycle_id = ANY (ids);
 INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (uid, 'acerto.devolucao', 'kit_cycles', _cycle::text, jsonb_build_object('ciclos', to_jsonb(ids), 'leituras', _leituras, 'pecas_lidas', (SELECT coalesce(sum((e->>'qtd')::int), 0) FROM jsonb_array_elements(_leituras) e), 'equipe', equipe));
 RETURN public.acerto_conferido(_cycle);
END $$;
REVOKE ALL ON FUNCTION public.acerto_devolucao(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_devolucao(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.acerto_fechar(_cycle uuid, _conferir boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); claims text := current_setting('request.jwt.claims', true); ids uuid[]; c uuid; p kit_pre_baixas; f jsonb; r jsonb; conf jsonb := '[]'::jsonb; leit jsonb; equipe boolean := public.has_capability(auth.uid(), 'kit.manage');
BEGIN
 IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
 IF coalesce(_conferir, false) AND NOT equipe THEN RAISE EXCEPTION 'Só a equipe da Lardan confere na hora (as peças precisam estar no depósito). A maleta volta e a equipe confere.'; END IF;
 ids := public.pre_baixa_grupo_ciclos(_cycle);
 IF EXISTS (SELECT 1 FROM unnest(ids) cc LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = cc WHERE pb.id IS NULL OR (pb.status = 'aberta' AND pb.campo_em IS NULL)) THEN RAISE EXCEPTION 'Leia as peças que voltaram antes de fechar (se nenhuma voltou, confirme "nenhuma peça voltou").'; END IF;
 f := public.pre_baixa_fechar(_cycle);
 PERFORM set_config('request.jwt.claims', claims, true);
 IF coalesce(_conferir, false) THEN
 FOREACH c IN ARRAY ids LOOP
 SELECT * INTO p FROM kit_pre_baixas WHERE cycle_id = c;
 IF p.status = 'fechada' THEN
 IF p.campo_em IS NULL OR coalesce(p.origem, '') <> 'balcao' THEN RAISE EXCEPTION 'A maleta % não foi lida pela equipe neste acerto. Confira pela tela da maleta, lendo as peças.', (SELECT k.code FROM kit_cycles kc JOIN kits k ON k.id = kc.kit_id WHERE kc.id = c); END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id', variant_id, 'qtd', qtd_devolvida_campo)) FILTER (WHERE coalesce(qtd_devolvida_campo, 0) > 0), '[]'::jsonb) INTO leit FROM kit_pre_baixa_itens WHERE pre_baixa_id = p.id;
 r := public.pre_baixa_conferir(c, leit, true);
 PERFORM set_config('request.jwt.claims', claims, true);
 conf := conf || jsonb_build_object('cycle_id', c, 'status', r->>'status', 'diferenca_cents', (r->>'diferenca_cents')::bigint);
 END IF;
 END LOOP;
 END IF;
 INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (uid, 'acerto.fechado', 'kit_cycles', _cycle::text, jsonb_build_object('ciclos', to_jsonb(ids), 'valor_pagar_cents', f->'valor_pagar_cents', 'repetida', f->'repetida', 'conferido_na_hora', coalesce(_conferir, false), 'conferencia', conf));
 RETURN f || jsonb_build_object('conferencia', conf, 'conferido', public.acerto_conferido(_cycle));
END $$;
REVOKE ALL ON FUNCTION public.acerto_fechar(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_fechar(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.acertos_lista(_remessa uuid DEFAULT NULL, _consultora uuid DEFAULT NULL, _busca text DEFAULT NULL, _situacao text DEFAULT NULL, _de date DEFAULT NULL, _ate date DEFAULT NULL, _rep uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); tudo boolean; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; res jsonb; b text := nullif(btrim(_busca), '');
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Entre para ver os acertos.' USING errcode = '42501'; END IF;
 tudo := public.has_capability(uid, 'kit.manage') OR public.has_capability(uid, 'kit.view.all') OR public.cob_pode(uid);
 IF NOT tudo AND NOT public.has_role(uid, 'representante') THEN RAISE EXCEPTION 'Sem acesso aos acertos.' USING errcode = '42501'; END IF;
 WITH base AS (
 SELECT c.id, c.created_at, c.consultora_party_id party, c.remessa_id, c.status, k.code, c.quantity_total, c.reference_total_cents, (c.received_at AT TIME ZONE 'America/Sao_Paulo')::date recebida, (public.pre_baixa_janela(c.id)->>'acerto_em')::date acerto, pb.status pb_status, pb.grupo_id, pb.installment_id, pb.valor_pagar_cents, pb.campo_em, pb.origem, pb.pendencia_motivo, CASE WHEN pb.id IS NULL THEN NULL ELSE public.pre_baixa_situacao(pb) END pb_sit, cp.representative_party_id rep
 FROM kit_cycles c JOIN kits k ON k.id = c.kit_id LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = c.id LEFT JOIN consultant_profiles cp ON cp.party_id = c.consultora_party_id
 WHERE c.consultora_party_id IS NOT NULL AND (_remessa IS NULL OR c.remessa_id = _remessa) AND (_consultora IS NULL OR c.consultora_party_id = ANY (coalesce(public.party_e_unificadas(_consultora), ARRAY[]::uuid[]) || _consultora))
 AND (c.status IN ('recebida', 'operacao', 'acerto') OR (pb.id IS NOT NULL AND pb.status <> 'cancelada' AND coalesce(pb.fechada_em, pb.updated_at) > now() - interval '120 days'))
 AND ((tudo AND public.kit_cycle_in_scope(c.id)) OR (cp.representative_party_id IS NOT NULL AND public.rep_portal_pode(cp.representative_party_id))) AND (_rep IS NULL OR cp.representative_party_id = _rep)
 AND (b IS NULL OR k.code ILIKE '%' || b || '%' OR EXISTS (SELECT 1 FROM parties pp WHERE pp.id = c.consultora_party_id AND public.consultora_termo_casa(pp.id, pp.display_name, pp.code, NULL::text, b)))
 ), grp AS (
 SELECT party, remessa_id, coalesce(grupo_id::text, CASE WHEN status IN ('operacao', 'acerto') AND coalesce(pb_status, 'aberta') = 'aberta' THEN 'g:' || coalesce(acerto::text, '-') ELSE id::text END) chave,
 (array_agg(id ORDER BY created_at, id))[1] cycle_id, array_agg(code ORDER BY created_at, id) maletas, sum(quantity_total)::int pecas, sum(reference_total_cents)::bigint valor_cents, min(recebida) recebida, min(acerto) acerto, max(rep::text)::uuid rep, count(*)::int n, count(pb_status)::int n_pb, count(campo_em)::int n_lidas,
 array_agg(DISTINCT pb_sit) FILTER (WHERE pb_sit IS NOT NULL) sits, sum(valor_pagar_cents) FILTER (WHERE pb_status <> 'aberta')::bigint valor_pagar_cents, max(installment_id::text)::uuid installment_id, string_agg(DISTINCT origem, ',') origem, string_agg(pendencia_motivo, ' · ') pendencia FROM base GROUP BY 1, 2, 3
 ), lin AS (
 SELECT g.*, CASE WHEN 'pendencia' = ANY (g.sits) THEN 'pendencia' WHEN 'aguardando_pagamento' = ANY (g.sits) THEN 'a_receber' WHEN 'aguardando_conferencia' = ANY (g.sits) THEN 'a_conferir' WHEN 'aberta' = ANY (g.sits) AND g.n_lidas = g.n THEN 'conferido' WHEN 'aberta' = ANY (g.sits) THEN 'lancando' WHEN g.n_pb = 0 THEN 'a_fazer' ELSE 'encerrado' END situacao FROM grp g
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('cycle_id', l.cycle_id, 'party_id', l.party, 'consultora', '[Cód. ' || coalesce(pa.code, '—') || '] ' || pa.display_name, 'representante', pr.display_name, 'remessa', r.numero, 'remessa_id', l.remessa_id, 'maletas', to_jsonb(l.maletas), 'n_maletas', l.n, 'pecas', l.pecas, 'valor_cents', l.valor_cents, 'recebida_em', l.recebida, 'acerto_em', l.acerto, 'dias', l.acerto - hoje, 'vencido', l.acerto IS NOT NULL AND l.acerto < hoje AND l.situacao IN ('a_fazer', 'lancando', 'conferido', 'a_receber'), 'situacao', l.situacao, 'origem', l.origem, 'pendencia', l.pendencia, 'valor_pagar_cents', l.valor_pagar_cents, 'installment_id', l.installment_id, 'saldo_cents', CASE WHEN l.installment_id IS NOT NULL THEN public.fin_installment_saldo(l.installment_id) END) ORDER BY (l.acerto IS NOT NULL AND l.acerto < hoje AND l.situacao IN ('a_fazer', 'lancando', 'conferido', 'a_receber')) DESC, l.acerto NULLS LAST, pa.display_name), '[]'::jsonb) INTO res
 FROM (SELECT * FROM lin WHERE (_situacao IS NULL OR _situacao = '' OR lin.situacao = _situacao OR (_situacao = 'abertos' AND lin.situacao IN ('a_fazer', 'lancando', 'conferido', 'a_receber', 'a_conferir', 'pendencia'))) AND (_de IS NULL OR lin.acerto >= _de) AND (_ate IS NULL OR lin.acerto <= _ate) LIMIT 400) l
 JOIN parties pa ON pa.id = l.party LEFT JOIN parties pr ON pr.id = l.rep LEFT JOIN remessas r ON r.id = l.remessa_id;
 RETURN res;
END $$;
REVOKE ALL ON FUNCTION public.acertos_lista(uuid, uuid, text, text, date, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acertos_lista(uuid, uuid, text, text, date, date, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.acerto_parcela_cobravel(_inst uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c uuid;
BEGIN
 c := public.acerto_parcela(_inst);
 IF public.fin_installment_saldo(_inst) <= 0 THEN RAISE EXCEPTION 'Este acerto já está pago.'; END IF;
 RETURN jsonb_build_object('user', auth.uid(), 'cycle_id', c);
END $$;
REVOKE ALL ON FUNCTION public.acerto_parcela_cobravel(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_parcela_cobravel(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.acerto_asaas_preparar(_actor uuid, _user uuid, _payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE inst uuid := (_payload->>'installment_id')::uuid; c uuid; rep uuid; parc int;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM consultora_cobranca_config WHERE ator_user_id = _actor) THEN RAISE EXCEPTION 'Assinatura técnica inválida.'; END IF;
 SELECT p.cycle_id INTO c FROM kit_pre_baixas p WHERE p.installment_id = inst AND p.status IN ('fechada', 'encerrada', 'pendencia') LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'Parcela não pertence a um acerto fechado.'; END IF;
 SELECT cp.representative_party_id INTO rep FROM kit_cycles kc JOIN consultant_profiles cp ON cp.party_id = kc.consultora_party_id WHERE kc.id = c;
 PERFORM public.pdv_como(_user);
 IF NOT public.acerto_pode(c, true) THEN RAISE EXCEPTION 'Sem acesso a este acerto.' USING errcode = '42501'; END IF;
 IF coalesce(_payload->>'billing_type', 'UNDEFINED') NOT IN ('PIX', 'CREDIT_CARD', 'UNDEFINED', 'BOLETO') THEN RAISE EXCEPTION 'Forma inválida.'; END IF;
 IF _payload ? 'parcelas_cartao' THEN parc := nullif(_payload->>'parcelas_cartao', '')::int; IF parc IS NOT NULL AND (parc < 1 OR parc > 12) THEN RAISE EXCEPTION 'Cartão: de 1 a 12 parcelas.'; END IF; END IF;
 INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (_user, 'acerto.cobranca_solicitada', 'financial_installments', inst::text, _payload || jsonb_build_object('cycle_id', c));
 PERFORM public.pdv_como(_actor);
 RETURN public.asaas_cobranca_preparar(_payload);
END $$;
REVOKE ALL ON FUNCTION public.acerto_asaas_preparar(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acerto_asaas_preparar(uuid, uuid, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.acerto_conta_caixa(_empresa uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('acerto-conta-caixa:' || coalesce(_empresa::text, '-'), 0));
 SELECT id INTO v FROM financial_accounts WHERE (nome = 'Caixa Acertos' OR nome LIKE 'Caixa Acertos — %') AND is_active AND excluida_em IS NULL AND (business_entity_id = _empresa OR business_entity_id IS NULL OR _empresa IS NULL) ORDER BY (business_entity_id IS NOT DISTINCT FROM _empresa) DESC, created_at LIMIT 1;
 IF v IS NOT NULL THEN RETURN v; END IF;
 INSERT INTO financial_accounts (business_entity_id, nome, kind, notes) VALUES (_empresa, CASE WHEN EXISTS (SELECT 1 FROM financial_accounts WHERE nome = 'Caixa Acertos') THEN 'Caixa Acertos — ' || coalesce((SELECT coalesce(nullif(trade_name, ''), legal_name) FROM business_entities WHERE id = _empresa), left(_empresa::text, 8)) ELSE 'Caixa Acertos' END, 'caixa', 'Dinheiro recebido pela equipe da Lardan no acerto das maletas, até ir para o banco (criada pela 0444).') RETURNING id INTO v;
 RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.acerto_conta_caixa(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.acerto_dinheiro_receber(_installment uuid, _valor_cents bigint, _chave uuid, _obs text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); claims text := current_setting('request.jwt.claims', true); c uuid; dono uuid; saldo bigint; cfg consultora_cobranca_config; t financial_titles; conta uuid; s jsonb; ja uuid; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 c := public.acerto_parcela(_installment); dono := public.rep_parcela_dono(_installment);
 IF NOT public.has_capability(uid, 'kit.manage') AND dono IS NOT NULL AND public.rep_portal_pode(dono) THEN RETURN public.rep_dinheiro_receber(_installment, _valor_cents, _chave, _obs) || jsonb_build_object('quem', 'representante'); END IF;
 IF NOT public.has_capability(uid, 'kit.manage') THEN RAISE EXCEPTION 'Sem acesso a este acerto.' USING errcode = '42501'; END IF;
 IF _chave IS NULL THEN RAISE EXCEPTION 'Chave do recebimento ausente.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('acerto-dinheiro-chave:' || _chave, 0));
 SELECT id INTO ja FROM financial_settlements WHERE idempotency_key = 'acerto-dinheiro:' || _chave;
 IF ja IS NOT NULL THEN RETURN jsonb_build_object('settlement_id', ja, 'repetido', true, 'quem', 'equipe', 'saldo_restante_cents', public.fin_installment_saldo(_installment)); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('acerto-dinheiro:' || _installment, 0));
 saldo := public.fin_installment_saldo(_installment);
 IF coalesce(_valor_cents, 0) <= 0 THEN RAISE EXCEPTION 'Digite o valor recebido.'; END IF;
 IF _valor_cents > saldo THEN RAISE EXCEPTION 'O valor passa do saldo do acerto (%).', replace(to_char(saldo / 100.0, 'FM999999990.00'), '.', ','); END IF;
 SELECT * INTO cfg FROM consultora_cobranca_config WHERE id;
 IF cfg.ator_user_id IS NULL THEN RAISE EXCEPTION 'Cobrança Lardan ainda não configurada. Avise o financeiro.'; END IF;
 SELECT t2.* INTO t FROM financial_titles t2 JOIN financial_installments i ON i.title_id = t2.id WHERE i.id = _installment;
 conta := public.acerto_conta_caixa(t.business_entity_id);
 INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (uid, 'acerto.dinheiro_recebido', 'financial_installments', _installment::text, jsonb_build_object('valor_cents', _valor_cents, 'conta', conta, 'cycle_id', c));
 PERFORM public.pdv_como(cfg.ator_user_id);
 s := public.fin_settlement_create(jsonb_build_object('direction', 'receivable', 'financial_account_id', conta, 'data', hoje, 'valor_cents', _valor_cents, 'referencia', 'ACERTO-DINHEIRO', 'observacao', 'Dinheiro recebido pela equipe no acerto da maleta' || coalesce(' · ' || nullif(btrim(_obs), ''), ''), 'idempotency_key', 'acerto-dinheiro:' || _chave, 'alocacoes', jsonb_build_array(jsonb_build_object('installment_id', _installment, 'valor_cents', _valor_cents))));
 PERFORM set_config('request.jwt.claims', claims, true);
 IF EXISTS (SELECT 1 FROM asaas_charges ch WHERE ch.installment_id = _installment AND ch.external_status IN ('PENDING', 'OVERDUE')) THEN INSERT INTO cob_tarefas (party_id, titulo, vence_em, autor_id, installment_ids, origem) VALUES (t.party_id, 'Cancelar o link do Asaas: acerto recebido em dinheiro pela equipe', hoje, uid, ARRAY[_installment], 'manual'); END IF;
 RETURN jsonb_build_object('settlement_id', s->>'id', 'repetido', false, 'quem', 'equipe', 'valor_cents', _valor_cents, 'saldo_restante_cents', public.fin_installment_saldo(_installment), 'aviso_asaas', EXISTS (SELECT 1 FROM asaas_charges ch WHERE ch.installment_id = _installment AND ch.external_status IN ('PENDING', 'OVERDUE')));
END $$;
REVOKE ALL ON FUNCTION public.acerto_dinheiro_receber(uuid, bigint, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_dinheiro_receber(uuid, bigint, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.acerto_cheque_registrar(_installment uuid, _payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); c uuid; cons uuid; v_id uuid; quem text; maletas text;
BEGIN
 c := public.acerto_parcela(_installment);
 PERFORM 1 FROM financial_installments WHERE id = _installment FOR UPDATE;
 SELECT t.party_id INTO cons FROM financial_installments i JOIN financial_titles t ON t.id = i.title_id WHERE i.id = _installment;
 IF coalesce(btrim(_payload->>'numero'), '') = '' THEN RAISE EXCEPTION 'Informe o número do cheque'; END IF;
 IF coalesce(btrim(_payload->>'emitente_nome'), '') = '' THEN RAISE EXCEPTION 'Informe quem emitiu o cheque'; END IF;
 IF coalesce((_payload->>'valor_cents')::bigint, 0) <= 0 THEN RAISE EXCEPTION 'Valor do cheque deve ser maior que zero'; END IF;
 IF (_payload->>'valor_cents')::bigint > public.fin_installment_saldo(_installment) - coalesce((SELECT sum(q.valor_cents) FROM fin_cheques q WHERE q.installment_id = _installment AND q.status IN ('em_maos', 'depositado')), 0) THEN RAISE EXCEPTION 'O cheque passa do saldo do acerto (já descontados os cheques em custódia).'; END IF;
 IF nullif(_payload->>'bom_para', '') IS NULL THEN RAISE EXCEPTION 'Informe a data "bom para"'; END IF;
 SELECT display_name INTO quem FROM parties WHERE id = (SELECT party_id FROM profiles WHERE id = uid);
 SELECT string_agg(k.code, ' + ') INTO maletas FROM kit_pre_baixas p JOIN kit_cycles kc ON kc.id = p.cycle_id JOIN kits k ON k.id = kc.kit_id WHERE p.installment_id = _installment;
 INSERT INTO fin_cheques (numero, banco, agencia, conta, emitente_nome, emitente_doc, recebido_de_party_id, valor_cents, bom_para, recebido_em, observacao, created_by, installment_id)
 VALUES (btrim(_payload->>'numero'), nullif(btrim(_payload->>'banco'), ''), nullif(btrim(_payload->>'agencia'), ''), nullif(btrim(_payload->>'conta'), ''), btrim(_payload->>'emitente_nome'), nullif(regexp_replace(coalesce(_payload->>'emitente_doc', ''), '\D', '', 'g'), ''), cons, (_payload->>'valor_cents')::bigint, (_payload->>'bom_para')::date, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'Acerto da maleta ' || coalesce(maletas, '') || ' · recebido por ' || coalesce(quem, 'equipe') || coalesce(' · ' || nullif(btrim(_payload->>'observacao'), ''), ''), uid, _installment) RETURNING id INTO v_id;
 INSERT INTO fin_cheque_eventos (cheque_id, de, para, motivo, created_by) VALUES (v_id, NULL, 'em_maos', 'Cheque recebido no acerto da maleta', uid);
 INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (uid, 'acerto.cheque_registrado', 'fin_cheques', v_id::text, (_payload - 'emitente_doc') || jsonb_build_object('installment_id', _installment, 'cycle_id', c));
 RETURN v_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Este cheque já está registrado (mesmo banco, agência, conta e número)';
END $$;
REVOKE ALL ON FUNCTION public.acerto_cheque_registrar(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_cheque_registrar(uuid, jsonb) TO authenticated;

DO $do$ DECLARE def text; antes text; BEGIN
 def := pg_get_functiondef('public.fin_cheque_mudar(uuid,text,jsonb)'::regprocedure); antes := def;
 IF position('0444' IN def) = 0 THEN
 def := replace(def, $a$v_inst := nullif(_payload->>'installment_id','')::uuid;$a$, $b$v_inst := nullif(_payload->>'installment_id','')::uuid;
 -- 0444: cheque do acerto já sabe qual parcela paga
 if v_inst is null and c.installment_id is not null and public.fin_installment_saldo(c.installment_id) >= c.valor_cents then
 v_inst := c.installment_id;
 end if;$b$);
 IF def = antes THEN RAISE EXCEPTION '0444: ponto não encontrado em fin_cheque_mudar'; END IF;
 EXECUTE def;
 END IF;
END $do$;