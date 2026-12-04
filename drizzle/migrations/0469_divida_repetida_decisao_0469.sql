-- 0469 (Diego/Daniel, 04/12/2026): fiado antigo que também nasceu como título do Asaas (mesma dívida duas vezes).
-- O sistema NÃO decide sozinho: mostra o caso na ficha e o financeiro escolhe. Nada é apagado.

CREATE OR REPLACE FUNCTION public.cob_divida_repetida(_party uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a record; d record; n record; v_achou boolean := false; v_n int := 0; v_tem_novo boolean := false;
        v_pode boolean := false; v_porque text := NULL; v_outros bigint := 0;
BEGIN
  IF _party IS NULL OR NOT public.has_capability(auth.uid(), 'finance.receivable.manage') THEN RETURN NULL; END IF;

  FOR a IN
    SELECT t.id AS title_id, t.numero, t.descricao, i.id AS installment_id, i.vencimento, i.valor_cents, s.saldo_cents,
           coalesce((SELECT sum(x.valor_cents) FROM public.financial_allocations x WHERE x.installment_id = i.id), 0)::bigint AS pago_cents
      FROM public.financial_titles t
      JOIN public.financial_installments i ON i.title_id = t.id
      JOIN public.fin_installment_saldos s ON s.installment_id = i.id
     WHERE t.party_id = _party AND t.direction::text = 'receivable' AND t.status::text <> 'cancelado'
       AND t.sistema_origem = 'fiado_historico' AND s.saldo_cents > 0
       AND (SELECT count(*) FROM public.financial_installments y WHERE y.title_id = t.id) = 1
     ORDER BY i.vencimento, t.created_at
  LOOP
    SELECT t.id AS title_id, t.numero, t.descricao, i.id AS installment_id, i.vencimento, i.valor_cents, s.saldo_cents
      INTO d
      FROM public.financial_titles t
      JOIN public.financial_installments i ON i.title_id = t.id
      JOIN public.fin_installment_saldos s ON s.installment_id = i.id
     WHERE t.party_id = _party AND t.direction::text = 'receivable' AND t.status::text <> 'cancelado'
       AND t.sistema_origem = 'asaas' AND t.id <> a.title_id
       AND i.vencimento = a.vencimento AND i.valor_cents <= a.valor_cents AND s.saldo_cents > 0
       AND NOT EXISTS (SELECT 1 FROM public.financial_allocations x WHERE x.installment_id = i.id)
       AND (SELECT count(*) FROM public.financial_installments y WHERE y.title_id = t.id) = 1
     ORDER BY i.valor_cents DESC, t.created_at
     LIMIT 1;
    IF FOUND THEN v_achou := true; EXIT; END IF;
  END LOOP;
  IF NOT v_achou THEN RETURN NULL; END IF;

  -- fatura nova: um único título aberto com vencimento depois do fiado antigo
  SELECT count(*) INTO v_n
    FROM public.financial_titles t
    JOIN public.financial_installments i ON i.title_id = t.id
    JOIN public.fin_installment_saldos s ON s.installment_id = i.id
   WHERE t.party_id = _party AND t.direction::text = 'receivable' AND t.status::text <> 'cancelado'
     AND t.id NOT IN (a.title_id, d.title_id) AND i.vencimento > a.vencimento AND s.saldo_cents > 0;
  IF v_n = 1 THEN
    SELECT t.id AS title_id, t.numero, t.descricao, i.id AS installment_id, i.vencimento, i.valor_cents, s.saldo_cents
      INTO n
      FROM public.financial_titles t
      JOIN public.financial_installments i ON i.title_id = t.id
      JOIN public.fin_installment_saldos s ON s.installment_id = i.id
     WHERE t.party_id = _party AND t.direction::text = 'receivable' AND t.status::text <> 'cancelado'
       AND t.id NOT IN (a.title_id, d.title_id) AND i.vencimento > a.vencimento AND s.saldo_cents > 0;
    v_tem_novo := true;
  END IF;

  SELECT coalesce(sum(s.saldo_cents), 0) INTO v_outros
    FROM public.financial_titles t
    JOIN public.financial_installments i ON i.title_id = t.id
    JOIN public.fin_installment_saldos s ON s.installment_id = i.id
   WHERE t.party_id = _party AND t.direction::text = 'receivable' AND t.status::text <> 'cancelado' AND s.saldo_cents > 0
     AND t.id NOT IN (a.title_id, d.title_id) AND (NOT v_tem_novo OR t.id <> n.title_id);

  IF NOT v_tem_novo THEN
    v_porque := CASE WHEN v_n = 0 THEN 'Não há fatura nova em aberto para receber o pagamento.'
                     ELSE 'Há mais de uma fatura nova em aberto: escolha pela ficha do título.' END;
  ELSIF a.pago_cents <= 0 THEN
    v_porque := 'Não há pagamento no fiado antigo para mover.';
  ELSIF n.saldo_cents < a.pago_cents THEN
    v_porque := 'A fatura nova é menor que o valor já pago.';
  ELSIF EXISTS (
      SELECT 1 FROM public.financial_allocations al
        JOIN public.financial_settlements st ON st.id = al.settlement_id
       WHERE al.installment_id = a.installment_id AND NOT st.is_reversal
         AND NOT EXISTS (SELECT 1 FROM public.financial_settlements rv WHERE rv.reversed_of = st.id)
         AND (NOT EXISTS (SELECT 1 FROM public.financial_reconciliations r
                           WHERE r.settlement_id = st.id AND r.status::text = 'ativa' AND NOT r.is_reversal)
              OR EXISTS (SELECT 1 FROM public.financial_allocations o WHERE o.settlement_id = st.id AND o.installment_id <> a.installment_id)
              OR EXISTS (SELECT 1 FROM public.financial_adjustments j WHERE j.settlement_id = st.id))) THEN
    v_porque := 'O pagamento não veio de uma conciliação simples do extrato: mova pela ficha do título.';
  ELSE
    v_pode := true;
  END IF;

  RETURN jsonb_build_object(
    'antigo', jsonb_build_object('title_id', a.title_id, 'numero', a.numero, 'descricao', a.descricao, 'installment_id', a.installment_id,
                                 'vencimento', a.vencimento, 'valor_cents', a.valor_cents, 'saldo_cents', a.saldo_cents, 'pago_cents', a.pago_cents),
    'repetido', jsonb_build_object('title_id', d.title_id, 'numero', d.numero, 'descricao', d.descricao, 'installment_id', d.installment_id,
                                   'vencimento', d.vencimento, 'valor_cents', d.valor_cents, 'saldo_cents', d.saldo_cents),
    'novo', CASE WHEN v_tem_novo THEN jsonb_build_object('title_id', n.title_id, 'numero', n.numero, 'descricao', n.descricao,
                                   'installment_id', n.installment_id, 'vencimento', n.vencimento, 'valor_cents', n.valor_cents, 'saldo_cents', n.saldo_cents) END,
    'outros_abertos_cents', v_outros,
    'pode_abater_no_novo', v_pode, 'porque_nao', v_porque);
END $$;
REVOKE ALL ON FUNCTION public.cob_divida_repetida(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cob_divida_repetida(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.cob_divida_repetida_mover_pagamento(_party uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c jsonb; v_motivo text := btrim(coalesce(_motivo, '')); v_de uuid; v_para uuid; r record;
        v_lines jsonb; v_val bigint; v_total bigint := 0; v_n int := 0;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'finance.receivable.manage') THEN
    RAISE EXCEPTION 'Sem permissão para decidir esta dívida.' USING errcode = '42501';
  END IF;
  IF length(v_motivo) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (mínimo 5 letras).'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('cob_divida_repetida:' || _party::text));
  c := public.cob_divida_repetida(_party);
  IF c IS NULL THEN RAISE EXCEPTION 'Este caso não existe mais: a ficha já foi resolvida.'; END IF;
  IF NOT coalesce((c->>'pode_abater_no_novo')::boolean, false) THEN
    RAISE EXCEPTION '%', coalesce(c->>'porque_nao', 'Não é possível mover o pagamento automaticamente.');
  END IF;
  v_de := (c->'antigo'->>'installment_id')::uuid;
  v_para := (c->'novo'->>'installment_id')::uuid;

  FOR r IN
    SELECT rc.id FROM public.financial_reconciliations rc
     WHERE rc.status::text = 'ativa' AND NOT rc.is_reversal
       AND rc.settlement_id IN (
         SELECT al.settlement_id FROM public.financial_allocations al
           JOIN public.financial_settlements st ON st.id = al.settlement_id
          WHERE al.installment_id = v_de AND NOT st.is_reversal
            AND NOT EXISTS (SELECT 1 FROM public.financial_settlements rv WHERE rv.reversed_of = st.id))
     ORDER BY rc.id
  LOOP
    SELECT jsonb_agg(DISTINCT ra.line_id), sum(ra.valor_cents) INTO v_lines, v_val
      FROM public.financial_reconciliation_allocations ra WHERE ra.reconciliation_id = r.id;
    PERFORM public.fin_reconcile_undo(r.id, left('Pagamento movido para a fatura nova ' || coalesce(c->'novo'->>'numero', '') || ': ' || v_motivo, 400));
    PERFORM public.fin_reconcile(jsonb_build_object(
      'line_ids', v_lines,
      'alocacoes', jsonb_build_array(jsonb_build_object('installment_id', v_para, 'valor_cents', v_val)),
      'idempotency_key', r.id::text || ':divida-repetida:' || v_para::text,
      'observacao', left('Pagamento movido do fiado antigo ' || coalesce(c->'antigo'->>'numero', '') || ': ' || v_motivo, 300)));
    v_total := v_total + v_val; v_n := v_n + 1;
  END LOOP;

  IF v_total <> (c->'antigo'->>'pago_cents')::bigint THEN
    RAISE EXCEPTION 'O valor movido (%) é diferente do valor pago (%): nada foi alterado.', v_total, (c->'antigo'->>'pago_cents');
  END IF;

  INSERT INTO public.financial_title_events (title_id, evento, motivo, payload, actor_id)
  VALUES ((c->'antigo'->>'title_id')::uuid, 'pagamento_movido', v_motivo,
          jsonb_build_object('para_title_id', c->'novo'->>'title_id', 'para_numero', c->'novo'->>'numero', 'valor_cents', v_total, 'pagamentos', v_n), auth.uid()),
         ((c->'novo'->>'title_id')::uuid, 'pagamento_recebido_de_outro_titulo', v_motivo,
          jsonb_build_object('de_title_id', c->'antigo'->>'title_id', 'de_numero', c->'antigo'->>'numero', 'valor_cents', v_total, 'pagamentos', v_n), auth.uid());
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'cobranca.divida_repetida.pagamento_movido', 'parties', _party::text,
          jsonb_build_object('caso', c, 'valor_cents', v_total, 'pagamentos', v_n, 'motivo', v_motivo));

  RETURN jsonb_build_object('movido_cents', v_total, 'pagamentos', v_n,
    'antigo_title_id', c->'antigo'->>'title_id', 'repetido_title_id', c->'repetido'->>'title_id', 'novo_title_id', c->'novo'->>'title_id');
END $$;
REVOKE ALL ON FUNCTION public.cob_divida_repetida_mover_pagamento(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cob_divida_repetida_mover_pagamento(uuid, text) TO authenticated, service_role;