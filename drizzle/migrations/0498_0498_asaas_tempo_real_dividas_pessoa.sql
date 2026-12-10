-- 0498 — Asaas em tempo real: cobrança lançada direto no Asaas entra no espelho pelo próprio aviso;
-- rotina da manhã em passos; dívidas da pessoa para abater várias entradas; título por decisão.

-- ============ 1. Aviso de cobrança que ainda não está no espelho ============
CREATE OR REPLACE FUNCTION public.asaas_evento_processar(_evento uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE e record; tipo record; c record; p jsonb; atrasado boolean := false; b jsonb := null;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role'
     AND NOT public.has_capability(auth.uid(),'finance.reconcile') THEN
    RAISE EXCEPTION 'Sem permissão para conciliar eventos.';
  END IF;
  SELECT * INTO e FROM public.asaas_events WHERE id=_evento FOR UPDATE;
  IF e.id IS NULL THEN RAISE EXCEPTION 'Evento inexistente.'; END IF;
  IF e.processed_at IS NOT NULL THEN
    RETURN jsonb_build_object('id', e.id, 'repetido', true, 'status', e.status);
  END IF;
  SELECT * INTO tipo FROM public.asaas_event_types WHERE event = e.event;
  p := coalesce(e.payload,'{}'::jsonb);

  SELECT * INTO c FROM public.asaas_charges
    WHERE account_id = e.account_id AND external_id = e.charge_external_id FOR UPDATE;

  IF tipo.event IS NULL THEN
    UPDATE public.asaas_events SET status='na_fila', classification='desconhecido',
      last_error='Tipo de evento não catalogado.', attempts = attempts + 1 WHERE id=e.id;
    RETURN jsonb_build_object('id', e.id, 'status','na_fila','motivo','tipo_desconhecido');
  END IF;

  -- 0498: cobrança criada direto no Asaas (à mão ou por outro sistema) chega primeiro pelo aviso.
  -- O próprio aviso traz a cobrança inteira: espelha na hora, sem esperar a rotina da manhã.
  IF c.id IS NULL AND jsonb_typeof(p->'original'->'payment') = 'object'
     AND p->'original'->'payment'->>'id' = e.charge_external_id
     AND coalesce(p->'original'->'payment'->>'value','') ~ '^[0-9]+(\.[0-9]+)?$'
     AND coalesce(p->'original'->'payment'->>'dueDate','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    PERFORM public.asaas_espelho_upsert(e.account_id, jsonb_build_array(p->'original'->'payment'));
    SELECT * INTO c FROM public.asaas_charges
      WHERE account_id = e.account_id AND external_id = e.charge_external_id FOR UPDATE;
  END IF;

  IF c.id IS NULL THEN
    UPDATE public.asaas_events SET status='na_fila', classification='revisao',
      last_error='Evento sem cobrança espelhada.', attempts = attempts + 1 WHERE id=e.id;
    RETURN jsonb_build_object('id', e.id, 'status','na_fila','motivo','sem_cobranca');
  END IF;

  IF c.updated_at > e.event_at AND c.external_status IS DISTINCT FROM tipo.estado_externo
     AND EXISTS (SELECT 1 FROM public.asaas_events z
                  WHERE z.account_id=e.account_id AND z.charge_external_id=e.charge_external_id
                    AND z.processed_at IS NOT NULL AND z.event_at > e.event_at) THEN
    atrasado := true;
  END IF;

  PERFORM set_config('lardann.asaas_link','on', true);
  IF atrasado THEN
    UPDATE public.asaas_events SET status='na_fila', classification='revisao',
      last_error='Evento anterior a uma situação mais recente: exige conciliação.',
      processed_at=now() WHERE id=e.id;
  ELSE
    UPDATE public.asaas_charges SET
      external_status = tipo.estado_externo,
      received_cents = CASE WHEN tipo.efeito_recebivel = 'recebimento_registrado'
                            THEN coalesce((p->>'valuePaidCents')::bigint, received_cents) ELSE received_cents END,
      fee_cents      = CASE WHEN tipo.efeito_recebivel = 'recebimento_registrado'
                            THEN coalesce((p->>'feeCents')::bigint, fee_cents) ELSE fee_cents END,
      net_value_cents= CASE WHEN tipo.efeito_recebivel = 'recebimento_registrado'
                            THEN coalesce((p->>'netValueCents')::bigint, net_value_cents) ELSE net_value_cents END,
      refunded_cents = CASE WHEN tipo.estorno IN ('total','parcial')
                            THEN coalesce((p->>'refundedCents')::bigint, refunded_cents) ELSE refunded_cents END,
      payment_date   = CASE WHEN tipo.efeito_recebivel = 'recebimento_registrado'
                            THEN coalesce(nullif(p->>'paymentDate','')::date, payment_date)
                            ELSE payment_date END,
      credit_date    = CASE WHEN tipo.efeito_caixa = 'credita_conta_asaas'
                            THEN coalesce(nullif(p->>'creditDate','')::date, credit_date)
                            ELSE credit_date END
    WHERE id = c.id;

    IF tipo.efeito_caixa = 'credita_conta_asaas' AND tipo.efeito_recebivel = 'recebimento_registrado'
       AND NOT tipo.revisao_manual THEN
      b := public.asaas_baixa_automatica(c.id);
    END IF;

    -- 0378: cartão confirmado/antecipado = cliente já pagou; baixa no mesmo motor oficial (idempotente).
    IF b IS NULL AND c.billing_type = 'CREDIT_CARD'
       AND tipo.event IN ('PAYMENT_CONFIRMED','PAYMENT_ANTICIPATED') THEN
      UPDATE public.asaas_charges SET
        payment_date = coalesce(payment_date, nullif(p->>'confirmedDate','')::date, nullif(p->>'paymentDate','')::date, (e.event_at AT TIME ZONE 'America/Sao_Paulo')::date),
        received_cents = coalesce(received_cents, value_cents)
      WHERE id = c.id AND external_status IN ('CONFIRMED','RECEIVED','PENDING');
      b := public.asaas_baixa_automatica(c.id);
    END IF;

    UPDATE public.asaas_events SET
      status = CASE WHEN b IS NOT NULL AND ((b->>'baixa')::boolean OR b->>'motivo' IN ('ja_baixada_pelo_asaas','parcela_ja_quitada'))
                      THEN 'processado'
                    WHEN tipo.revisao_manual OR tipo.efeito_recebivel <> 'espelha'
                      THEN 'na_fila' ELSE 'processado' END,
      classification = CASE WHEN tipo.revisao_manual THEN 'revisao' ELSE 'conhecido' END,
      processed_at = now(),
      last_error = CASE
        WHEN b IS NOT NULL AND (b->>'baixa')::boolean THEN NULL
        WHEN b IS NOT NULL AND b->>'motivo' IN ('ja_baixada_pelo_asaas','parcela_ja_quitada') THEN NULL
        WHEN b IS NOT NULL AND b->>'motivo' = 'sem_parcela_vinculada'
          THEN 'Recebido no Asaas, mas a cobrança não está ligada a nenhum título: vincule para dar baixa.'
        WHEN b IS NOT NULL AND b->>'motivo' = 'valor_pago_maior_que_saldo'
          THEN 'Recebido no Asaas acima do saldo da parcela: revisar juros/multa antes da baixa.'
        WHEN b IS NOT NULL THEN 'Baixa automática não realizada: ' || coalesce(b->>'erro', b->>'motivo')
        WHEN tipo.revisao_manual THEN 'Ocorrência pendente de decisão humana.'
        ELSE NULL END
     WHERE id = e.id;
  END IF;
  PERFORM set_config('lardann.asaas_link','off', true);

  RETURN jsonb_build_object('id', e.id, 'atrasado', atrasado,
    'estado_externo', tipo.estado_externo, 'efeito_recebivel', tipo.efeito_recebivel,
    'efeito_caixa', tipo.efeito_caixa, 'estorno', tipo.estorno,
    'revisao_manual', tipo.revisao_manual,
    'baixa_criada', coalesce((b->>'baixa')::boolean, false), 'baixa', b);
END $function$;

CREATE OR REPLACE FUNCTION public.asaas_auto_rodar(_limite integer DEFAULT 150)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ator uuid; prev text; r record; res jsonb; t0 timestamptz := clock_timestamp();
  fila_ok int := 0; fila_erro int := 0; conta jsonb := '{}'::jsonb; erros int := 0; k text; info int := 0; recebidos int := 0;
  extrato jsonb; transf jsonb;
BEGIN
  IF NOT (coalesce(auth.role(), '') = 'service_role' OR (auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))) THEN
    RAISE EXCEPTION 'Somente a rotina automática roda esta função.';
  END IF;
  IF NOT coalesce((SELECT ligado FROM public.asaas_auto_config WHERE id), false) THEN
    RETURN jsonb_build_object('desligado', true);
  END IF;
  SELECT ator_user_id INTO ator FROM public.consultora_cobranca_config WHERE id;
  IF ator IS NULL THEN RAISE EXCEPTION 'Responsável técnico da cobrança não configurado.'; END IF;
  prev := current_setting('request.jwt.claims', true);
  PERFORM public.pdv_como(ator);

  FOR r IN SELECT e.id FROM public.asaas_events e
            WHERE e.status = 'na_fila' AND e.processed_at IS NULL
              AND (EXISTS (SELECT 1 FROM public.asaas_charges c WHERE c.account_id = e.account_id AND c.external_id = e.charge_external_id)
                   -- 0498: aviso de cobrança que ainda não está no espelho traz a cobrança inteira; o processador espelha
                   OR (jsonb_typeof(e.payload->'original'->'payment') = 'object' AND e.attempts < 20))
            ORDER BY e.received_at LIMIT 100 LOOP
    BEGIN PERFORM public.asaas_evento_processar(r.id); fila_ok := fila_ok + 1;
    EXCEPTION WHEN OTHERS THEN fila_erro := fila_erro + 1; END;
  END LOOP;

  FOR r IN SELECT c.id FROM public.asaas_charges c
            WHERE c.external_status = 'RECEIVED' AND c.installment_id IS NULL AND c.title_id IS NULL
              AND NOT EXISTS (SELECT 1 FROM public.asaas_auto_decisoes d WHERE d.charge_id = c.id
                                AND (d.desfeito_em IS NOT NULL OR d.acao <> 'excecao' OR d.atualizado_em > now() - interval '50 minutes'))
            ORDER BY c.payment_date DESC NULLS LAST LIMIT greatest(coalesce(_limite, 150), 1) LOOP
    EXIT WHEN clock_timestamp() - t0 > interval '45 seconds';
    BEGIN
      res := public.asaas_auto_receber_nucleo(r.id, ator, false);
      k := coalesce(res->>'acao', '?') || CASE WHEN res->>'acao' = 'ignorado' THEN ':' || coalesce(res->>'motivo','') ELSE '' END;
      conta := conta || jsonb_build_object(k, coalesce((conta->>k)::int, 0) + 1);
    EXCEPTION WHEN OTHERS THEN
      erros := erros + 1;
      PERFORM public.asaas_auto_decidir(r.id, 'excecao', left('Erro ao lançar sozinho: ' || SQLERRM, 400), '{}'::jsonb,
        NULL, NULL, NULL, NULL, NULL, 0, ator);
    END;
  END LOOP;

  UPDATE public.asaas_events e SET status = 'processado'
    FROM public.asaas_event_types t
   WHERE t.event = e.event AND e.status = 'na_fila' AND e.processed_at IS NOT NULL
     AND t.efeito_recebivel IN ('atraso','confirmado_sem_baixa') AND NOT t.revisao_manual;
  GET DIAGNOSTICS info = ROW_COUNT;
  UPDATE public.asaas_events e SET status = 'processado', last_error = NULL
    FROM public.asaas_charges c JOIN public.financial_installments i ON i.id = c.installment_id
   WHERE c.account_id = e.account_id AND c.external_id = e.charge_external_id
     AND e.status = 'na_fila' AND e.processed_at IS NOT NULL AND e.event = 'PAYMENT_RECEIVED'
     AND i.settlement_status = 'liquidado';
  GET DIAGNOSTICS recebidos = ROW_COUNT;

  -- 0286: etapa B (identificar títulos da planilha, tarifas, notificações do mês, transferências)
  IF coalesce((SELECT extrato_ligado FROM public.asaas_auto_config WHERE id), false) THEN
    BEGIN
      extrato := public.asaas_auto_extrato_nucleo(ator, 200);
    EXCEPTION WHEN OTHERS THEN
      extrato := jsonb_build_object('erro', left(SQLERRM, 300));
    END;
  END IF;

  -- 0369: transferências entre contas próprias (dois lados com CNPJ/razão social, par único)
  IF coalesce((SELECT transferencias_ligado FROM public.asaas_auto_config WHERE id), true) THEN
    BEGIN
      transf := public.fin_transferencias_parear_nucleo(ator, 200);
    EXCEPTION WHEN OTHERS THEN
      transf := jsonb_build_object('erro', left(SQLERRM, 300));
    END;
  END IF;

  PERFORM set_config('request.jwt.claims', coalesce(prev, ''), true);
  RETURN jsonb_build_object('fila_processados', fila_ok, 'fila_erros', fila_erro, 'cobrancas', conta, 'erros', erros,
    'avisos_informativos_fechados', info, 'avisos_recebidos_fechados', recebidos, 'extrato', extrato, 'transferencias', transf,
    'ms', (extract(epoch FROM clock_timestamp() - t0) * 1000)::int);
END $function$;

-- ============ 2. Rotina da manhã em passos curtos (não terminava desde 13/11) ============
ALTER TABLE public.asaas_charge_sync_runs ADD COLUMN IF NOT EXISTS cursor jsonb;
COMMENT ON COLUMN public.asaas_charge_sync_runs.cursor IS '0498: posição da sincronização em passos (passo, offset, conferidas). Nulo = execução antiga, de uma vez só.';

CREATE TABLE IF NOT EXISTS public.asaas_sync_vistas (
  run_id uuid NOT NULL REFERENCES public.asaas_charge_sync_runs(id) ON DELETE CASCADE,
  external_id text NOT NULL,
  PRIMARY KEY (run_id, external_id)
);
ALTER TABLE public.asaas_sync_vistas ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.asaas_sync_vistas TO service_role;
COMMENT ON TABLE public.asaas_sync_vistas IS '0498: cobranças já vistas em uma sincronização em andamento; apagadas quando ela termina. Somente serviço.';

CREATE OR REPLACE FUNCTION public.asaas_sync_abrir(_account uuid, _actor uuid, _de date, _ate date, _modo text DEFAULT 'diario')
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v uuid;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Somente a rotina automática.' USING errcode = '42501'; END IF;
  IF _de IS NULL OR _ate IS NULL OR _de > _ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  -- execuções que ficaram "executando" sem nunca terminar: fecha como interrompidas (nada é desfeito)
  UPDATE asaas_charge_sync_runs SET status = 'falhou', concluido_em = now(),
         erro = coalesce(erro, 'Interrompida: a rotina não chegou ao fim.')
   WHERE status = 'executando'
     AND ((cursor IS NULL AND iniciado_em < now() - interval '15 minutes') OR iniciado_em < now() - interval '6 hours');
  DELETE FROM asaas_sync_vistas x USING asaas_charge_sync_runs r WHERE r.id = x.run_id AND r.status <> 'executando';
  SELECT id INTO v FROM asaas_charge_sync_runs
   WHERE status = 'executando' AND cursor IS NOT NULL AND account_id = _account ORDER BY iniciado_em DESC LIMIT 1;
  IF v IS NOT NULL THEN RETURN jsonb_build_object('id', v, 'ja_aberta', true); END IF;
  INSERT INTO asaas_charge_sync_runs (account_id, filtro, de, ate, iniciado_por, cursor)
  VALUES (_account, CASE WHEN _modo = 'completo' THEN 'todas' ELSE 'janela' END, _de, _ate, _actor,
          jsonb_build_object('passo', 0, 'offset', 0, 'conferidas', 0))
  RETURNING id INTO v;
  RETURN jsonb_build_object('id', v, 'ja_aberta', false);
END $function$;

CREATE OR REPLACE FUNCTION public.asaas_sync_estado(_account uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Somente a rotina automática.' USING errcode = '42501'; END IF;
  RETURN (SELECT jsonb_build_object('id', r.id, 'de', r.de, 'ate', r.ate, 'filtro', r.filtro, 'cursor', r.cursor, 'iniciado_por', r.iniciado_por)
            FROM asaas_charge_sync_runs r
           WHERE r.status = 'executando' AND r.cursor IS NOT NULL AND r.account_id = _account
           ORDER BY r.iniciado_em DESC LIMIT 1);
END $function$;

CREATE OR REPLACE FUNCTION public.asaas_sync_pagina(_run uuid, _rows jsonb, _cursor jsonb, _paginas integer DEFAULT 1)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r record; u jsonb := jsonb_build_object('inseridas', 0, 'atualizadas', 0); n int := 0;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Somente a rotina automática.' USING errcode = '42501'; END IF;
  SELECT * INTO r FROM asaas_charge_sync_runs WHERE id = _run AND status = 'executando' AND cursor IS NOT NULL FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Sincronização não está em andamento.'; END IF;
  IF jsonb_typeof(_rows) = 'array' AND jsonb_array_length(_rows) > 0 THEN
    n := jsonb_array_length(_rows);
    u := public.asaas_espelho_upsert(r.account_id, _rows);
    INSERT INTO asaas_sync_vistas (run_id, external_id)
    SELECT _run, x->>'id' FROM jsonb_array_elements(_rows) x WHERE coalesce(x->>'id','') <> ''
    ON CONFLICT DO NOTHING;
  END IF;
  UPDATE asaas_charge_sync_runs SET paginas = paginas + greatest(coalesce(_paginas, 0), 0), recebidas = recebidas + n,
         inseridas = inseridas + coalesce((u->>'inseridas')::int, 0), atualizadas = atualizadas + coalesce((u->>'atualizadas')::int, 0),
         cursor = coalesce(_cursor, cursor)
   WHERE id = _run;
  RETURN u;
END $function$;

-- Cobranças abertas no espelho que a busca não trouxe (a lista do Asaas esconde as excluídas): devolve um lote para reler.
CREATE OR REPLACE FUNCTION public.asaas_sync_conferir(_run uuid, _limite integer DEFAULT 10)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r record; ids text[];
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Somente a rotina automática.' USING errcode = '42501'; END IF;
  SELECT * INTO r FROM asaas_charge_sync_runs WHERE id = _run AND status = 'executando' AND cursor IS NOT NULL FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Sincronização não está em andamento.'; END IF;
  SELECT array_agg(a.external_id) INTO ids FROM (
    SELECT c.external_id FROM asaas_charges c
     WHERE c.account_id = r.account_id AND c.external_status IN ('PENDING','OVERDUE')
       AND NOT EXISTS (SELECT 1 FROM asaas_sync_vistas v WHERE v.run_id = _run AND v.external_id = c.external_id)
     ORDER BY c.updated_at, c.external_id LIMIT greatest(least(coalesce(_limite, 10), 50), 1)) a;
  IF ids IS NOT NULL THEN
    INSERT INTO asaas_sync_vistas (run_id, external_id) SELECT _run, unnest(ids) ON CONFLICT DO NOTHING;
  END IF;
  RETURN to_jsonb(coalesce(ids, ARRAY[]::text[]));
END $function$;

CREATE OR REPLACE FUNCTION public.asaas_sync_concluir(_run uuid, _erro text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r record;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Somente a rotina automática.' USING errcode = '42501'; END IF;
  UPDATE asaas_charge_sync_runs SET status = CASE WHEN _erro IS NULL THEN 'concluida' ELSE 'falhou' END,
         erro = left(_erro, 300), concluido_em = now()
   WHERE id = _run AND status = 'executando' RETURNING * INTO r;
  DELETE FROM asaas_sync_vistas WHERE run_id = _run;
  RETURN jsonb_build_object('id', _run, 'fechada', r.id IS NOT NULL, 'paginas', r.paginas, 'recebidas', r.recebidas,
                            'inseridas', r.inseridas, 'atualizadas', r.atualizadas);
END $function$;

-- ============ 3. O que falta no espelho (clientes e cobranças de avisos presos) ============
CREATE OR REPLACE FUNCTION public.asaas_espelho_faltas(_account uuid, _limite integer DEFAULT 5)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_cli jsonb; v_cob jsonb; v_ligar boolean; n int := 0; lim int := greatest(least(coalesce(_limite, 5), 50), 1);
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Somente a rotina automática.' USING errcode = '42501'; END IF;
  -- cobrança que entrou antes de a cliente estar ligada: herda a pessoa da cliente do Asaas
  UPDATE asaas_charges c SET party_id = cu.party_id
    FROM asaas_customers cu
   WHERE c.account_id = _account AND c.party_id IS NULL AND cu.account_id = c.account_id
     AND cu.external_id = c.customer_external_id AND cu.party_id IS NOT NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  SELECT coalesce(jsonb_agg(x.id), '[]'::jsonb) INTO v_cli FROM (
    SELECT c.customer_external_id AS id FROM asaas_charges c
     WHERE c.account_id = _account AND c.customer_external_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM asaas_customers u WHERE u.account_id = c.account_id AND u.external_id = c.customer_external_id)
     GROUP BY c.customer_external_id ORDER BY max(c.imported_at) DESC LIMIT lim) x;
  SELECT coalesce(jsonb_agg(x.id), '[]'::jsonb) INTO v_cob FROM (
    SELECT e.charge_external_id AS id FROM asaas_events e
     WHERE e.account_id = _account AND e.status = 'na_fila' AND e.processed_at IS NULL AND e.charge_external_id ~ '^pay_'
       AND NOT EXISTS (SELECT 1 FROM asaas_charges c WHERE c.account_id = e.account_id AND c.external_id = e.charge_external_id)
     GROUP BY e.charge_external_id ORDER BY min(e.received_at) LIMIT lim) x;
  v_ligar := EXISTS (
    SELECT 1 FROM asaas_customers cu
     WHERE cu.account_id = _account AND cu.party_id IS NULL
       AND length(regexp_replace(coalesce(cu.doc,''),'\D','','g')) IN (11,14)
       AND (SELECT count(*) FROM parties p WHERE p.doc_digits = regexp_replace(cu.doc,'\D','','g')) <= 1);
  RETURN jsonb_build_object('clientes', v_cli, 'cobrancas', v_cob, 'ligar', v_ligar, 'herdaram_pessoa', n);
END $function$;

-- ============ 4. Dívidas da pessoa para abater várias entradas do extrato ============
CREATE OR REPLACE FUNCTION public.fin_mesa_dividas_pessoa(_party uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE ps uuid[]; p record; v_parc jsonb; v_sem jsonb;
BEGIN
  IF NOT has_capability(auth.uid(), 'finance.statement.view') THEN RAISE EXCEPTION 'Sem permissão' USING errcode = '42501'; END IF;
  SELECT id, coalesce(display_name, legal_name) AS nome, code INTO p FROM parties WHERE id = _party;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Pessoa não encontrada.'; END IF;
  ps := coalesce(public.party_e_unificadas(_party), ARRAY[]::uuid[]) || _party;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'installment_id', x.id, 'vencimento', x.vencimento,
           'titulo', x.descricao || CASE WHEN x.total_parc > 1 THEN ' (' || x.numero || '/' || x.total_parc || ')' ELSE '' END,
           'titulo_numero', x.tnum, 'aberto_cents', x.saldo, 'em_acordo', x.em_acordo, 'cobranca_asaas_cents', x.asaas_cents)
           ORDER BY x.vencimento, x.criado, x.numero), '[]'::jsonb)
    INTO v_parc
    FROM (
      SELECT i.id, i.vencimento, i.numero, t.created_at AS criado, t.descricao, t.numero AS tnum,
             (SELECT count(*) FROM financial_installments y WHERE y.title_id = t.id) AS total_parc,
             public.fin_installment_saldo(i.id) AS saldo,
             EXISTS (SELECT 1 FROM asaas_charge_intents y WHERE y.acordo_simulacao_id IS NOT NULL
                      AND y.installment_id = i.id AND y.state IN ('criada', 'conciliacao')) AS em_acordo,
             (SELECT sum(c.value_cents) FROM asaas_charges c WHERE c.installment_id = i.id AND c.external_status IN ('PENDING','OVERDUE')) AS asaas_cents
        FROM financial_titles t
        JOIN financial_installments i ON i.title_id = t.id
       WHERE t.party_id = ANY (ps)
         AND t.direction = 'receivable' AND t.status IN ('ativo', 'aprovado')
         AND t.approval_status IN ('nao_exigida', 'aprovada')
         AND i.settlement_status IN ('nao_liquidado', 'parcial')) x
   WHERE x.saldo > 0;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'charge_id', c.id, 'external_id', c.external_id, 'valor_cents', c.value_cents, 'vencimento', c.due_date,
           'descricao', nullif(c.raw->>'description', ''),
           'acordo', EXISTS (SELECT 1 FROM asaas_charge_intents y WHERE y.acordo_simulacao_id IS NOT NULL
                              AND (y.charge_id = c.id OR (y.account_id = c.account_id AND y.external_id = c.external_id))))
           ORDER BY c.due_date, c.external_id), '[]'::jsonb)
    INTO v_sem
    FROM asaas_charges c
    JOIN asaas_accounts ac ON ac.id = c.account_id AND ac.environment <> 'sandbox'
    LEFT JOIN asaas_customers cu ON cu.account_id = c.account_id AND cu.external_id = c.customer_external_id
   WHERE (c.party_id = ANY (ps) OR cu.party_id = ANY (ps))
     AND c.external_status IN ('PENDING', 'OVERDUE') AND c.installment_id IS NULL AND c.title_id IS NULL;
  RETURN jsonb_build_object('party_id', p.id, 'party_nome', p.nome, 'party_code', p.code,
    'judicial', EXISTS (SELECT 1 FROM cob_judicial j WHERE j.party_id = ANY (ps)),
    'parcelas', v_parc, 'sem_titulo', v_sem);
