-- 0460 (Daniel/Diego, 03/12/2026)
-- (a) Fatura nova para a mesma parcela: as anteriores saem (cancelar no Asaas, sem baixa).
-- (d) Conta inativa aceita baixa só com data passada.
DO $mig$
DECLARE d text; n text; f text; v_trocou int := 0;
BEGIN
  -- (d)
  FOR f IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
            AND p.proname IN ('fin_settlement_create', 'fin_settlement_create_ajustes') LOOP
    d := pg_get_functiondef(f::regprocedure);
    IF position('0460' IN d) > 0 THEN v_trocou := v_trocou + 1; CONTINUE; END IF;
    n := replace(d, $a$if v_conta.is_active is false then raise exception 'Conta financeira inativa'; end if;$a$,
$a$if v_conta.is_active is false then
    -- 0460: conta inativa só recebe baixa de data passada (recebimentos antigos dela)
    if v_conta.excluida_em is not null then raise exception 'Conta financeira excluída'; end if;
    if v_conta.conta_principal_id is not null then raise exception 'Conta de aplicação somada em outra conta: use a conta principal'; end if;
    if coalesce(nullif(_payload->>'data','')::date, current_date) >= (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'Conta financeira inativa: só aceita baixa com data anterior a hoje (recebimentos antigos).';
    end if;
  end if;$a$);
    IF n <> d THEN EXECUTE n; v_trocou := v_trocou + 1; END IF;
  END LOOP;
  IF v_trocou = 0 THEN RAISE EXCEPTION '0460: trava de conta inativa não encontrada'; END IF;

  -- (a)
  d := pg_get_functiondef('public.asaas_saldo_plano(uuid,boolean)'::regprocedure);
  IF position('0460' IN d) = 0 THEN
    n := replace(d, $a$v_pedido boolean; v_due_atual date;$a$, $a$v_pedido boolean; v_nova uuid; v_due_atual date;$a$);
    IF n = d THEN RAISE EXCEPTION '0460: declaração de asaas_saldo_plano não encontrada'; END IF;
    d := n;
    n := replace(d, $a$
  IF v_aberto > v_efetivo THEN
    IF v_efetivo = 0 THEN$a$, $a$
  -- 0460: fatura nova para a mesma parcela cobre o saldo → as anteriores saem (sem baixa, sem reemitir)
  IF v_n > 1 AND v_efetivo > 0 AND v_aberto > v_efetivo AND NOT v_em_acordo
     AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_cobr) e JOIN public.asaas_charges c ON c.id = (e->>'charge_id')::uuid
                      WHERE coalesce(c.installment_count, 1) > 1 OR c.installment_external_id IS NOT NULL) THEN
    SELECT c.id INTO v_nova FROM jsonb_array_elements(v_cobr) e JOIN public.asaas_charges c ON c.id = (e->>'charge_id')::uuid
     ORDER BY coalesce(nullif(left(c.raw->>'dateCreated', 10), ''), to_char(c.imported_at, 'YYYY-MM-DD')) DESC, c.imported_at DESC, c.external_id DESC LIMIT 1;
    IF (SELECT c.value_cents - coalesce(c.acrescimo_cartao_cents, 0) FROM public.asaas_charges c WHERE c.id = v_nova) = v_efetivo THEN
      RETURN jsonb_build_object('acao', 'cancelar', 'motivo', 'fatura_nova', 'saldo_cents', v_efetivo, 'aberto_cents', v_aberto, 'n', v_n,
        'cobrancas', (SELECT jsonb_agg(e ORDER BY ord) FROM jsonb_array_elements(v_cobr) WITH ORDINALITY x(e, ord) WHERE (e->>'charge_id')::uuid <> v_nova),
        'novo_valor_cents', NULL, 'novo_vencimento', NULL, 'novo_billing_type', NULL,
        'impressao', v_impr, 'account_id', v_conta, 'party_id', v_party, 'title_id', t.id);
    END IF;
  END IF;

  IF v_aberto > v_efetivo THEN
    IF v_efetivo = 0 THEN$a$);
    IF n = d THEN RAISE EXCEPTION '0460: ponto de inserção em asaas_saldo_plano não encontrado'; END IF;
    EXECUTE n;
  END IF;

  d := pg_get_functiondef('public.asaas_saldo_cancelamento(uuid,text,uuid,text,text,text)'::regprocedure);
  IF position('fatura_nova' IN d) = 0 THEN
    n := replace(d, $a$WHEN 'quitada' THEN 'parcela quitada no Lardan'$a$,
                    $a$WHEN 'quitada' THEN 'parcela quitada no Lardan' WHEN 'fatura_nova' THEN 'fatura nova para a mesma parcela'$a$);
    IF n = d THEN RAISE EXCEPTION '0460: rótulo em asaas_saldo_cancelamento não encontrado'; END IF;
    EXECUTE n;
  END IF;
END $mig$;