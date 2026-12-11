-- 0530 (Diego, 11/12/2026) — Fechamento do acerto: remarcação obrigatória e boletos em aberto da cliente.
-- 1) acerto_fechar_remarcacao: fecha pelo motor oficial (acerto_fechar) e, na mesma operação, grava a resposta
--    "teve / não teve remarcação" e remarca as peças escolhidas (acerto_remarcar).
-- 2) Boletos em aberto no acerto: leitura com multa e juros da configuração da Cobrança (cob_config), e pagamento
--    conjunto (acerto + boletos marcados + encargos): dinheiro recebido agora vira UMA baixa oficial repartida entre
--    as parcelas; o que sobra vira UMA cobrança pelo motor de acordos (cob_simulacoes + cob_acordo_cobrancas_preparar),
--    que já abate as dívidas originais quando o Asaas confirma. Nada de conta nova, título novo ou cálculo paralelo.

CREATE TABLE IF NOT EXISTS public.acerto_remarcacao_respostas (
  cycle_id uuid PRIMARY KEY REFERENCES public.kit_cycles(id),
  resposta text NOT NULL CHECK (resposta IN ('teve', 'nao_teve')),
  pecas integer NOT NULL DEFAULT 0,
  respondido_por uuid,
  respondido_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.acerto_remarcacao_respostas TO service_role;
ALTER TABLE public.acerto_remarcacao_respostas ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.acerto_juntos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES public.kit_cycles(id),
  party_id uuid NOT NULL,
  acerto_installment_id uuid REFERENCES public.financial_installments(id),
  chave uuid NOT NULL UNIQUE,
  installment_ids uuid[] NOT NULL,
  itens jsonb NOT NULL,
  acerto_cents bigint NOT NULL,
  principal_cents bigint NOT NULL,
  encargos_cents bigint NOT NULL,
  total_cents bigint NOT NULL,
  dinheiro_cents bigint NOT NULL DEFAULT 0,
  settlement_id uuid,
  recibo_numero bigint,
  restante_cents bigint NOT NULL DEFAULT 0,
  forma text CHECK (forma IN ('PIX', 'BOLETO')),
  vencimento date,
  simulacao_id uuid REFERENCES public.cob_simulacoes(id),
  cobrancas_canceladas jsonb NOT NULL DEFAULT '[]'::jsonb,
  criado_por uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS acerto_juntos_cycle_idx ON public.acerto_juntos (cycle_id);
CREATE INDEX IF NOT EXISTS acerto_juntos_sim_idx ON public.acerto_juntos (simulacao_id);
CREATE INDEX IF NOT EXISTS acerto_juntos_parcelas_idx ON public.acerto_juntos USING gin (installment_ids);
GRANT ALL ON public.acerto_juntos TO service_role;
ALTER TABLE public.acerto_juntos ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------- remarcação obrigatória
CREATE OR REPLACE FUNCTION public.acerto_fechar_remarcacao(_cycle uuid, _conferir boolean, _remarcacao text, _itens jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); f jsonb; r jsonb; ids uuid[]; n int := 0;
BEGIN
  IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  IF _remarcacao IS NULL OR _remarcacao NOT IN ('teve', 'nao_teve') THEN
    RAISE EXCEPTION 'Antes de fechar, marque se teve ou não teve remarcação de peças.'; END IF;
  IF _remarcacao = 'teve' AND (_itens IS NULL OR jsonb_typeof(_itens) <> 'array' OR jsonb_array_length(_itens) = 0) THEN
    RAISE EXCEPTION 'Teve remarcação: escolha as peças que ficam com a consultora.'; END IF;
  IF _remarcacao = 'nao_teve' AND _itens IS NOT NULL AND jsonb_typeof(_itens) = 'array' AND jsonb_array_length(_itens) > 0 THEN
    RAISE EXCEPTION 'Você marcou "Não teve remarcação", mas escolheu peças. Confira a resposta.'; END IF;
  f := public.acerto_fechar(_cycle, coalesce(_conferir, false));
  IF _remarcacao = 'teve' THEN
    r := public.acerto_remarcar(_cycle, _itens, 'Remarcada no fechamento do acerto');
    n := coalesce((r->>'remarcadas_agora')::int, 0);
  END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  INSERT INTO acerto_remarcacao_respostas (cycle_id, resposta, pecas, respondido_por)
  SELECT c, _remarcacao, n, uid FROM unnest(ids) c
  ON CONFLICT (cycle_id) DO UPDATE SET resposta = excluded.resposta, pecas = excluded.pecas, respondido_por = excluded.respondido_por, respondido_em = now();
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'acerto.remarcacao_respondida', 'kit_cycles', _cycle::text, jsonb_build_object('resposta', _remarcacao, 'pecas', n, 'ciclos', to_jsonb(ids)));
  RETURN f || jsonb_build_object('remarcacao', _remarcacao, 'remarcadas', n, 'conferido', public.acerto_conferido(_cycle));