END $function$;

-- ============ 5. Cobrança do Asaas sem título vira dívida no Lardan por decisão de uma pessoa ============
CREATE OR REPLACE FUNCTION public.asaas_cobranca_titulo_criar(_charge uuid, _motivo text, _confirmo_divida_nova boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE c record; v_tit uuid; v_inst uuid; v_conta uuid; v_emp uuid; v_antiga bigint; v_desc text; v_emis date;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'finance.receivable.manage') THEN
    RAISE EXCEPTION 'Sem permissão para criar a dívida desta cobrança.' USING errcode = '42501'; END IF;
  IF length(trim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (pelo menos 5 letras).'; END IF;
  SELECT * INTO c FROM asaas_charges WHERE id = _charge FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Cobrança inexistente.'; END IF;
  IF c.installment_id IS NOT NULL OR c.title_id IS NOT NULL THEN RAISE EXCEPTION 'Esta cobrança já está ligada a um título.'; END IF;
  IF coalesce(c.external_status, '') NOT IN ('PENDING', 'OVERDUE') THEN
    RAISE EXCEPTION 'Só cobrança em aberto no Asaas vira dívida por aqui. Esta está como %.', coalesce(c.external_status, 'sem situação'); END IF;
  IF c.party_id IS NULL THEN RAISE EXCEPTION 'Cobrança sem pessoa identificada: ligue a cliente do Asaas ao cadastro antes.'; END IF;
  IF EXISTS (SELECT 1 FROM asaas_charge_intents i WHERE i.acordo_simulacao_id IS NOT NULL
               AND (i.charge_id = c.id OR (i.account_id = c.account_id AND i.external_id = c.external_id))) THEN
    RAISE EXCEPTION 'Cobrança de acordo: ela já pertence ao acordo.'; END IF;
  IF EXISTS (SELECT 1 FROM cob_judicial_processos jp WHERE jp.party_id = c.party_id) OR EXISTS (SELECT 1 FROM cob_judicial j WHERE j.party_id = c.party_id) THEN
    RAISE EXCEPTION 'Cliente com cobrança judicial: trate esta cobrança pelo Judicial.'; END IF;
  SELECT coalesce(sum(public.fin_installment_saldo(i.id)), 0) INTO v_antiga
    FROM financial_installments i JOIN financial_titles t ON t.id = i.title_id
   WHERE t.party_id = c.party_id AND t.direction = 'receivable' AND t.status = 'ativo' AND t.sistema_origem = 'fiado_historico'
     AND public.fin_installment_saldo(i.id) > 0;
  IF v_antiga > 0 AND NOT coalesce(_confirmo_divida_nova, false) THEN
    RAISE EXCEPTION 'Esta pessoa ainda tem dívida antiga do SmallData em aberto (R$ %). Confirme que esta cobrança é uma dívida nova, e não a mesma dívida, para não cobrar em dobro.',
      to_char(v_antiga / 100.0, 'FM999G990D00') USING errcode = 'P0001'; END IF;
  SELECT financial_account_id, owner_entity_id INTO v_conta, v_emp FROM asaas_accounts WHERE id = c.account_id;
  v_emis := coalesce(nullif(c.raw->>'dateCreated', '')::date, c.due_date);
  v_desc := coalesce(nullif(trim(c.raw->>'description'), ''), 'Cobrança lançada no Asaas') || ' · ' || c.external_id;
  SELECT id INTO v_tit FROM financial_titles WHERE sistema_origem = 'asaas' AND id_externo = 'asaas:' || c.external_id;
  IF v_tit IS NULL THEN
    v_tit := public.fin_title_create(jsonb_build_object(
      'direction', 'receivable', 'party_id', c.party_id, 'descricao', left(v_desc, 200), 'documento', c.external_id,
      'emissao', v_emis::text, 'competencia', v_emis::text, 'financial_account_id', v_conta, 'business_entity_id', v_emp,
      'valor_cents', c.value_cents, 'status', 'ativo', 'origem', 'conciliacao', 'sistema_origem', 'asaas', 'id_externo', 'asaas:' || c.external_id,
      'observacao', 'Cobrança lançada direto no Asaas: título criado por decisão do financeiro (0498). Motivo: ' || trim(_motivo),
      'parcelas', jsonb_build_array(jsonb_build_object('vencimento', c.due_date::text, 'valor_cents', c.value_cents))));
  END IF;
  SELECT id INTO v_inst FROM financial_installments WHERE title_id = v_tit ORDER BY numero LIMIT 1;
  PERFORM public.asaas_vincular_interno(c.id, v_tit, v_inst, 'Cobrança lançada direto no Asaas: título criado (0498). ' || trim(_motivo), auth.uid());
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'asaas.cobranca.titulo_criado', 'asaas_charges', c.id::text,
          jsonb_build_object('external_id', c.external_id, 'title_id', v_tit, 'installment_id', v_inst, 'valor_cents', c.value_cents,
                             'motivo', trim(_motivo), 'divida_antiga_cents', v_antiga, 'confirmou_divida_nova', coalesce(_confirmo_divida_nova, false)));
  RETURN jsonb_build_object('title_id', v_tit, 'installment_id', v_inst, 'valor_cents', c.value_cents);
END $function$;

REVOKE ALL ON FUNCTION public.asaas_sync_abrir(uuid, uuid, date, date, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.asaas_sync_estado(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.asaas_sync_pagina(uuid, jsonb, jsonb, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.asaas_sync_conferir(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.asaas_sync_concluir(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.asaas_espelho_faltas(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.asaas_sync_abrir(uuid, uuid, date, date, text), public.asaas_sync_estado(uuid), public.asaas_sync_pagina(uuid, jsonb, jsonb, integer),
  public.asaas_sync_conferir(uuid, integer), public.asaas_sync_concluir(uuid, text), public.asaas_espelho_faltas(uuid, integer) TO service_role;
REVOKE ALL ON FUNCTION public.fin_mesa_dividas_pessoa(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.asaas_cobranca_titulo_criar(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fin_mesa_dividas_pessoa(uuid), public.asaas_cobranca_titulo_criar(uuid, text, boolean) TO authenticated, service_role;