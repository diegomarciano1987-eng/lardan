CREATE OR REPLACE FUNCTION public.asaas_saldo_cobravel(_inst uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT greatest(public.fin_installment_saldo(_inst)-CASE WHEN EXISTS (SELECT 1 FROM public.kit_pre_baixas WHERE installment_id=_inst AND status IN ('fechada','encerrada','pendencia')) THEN coalesce((SELECT sum(valor_cents) FROM public.fin_cheques WHERE installment_id=_inst AND status IN ('em_maos','depositado')),0) ELSE 0 END,0)
$$;
REVOKE ALL ON FUNCTION public.asaas_saldo_cobravel(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.asaas_saldo_cobravel(uuid) TO service_role;
DO $patch$
DECLARE p record; d text;
BEGIN
 FOR p IN SELECT oid FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('asaas_exec_resultado','asaas_saldo_plano','asaas_saldo_varrer','asaas_espelho_diferencas','asaas_saldo_preparar') LOOP
  d:=pg_get_functiondef(p.oid);
  IF position('public.fin_installment_saldo(' IN d)>0 THEN EXECUTE replace(d,'public.fin_installment_saldo(','public.asaas_saldo_cobravel('); END IF;
 END LOOP;
END $patch$;