CREATE OR REPLACE FUNCTION public.fin_cheques_conciliados_sem_marcar(_aplicar boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; res jsonb := '[]'::jsonb; n int := 0;
BEGIN
  IF auth.uid() IS NULL AND coalesce(current_setting('role', true), 'none') NOT IN ('none', 'service_role') THEN
    RAISE EXCEPTION 'Sem permissão para movimentar cheques' USING errcode = '42501';
  END IF;
  IF auth.uid() IS NOT NULL AND NOT public.has_capability(auth.uid(), 'finance.bank.manage') THEN
    RAISE EXCEPTION 'Sem permissão para movimentar cheques' USING errcode = '42501';
  END IF;
  IF _aplicar THEN PERFORM pg_advisory_xact_lock(hashtext('fin_cheques_conciliados_sem_marcar')); END IF;
  FOR r IN
    WITH cand AS (
      SELECT c.id cheque, c.numero, c.valor_cents, i.id inst, t.numero titulo, s.data,
             count(*) OVER (PARTITION BY c.id) n_c, count(*) OVER (PARTITION BY i.id) n_i
        FROM fin_cheques c
        JOIN financial_settlements s ON s.financial_account_id = c.deposito_account_id AND s.direction = 'receivable' AND NOT coalesce(s.is_reversal, false)
          AND NOT EXISTS (SELECT 1 FROM financial_settlements x WHERE x.reversed_of = s.id)
        JOIN financial_allocations al ON al.settlement_id = s.id AND al.valor_cents = c.valor_cents
        JOIN financial_installments i ON i.id = al.installment_id
        JOIN financial_titles t ON t.id = i.title_id AND t.direction = 'receivable' AND t.status <> 'cancelado'
       WHERE c.status = 'depositado' AND length(regexp_replace(c.numero, '\D', '', 'g')) >= 3
         AND (c.installment_id IS NULL OR c.installment_id = i.id)
         AND t.descricao ~* ('(^|\D)0*' || ltrim(regexp_replace(c.numero, '\D', '', 'g'), '0') || '(\D|$)')
         AND public.fin_installment_saldo(i.id) <= 0)
    SELECT * FROM cand WHERE n_c = 1 AND n_i = 1
  LOOP
    IF _aplicar THEN
      UPDATE fin_cheques SET status = 'compensado', installment_id = r.inst, updated_at = now() WHERE id = r.cheque AND status = 'depositado';
      IF NOT FOUND THEN CONTINUE; END IF;
      INSERT INTO fin_cheque_eventos (cheque_id, de, para, motivo, detalhe, created_by)
      VALUES (r.cheque, 'depositado', 'compensado', 'Compensado: o depósito já tinha sido conciliado na baixa do título ' || coalesce(r.titulo, ''),
        jsonb_build_object('automatico', true, 'retroativo', true, 'sem_lancamento', true, 'installment_id', r.inst, 'titulo', r.titulo), auth.uid());
      INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
      VALUES (auth.uid(), 'cheque.compensado', 'fin_cheques', r.cheque::text,
        jsonb_build_object('retroativo', true, 'titulo', r.titulo, 'valor_cents', r.valor_cents, 'migracao', '0450'));
    END IF;
    n := n + 1;
    res := res || jsonb_build_object('cheque_id', r.cheque, 'numero', r.numero, 'valor_cents', r.valor_cents, 'titulo', r.titulo, 'baixa_em', r.data);
  END LOOP;
  RETURN jsonb_build_object('quantidade', n, 'aplicado', _aplicar, 'cheques', res);
END $$;
REVOKE ALL ON FUNCTION public.fin_cheques_conciliados_sem_marcar(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fin_cheques_conciliados_sem_marcar(boolean) TO authenticated;