END $$;
REVOKE ALL ON FUNCTION public.acerto_fechar_remarcacao(uuid, boolean, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_fechar_remarcacao(uuid, boolean, text, jsonb) TO authenticated, service_role;

-- ---------------------------------------------------------------- boletos em aberto
CREATE OR REPLACE FUNCTION public.acerto_junto_aberto(_inst uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT j.id FROM acerto_juntos j JOIN cob_simulacoes s ON s.id = j.simulacao_id
   WHERE _inst = ANY (j.installment_ids) AND s.status NOT IN ('cancelada', 'excluida')
     AND EXISTS (SELECT 1 FROM unnest(s.installment_ids) x WHERE coalesce(public.fin_installment_saldo(x), 0) > 0)
   ORDER BY j.created_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.acerto_junto_aberto(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acerto_junto_aberto(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.acerto_boletos_calc(_cycle uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE ids uuid[]; cons uuid; inst uuid; v_multa numeric := 2; v_juros numeric := 1; v_car int := 0;
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; v_bol jsonb; v_saldo bigint := 0; v_res bigint := 0; fechado boolean; judicial boolean; insts uuid[];
BEGIN
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT consultora_party_id INTO cons FROM kit_cycles WHERE id = _cycle;
  SELECT array_agg(p.installment_id) INTO insts FROM kit_pre_baixas p WHERE p.cycle_id = ANY (ids) AND p.installment_id IS NOT NULL;
  SELECT p.installment_id INTO inst FROM kit_pre_baixas p
   WHERE p.cycle_id = ANY (ids) AND p.installment_id IS NOT NULL AND p.status IN ('fechada', 'encerrada', 'pendencia') ORDER BY p.created_at LIMIT 1;
  fechado := NOT EXISTS (SELECT 1 FROM unnest(ids) cc LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = cc WHERE pb.id IS NULL OR pb.status = 'aberta');
  SELECT coalesce(c.multa_pct, 0), coalesce(c.juros_mes_pct, 0), coalesce(c.carencia_dias, 0) INTO v_multa, v_juros, v_car FROM cob_config c LIMIT 1;
  IF NOT FOUND THEN v_multa := 2; v_juros := 1; v_car := 0; END IF;
  judicial := public.cob_judicial_trava(cons);
  IF inst IS NOT NULL THEN
    v_saldo := greatest(coalesce(public.fin_installment_saldo(inst), 0), 0);
    v_res := coalesce(public.acerto_reservado(inst), 0);
  END IF;
  SELECT coalesce(jsonb_agg(q.x ORDER BY q.venc, q.iid), '[]'::jsonb) INTO v_bol FROM (
    SELECT a.vencimento venc, a.installment_id iid, jsonb_build_object(
      'installment_id', a.installment_id, 'title_id', a.title_id, 'numero', a.numero, 'descricao', t.descricao, 'vencimento', a.vencimento,
      'saldo_cents', a.saldo_cents, 'dias_atraso', d.dias, 'multa_cents', e.multa, 'juros_cents', e.juros, 'total_cents', a.saldo_cents + e.multa + e.juros,
      'boleto_asaas', EXISTS (SELECT 1 FROM asaas_charges ch WHERE ch.installment_id = a.installment_id AND ch.external_status IN ('PENDING', 'OVERDUE', 'AWAITING_RISK_ANALYSIS')),
      'bloqueio', CASE
        WHEN judicial THEN 'Cliente com processo judicial: tratar na Cobrança.'
        WHEN EXISTS (SELECT 1 FROM cob_simulacoes s WHERE a.installment_id = ANY (s.installment_ids)
               AND (s.status IN ('aguardando_entrada', 'efetivada') OR (s.status = 'simulada' AND EXISTS (
                     SELECT 1 FROM asaas_charge_intents ai WHERE ai.acordo_simulacao_id = s.id
                        AND ai.state IN ('preparada', 'processando', 'aguardando_retentativa', 'criada', 'desconhecida', 'conciliacao')))))
          THEN 'Já está em acordo ou fatura conjunta.'
        WHEN EXISTS (SELECT 1 FROM fin_cheques q WHERE q.installment_id = a.installment_id AND q.status IN ('em_maos', 'depositado'))
          THEN 'Tem cheque a compensar.'
        WHEN public.acerto_cartao_reservado(a.installment_id) > 0 THEN 'Tem cartão a conciliar.'
      END) x
    FROM public.cob_parcelas_abertas() a
    JOIN financial_titles t ON t.id = a.title_id AND t.status IN ('ativo', 'aprovado') AND t.approval_status IN ('nao_exigida', 'aprovada')
    CROSS JOIN LATERAL (SELECT greatest(hoje - a.vencimento, 0) dias) d
    CROSS JOIN LATERAL (SELECT CASE WHEN d.dias > v_car THEN round(a.saldo_cents * v_multa / 100)::bigint ELSE 0 END multa,
                               CASE WHEN d.dias > v_car THEN round(a.saldo_cents * v_juros * d.dias / 3000)::bigint ELSE 0 END juros) e
    WHERE a.party_id = cons AND a.saldo_cents > 0 AND NOT (a.installment_id = ANY (coalesce(insts, '{}'::uuid[])))) q;
  RETURN jsonb_build_object('party_id', cons, 'hoje', hoje, 'fechado', fechado, 'finalizado', public.acerto_finalizado(_cycle),
    'config', jsonb_build_object('multa_pct', v_multa, 'juros_mes_pct', v_juros, 'carencia_dias', v_car),
    'acerto', jsonb_build_object('installment_id', inst, 'saldo_cents', v_saldo, 'reservado_cents', v_res, 'disponivel_cents', greatest(v_saldo - v_res, 0)),
    'boletos', v_bol);
END $$;
REVOKE ALL ON FUNCTION public.acerto_boletos_calc(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acerto_boletos_calc(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.acerto_boletos_ler(_cycle uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c jsonb; ids uuid[]; v_j jsonb; inst uuid;
BEGIN
  IF NOT public.acerto_pode(_cycle, false) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  c := public.acerto_boletos_calc(_cycle);
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  inst := nullif(c->'acerto'->>'installment_id', '')::uuid;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'em', j.created_at, 'por', (SELECT full_name FROM profiles WHERE id = j.criado_por),
      'acerto_cents', j.acerto_cents, 'principal_cents', j.principal_cents, 'encargos_cents', j.encargos_cents, 'total_cents', j.total_cents,
      'dinheiro_cents', j.dinheiro_cents, 'recibo_numero', j.recibo_numero, 'restante_cents', j.restante_cents, 'forma', j.forma, 'vencimento', j.vencimento,
      'itens', j.itens, 'canceladas', jsonb_array_length(j.cobrancas_canceladas),
      'aberto', j.simulacao_id IS NOT NULL AND public.acerto_junto_aberto(j.installment_ids[1]) = j.id,
      'cobranca', (SELECT jsonb_build_object('link', coalesce(ch.invoice_url, ai.invoice_url), 'situacao', coalesce(ch.external_status, ai.state),
                          'valor_cents', coalesce(ch.value_cents, ai.value_cents), 'vence', coalesce(ch.due_date, ai.due_date))
                     FROM asaas_charge_intents ai LEFT JOIN asaas_charges ch ON ch.id = ai.charge_id
                    WHERE ai.acordo_simulacao_id = j.simulacao_id ORDER BY ai.created_at DESC LIMIT 1)) ORDER BY j.created_at), '[]'::jsonb) INTO v_j
    FROM acerto_juntos j WHERE j.cycle_id = ANY (ids);
  RETURN c || jsonb_build_object('juntos', v_j, 'junto_aberto', inst IS NOT NULL AND public.acerto_junto_aberto(inst) IS NOT NULL,
    'pode_escrever', public.acerto_pode(_cycle, true));
END $$;
REVOKE ALL ON FUNCTION public.acerto_boletos_ler(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_boletos_ler(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.acerto_junto_plano(_cycle uuid, _installments uuid[], _dinheiro_cents bigint, _forma text, _vencimento date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c jsonb; inst uuid; sel jsonb; n int; b jsonb; v_princ bigint; v_enc bigint; v_acerto bigint; v_total bigint; v_din bigint := coalesce(_dinheiro_cents, 0);
  v_resto bigint; v_forma text; v_venc date; hoje date; v_set uuid[]; v_cob jsonb;
  fmt constant text := 'FM999G999G990D00';
BEGIN
  IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a este acerto.' USING errcode = '42501'; END IF;
  c := public.acerto_boletos_calc(_cycle);
  hoje := (c->>'hoje')::date;
  IF NOT (c->>'fechado')::boolean THEN RAISE EXCEPTION 'Feche o acerto antes de juntar boletos ao pagamento.'; END IF;
  IF (c->>'finalizado')::boolean THEN RAISE EXCEPTION 'Este acerto já foi finalizado: as formas de pagamento não mudam mais por aqui.'; END IF;
  IF _installments IS NULL OR cardinality(_installments) = 0 THEN RAISE EXCEPTION 'Marque pelo menos um boleto para pagar junto.'; END IF;
  inst := nullif(c->'acerto'->>'installment_id', '')::uuid;
  IF inst IS NOT NULL AND public.acerto_junto_aberto(inst) IS NOT NULL THEN
    RAISE EXCEPTION 'Este acerto já tem uma fatura conjunta em aberto. Para mudar, cancele o acordo na Central de Cobranças.'; END IF;
  IF (c->'acerto'->>'reservado_cents')::bigint > 0 THEN
    RAISE EXCEPTION 'Este acerto já tem cheque ou cartão lançado. Receba os boletos anteriores pela Cobrança.'; END IF;
  SELECT coalesce(jsonb_agg(x ORDER BY x->>'vencimento', x->>'installment_id'), '[]'::jsonb), count(*) INTO sel, n
    FROM jsonb_array_elements(c->'boletos') x WHERE (x->>'installment_id')::uuid = ANY (_installments);
  IF n <> (SELECT count(DISTINCT u) FROM unnest(_installments) u) THEN
    RAISE EXCEPTION 'Algum boleto marcado não está mais em aberto. Atualize a tela e marque de novo.'; END IF;
  SELECT x INTO b FROM jsonb_array_elements(sel) x WHERE nullif(x->>'bloqueio', '') IS NOT NULL LIMIT 1;
  IF b IS NOT NULL THEN RAISE EXCEPTION 'O boleto com vencimento em % não pode entrar: %', to_char((b->>'vencimento')::date, 'DD/MM/YYYY'), b->>'bloqueio'; END IF;
  SELECT sum((x->>'saldo_cents')::bigint), sum((x->>'multa_cents')::bigint + (x->>'juros_cents')::bigint) INTO v_princ, v_enc FROM jsonb_array_elements(sel) x;
  v_acerto := (c->'acerto'->>'disponivel_cents')::bigint;
  v_total := v_acerto + v_princ + v_enc;
  IF v_din < 0 OR v_din > v_total THEN RAISE EXCEPTION 'O valor recebido agora não pode passar do total (%).', to_char(v_total / 100.0, fmt); END IF;
  v_resto := v_total - v_din;
  IF v_resto > 0 THEN
    IF _forma IS NULL OR _forma NOT IN ('PIX', 'BOLETO') THEN RAISE EXCEPTION 'Escolha como ela paga o restante: Pix agora ou fatura com data.'; END IF;
    IF v_resto < 500 THEN RAISE EXCEPTION 'O restante (%) é menor que R$ 5,00, o mínimo do Asaas. Receba tudo agora.', to_char(v_resto / 100.0, fmt); END IF;
    v_forma := _forma;
    IF _forma = 'BOLETO' THEN
      IF _vencimento IS NULL OR _vencimento <= hoje THEN RAISE EXCEPTION 'Fatura: escolha uma data depois de hoje.'; END IF;
      IF _vencimento > hoje + 90 THEN RAISE EXCEPTION 'Fatura: a data pode ser no máximo 90 dias à frente.'; END IF;
      v_venc := _vencimento;
    ELSE v_venc := hoje; END IF;
  END IF;
  v_set := ARRAY(SELECT (x->>'installment_id')::uuid FROM jsonb_array_elements(sel) x) || CASE WHEN inst IS NOT NULL AND v_acerto > 0 THEN ARRAY[inst] ELSE '{}'::uuid[] END;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', ch.id, 'external_id', ch.external_id, 'valor_cents', ch.value_cents, 'installment_id', ch.installment_id)), '[]'::jsonb) INTO v_cob
    FROM asaas_charges ch WHERE ch.installment_id = ANY (v_set) AND ch.external_status IN ('PENDING', 'OVERDUE', 'AWAITING_RISK_ANALYSIS')
     AND NOT EXISTS (SELECT 1 FROM asaas_charge_intents ai WHERE ai.acordo_simulacao_id IS NOT NULL AND (ai.charge_id = ch.id OR (ai.account_id = ch.account_id AND ai.external_id = ch.external_id)));
  RETURN jsonb_build_object('party_id', c->>'party_id', 'hoje', hoje, 'config', c->'config', 'acerto_installment_id', inst, 'acerto_cents', v_acerto,
    'itens', sel, 'principal_cents', v_princ, 'encargos_cents', v_enc, 'total_cents', v_total, 'dinheiro_cents', v_din, 'restante_cents', v_resto,
    'forma', v_forma, 'vencimento', v_venc, 'parcelas', to_jsonb(v_set), 'cobrancas', v_cob);
END $$;
REVOKE ALL ON FUNCTION public.acerto_junto_plano(uuid, uuid[], bigint, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acerto_junto_plano(uuid, uuid[], bigint, text, date) TO service_role;

-- conferência antes de mexer no Asaas: devolve o plano e as cobranças abertas que serão canceladas
CREATE OR REPLACE FUNCTION public.acerto_junto_preparar(_cycle uuid, _installments uuid[], _dinheiro_cents bigint, _forma text, _vencimento date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public.acerto_junto_plano(_cycle, _installments, _dinheiro_cents, _forma, _vencimento) || jsonb_build_object('user', auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.acerto_junto_preparar(uuid, uuid[], bigint, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_junto_preparar(uuid, uuid[], bigint, text, date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.acerto_junto_executar(_cycle uuid, _installments uuid[], _dinheiro_cents bigint, _forma text, _vencimento date, _chave uuid, _canceladas jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); claims text := current_setting('request.jwt.claims', true); j acerto_juntos; p jsonb; cfg consultora_cobranca_config;
  cons uuid; inst uuid; equipe boolean := public.has_capability(auth.uid(), 'kit.manage'); dono uuid; empresa uuid; conta uuid; num bigint; rec rep_recibos;
  v_din bigint; v_resto bigint; resto bigint; aloc jsonb := '[]'::jsonb; juros bigint := 0; r record; a bigint; s jsonb; primeira uuid; hoje date;
  ids_rest uuid[]; princ bigint; sim uuid; intents jsonb := '[]'::jsonb; v_rec jsonb; ref text; obs text;
BEGIN
  IF _chave IS NULL THEN RAISE EXCEPTION 'Chave do pagamento ausente.'; END IF;
  IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a este acerto.' USING errcode = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('acerto-junto:' || _cycle, 0));
  SELECT * INTO j FROM acerto_juntos WHERE chave = _chave;
  IF FOUND THEN
    RETURN jsonb_build_object('junto_id', j.id, 'repetido', true, 'total_cents', j.total_cents, 'dinheiro_cents', j.dinheiro_cents, 'restante_cents', j.restante_cents,
      'forma', j.forma, 'vencimento', j.vencimento, 'simulacao_id', j.simulacao_id,
      'intents', (SELECT coalesce(jsonb_agg(ai.id), '[]'::jsonb) FROM asaas_charge_intents ai WHERE ai.acordo_simulacao_id = j.simulacao_id));
  END IF;
  p := public.acerto_junto_plano(_cycle, _installments, _dinheiro_cents, _forma, _vencimento);
  IF jsonb_array_length(p->'cobrancas') > 0 THEN
    RAISE EXCEPTION 'Ainda há boleto aberto no Asaas para estas dívidas. Tente de novo em instantes; se continuar, avise o financeiro.'; END IF;
  SELECT * INTO cfg FROM consultora_cobranca_config WHERE id;
  IF cfg.ator_user_id IS NULL THEN RAISE EXCEPTION 'Cobrança Lardan ainda não configurada. Avise o financeiro.'; END IF;
  cons := (p->>'party_id')::uuid; inst := nullif(p->>'acerto_installment_id', '')::uuid; hoje := (p->>'hoje')::date;
  v_din := (p->>'dinheiro_cents')::bigint; v_resto := (p->>'restante_cents')::bigint;
  SELECT cp.representative_party_id INTO dono FROM consultant_profiles cp WHERE cp.party_id = cons;

  IF v_din > 0 THEN
    resto := v_din;
    FOR r IN SELECT (x.e->>'installment_id')::uuid id, (x.e->>'saldo_cents')::bigint saldo FROM jsonb_array_elements(p->'itens') WITH ORDINALITY x(e, o) ORDER BY x.o LOOP
      EXIT WHEN resto <= 0;
      a := least(r.saldo, resto);
      IF a > 0 THEN aloc := aloc || jsonb_build_object('installment_id', r.id, 'valor_cents', a); resto := resto - a; IF primeira IS NULL THEN primeira := r.id; END IF; END IF;
    END LOOP;
    IF resto > 0 AND inst IS NOT NULL AND (p->>'acerto_cents')::bigint > 0 THEN
      a := least((p->>'acerto_cents')::bigint, resto);
      aloc := aloc || jsonb_build_object('installment_id', inst, 'valor_cents', a); resto := resto - a;
      IF primeira IS NULL THEN primeira := inst; END IF;
    END IF;
    IF resto > 0 THEN
      -- o que passa do principal são os encargos (multa e juros) dos boletos: entram como juros na primeira parcela abatida
      juros := resto;
      aloc := (SELECT jsonb_agg(CASE WHEN (e->>'installment_id')::uuid = primeira THEN jsonb_build_object('installment_id', primeira, 'valor_cents', (e->>'valor_cents')::bigint + juros) ELSE e END)
                 FROM jsonb_array_elements(aloc) e);
    END IF;
    SELECT t.business_entity_id INTO empresa FROM financial_installments i JOIN financial_titles t ON t.id = i.title_id WHERE i.id = primeira;
    IF equipe THEN
      conta := public.acerto_conta_caixa(empresa); ref := 'ACERTO-JUNTO';
      obs := 'Dinheiro recebido pela equipe no acerto, com boletos anteriores juntos';
    ELSE
      IF dono IS NULL THEN RAISE EXCEPTION 'Consultora sem representante: o dinheiro é recebido pela equipe da Lardan.'; END IF;
      conta := public.rep_conta_retido(empresa); num := nextval('public.rep_recibos_numero_seq'); ref := 'RECIBO-REP-' || num;
      obs := 'Dinheiro recebido pelo representante no acerto, com boletos anteriores juntos (recibo ' || num || ')';
    END IF;
    PERFORM public.pdv_como(cfg.ator_user_id);
    s := public.fin_settlement_create_ajustes(jsonb_build_object('direction', 'receivable', 'financial_account_id', conta, 'data', hoje, 'valor_cents', v_din,
          'juros_cents', juros, 'referencia', ref, 'observacao', obs, 'idempotency_key', 'acerto-junto:' || _chave, 'alocacoes', aloc));
    PERFORM set_config('request.jwt.claims', claims, true);
    IF NOT equipe THEN
      INSERT INTO rep_recibos (numero, chave, party_id, rep_party_id, installment_id, settlement_id, financial_account_id, valor_cents, referente, observacao, recebido_por)
      VALUES (num, _chave, cons, dono, primeira, (s->>'id')::uuid, conta, v_din, 'Acerto da maleta e boletos anteriores', NULL, uid) RETURNING * INTO rec;
      v_rec := public.rep_recibo_json(rec);
    END IF;
  END IF;

  IF v_resto > 0 THEN
    SELECT array_agg(x ORDER BY o) INTO ids_rest FROM unnest(ARRAY(SELECT jsonb_array_elements_text(p->'parcelas')::uuid)) WITH ORDINALITY u(x, o)
     WHERE coalesce(public.fin_installment_saldo(x), 0) > 0;
    SELECT sum(saldo_cents) INTO princ FROM public.cob_parcelas_abertas() WHERE installment_id = ANY (ids_rest) AND party_id = cons;
    IF ids_rest IS NULL OR princ IS NULL OR princ > v_resto THEN RAISE EXCEPTION 'Os valores mudaram enquanto você conferia. Atualize a tela e refaça.'; END IF;
    PERFORM public.pdv_como(cfg.ator_user_id);
    sim := public.cob_simulacao_salvar(cons, jsonb_build_object('installment_ids', to_jsonb(ids_rest), 'data_base', hoje,
      'multa_pct', p->'config'->'multa_pct', 'juros_mes_pct', p->'config'->'juros_mes_pct', 'principal_cents', princ, 'encargos_cents', v_resto - princ,
      'desconto_cents', 0, 'total_cents', v_resto, 'entrada_cents', 0, 'entrada_data', '',
      'plano', jsonb_build_array(jsonb_build_object('numero', 1, 'valor_cents', v_resto, 'data', (p->>'vencimento')::date)),
      'observacao', 'Fatura conjunta do acerto da maleta com boletos anteriores (feita no fechamento do acerto)'));
    intents := public.cob_acordo_cobrancas_preparar(sim, p->>'forma', false);
    PERFORM set_config('request.jwt.claims', claims, true);
  END IF;

  INSERT INTO acerto_juntos (cycle_id, party_id, acerto_installment_id, chave, installment_ids, itens, acerto_cents, principal_cents, encargos_cents, total_cents,
    dinheiro_cents, settlement_id, recibo_numero, restante_cents, forma, vencimento, simulacao_id, cobrancas_canceladas, criado_por)
  VALUES (_cycle, cons, inst, _chave, ARRAY(SELECT jsonb_array_elements_text(p->'parcelas')::uuid), p->'itens', (p->>'acerto_cents')::bigint, (p->>'principal_cents')::bigint,
    (p->>'encargos_cents')::bigint, (p->>'total_cents')::bigint, v_din, nullif(s->>'id', '')::uuid, num, v_resto, p->>'forma', (p->>'vencimento')::date, sim,
    coalesce(_canceladas, '[]'::jsonb), uid)
  RETURNING * INTO j;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'acerto.boletos_juntados', 'kit_cycles', _cycle::text, jsonb_build_object('junto', j.id, 'parcelas', p->'parcelas', 'total_cents', j.total_cents,
    'dinheiro_cents', v_din, 'juros_cents', juros, 'restante_cents', v_resto, 'forma', p->>'forma', 'vencimento', p->>'vencimento', 'simulacao', sim,
    'settlement', s->>'id', 'canceladas_no_asaas', coalesce(_canceladas, '[]'::jsonb)));
  RETURN jsonb_build_object('junto_id', j.id, 'repetido', false, 'total_cents', j.total_cents, 'dinheiro_cents', v_din, 'restante_cents', v_resto,
    'forma', p->>'forma', 'vencimento', p->>'vencimento', 'simulacao_id', sim, 'recibo', v_rec,
    'intents', (SELECT coalesce(jsonb_agg(e->'intent_id'), '[]'::jsonb) FROM jsonb_array_elements(intents) e));
END $$;
REVOKE ALL ON FUNCTION public.acerto_junto_executar(uuid, uuid[], bigint, text, date, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_junto_executar(uuid, uuid[], bigint, text, date, uuid, jsonb) TO authenticated, service_role;

-- acerto dentro de fatura conjunta em aberto: nenhuma outra forma de pagamento entra por fora dela
CREATE OR REPLACE FUNCTION public.acerto_parcela_lancar(_inst uuid)
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c uuid;
BEGIN
  c := public.acerto_parcela(_inst);
  IF public.acerto_finalizado(c) THEN
    RAISE EXCEPTION 'Este acerto já foi finalizado: as formas de pagamento não mudam mais por aqui. O que ficou em aberto está nos débitos dela.';
  END IF;
  IF public.acerto_junto_aberto(_inst) IS NOT NULL THEN
    RAISE EXCEPTION 'Este acerto está em uma fatura conjunta com boletos anteriores: o pagamento é por ela. Para mudar, cancele o acordo na Central de Cobranças.';
  END IF;
  RETURN c;
END $function$;
