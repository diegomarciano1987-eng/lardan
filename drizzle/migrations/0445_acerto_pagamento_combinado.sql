CREATE OR REPLACE FUNCTION public.acerto_parte_registrar(_installment uuid, _forma text, _valor_cents bigint, _chave uuid, _payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c uuid; livre bigint; r jsonb; q fin_cheques; ja rep_recibos; sid uuid;
BEGIN
 c := public.acerto_parcela(_installment);
 PERFORM 1 FROM financial_installments WHERE id=_installment FOR UPDATE;
 IF _chave IS NULL OR coalesce(_forma,'') NOT IN ('dinheiro','cheque') THEN RAISE EXCEPTION 'Forma ou identificação do pagamento inválida.'; END IF;
 IF _forma='dinheiro' THEN
  SELECT * INTO ja FROM rep_recibos WHERE chave=_chave;
  SELECT id INTO sid FROM financial_settlements WHERE idempotency_key='acerto-dinheiro:'||_chave;
  IF ja.id IS NOT NULL THEN
   IF ja.installment_id<>_installment OR ja.valor_cents<>_valor_cents OR ja.recebido_por<>auth.uid() THEN RAISE EXCEPTION 'Esta identificação já foi usada em outro recebimento.'; END IF;
   RETURN public.acerto_dinheiro_receber(_installment,_valor_cents,_chave,_payload->>'observacao');
  END IF;
  IF sid IS NOT NULL THEN
   IF NOT EXISTS (SELECT 1 FROM financial_allocations WHERE settlement_id=sid AND installment_id=_installment AND valor_cents=_valor_cents) THEN RAISE EXCEPTION 'Esta identificação já foi usada em outro recebimento.'; END IF;
   RETURN public.acerto_dinheiro_receber(_installment,_valor_cents,_chave,_payload->>'observacao');
  END IF;
 ELSE
  SELECT * INTO q FROM fin_cheques WHERE installment_id=_installment AND numero=btrim(_payload->>'numero')
   AND coalesce(banco,'')=coalesce(nullif(btrim(_payload->>'banco'),''),'') AND coalesce(agencia,'')=coalesce(nullif(btrim(_payload->>'agencia'),''),'')
   AND coalesce(conta,'')=coalesce(nullif(btrim(_payload->>'conta'),''),'');
  IF q.id IS NOT NULL THEN
   IF q.created_by=auth.uid() AND q.valor_cents=_valor_cents AND q.emitente_nome=btrim(_payload->>'emitente_nome') AND q.bom_para=(_payload->>'bom_para')::date AND q.status IN ('em_maos','depositado') THEN RETURN jsonb_build_object('cheque_id',q.id,'repetido',true); END IF;
   RAISE EXCEPTION 'Este cheque já está registrado com outros dados.';
  END IF;
 END IF;
 IF EXISTS (SELECT 1 FROM asaas_charges WHERE installment_id=_installment AND external_status NOT IN ('DELETED','REFUNDED','CANCELED','RECEIVED','CONFIRMED','RECEIVED_IN_CASH'))
 OR EXISTS (SELECT 1 FROM asaas_charge_intents WHERE installment_id=_installment AND state IN ('preparada','processando','aguardando_retentativa','desconhecida','conciliacao')) THEN
  RAISE EXCEPTION 'Já há uma cobrança Asaas aberta ou em processamento. Peça ao financeiro para conferir e cancelar antes de dividir o pagamento.';
 END IF;
 livre := public.fin_installment_saldo(_installment)-coalesce((SELECT sum(valor_cents) FROM fin_cheques WHERE installment_id=_installment AND status IN ('em_maos','depositado')),0);
 IF coalesce(_valor_cents,0)<=0 OR _valor_cents>=livre THEN RAISE EXCEPTION 'Informe uma parte maior que zero e menor que o saldo disponível.'; END IF;
 IF livre-_valor_cents<500 THEN RAISE EXCEPTION 'A parte do Pix deve ser de pelo menos R$ 5,00.'; END IF;
 IF _forma='dinheiro' THEN r:=public.acerto_dinheiro_receber(_installment,_valor_cents,_chave,_payload->>'observacao');
 ELSE r:=jsonb_build_object('cheque_id',public.acerto_cheque_registrar(_installment,_payload||jsonb_build_object('valor_cents',_valor_cents))); END IF;
 RETURN r||jsonb_build_object('pix_cents',livre-_valor_cents,'forma',_forma);
END $$;
REVOKE ALL ON FUNCTION public.acerto_parte_registrar(uuid,text,bigint,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.acerto_parte_registrar(uuid,text,bigint,uuid,jsonb) TO authenticated;

DO $patch$
DECLARE d text; antes text; trecho text := 'v_saldo:=public.fin_installment_saldo(i.id);';
BEGIN
 d:=pg_get_functiondef('public.asaas_cobranca_preparar_nucleo(jsonb,uuid,boolean)'::regprocedure); antes:=d;
 IF position('-- acerto-misto-custodia' IN d)=0 THEN
  d:=replace(d,trecho,trecho||E'\n -- acerto-misto-custodia\n IF EXISTS (SELECT 1 FROM public.kit_pre_baixas WHERE installment_id=i.id AND status IN (''fechada'',''encerrada'',''pendencia'')) THEN\n  v_saldo:=v_saldo-coalesce((SELECT sum(valor_cents) FROM public.fin_cheques WHERE installment_id=i.id AND status IN (''em_maos'',''depositado'')),0);\n  IF v_saldo<500 THEN RAISE EXCEPTION ''Não há pelo menos R$ 5,00 disponíveis para o Asaas; o restante está reservado em cheque ou já foi recebido.''; END IF;\n END IF;');
  IF d=antes THEN RAISE EXCEPTION 'Ponto de preparação de cobrança não encontrado.'; END IF;
  EXECUTE d;
 END IF;
END $patch$;

CREATE OR REPLACE FUNCTION public.acerto_pagamento_saldos(_installment uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE saldo bigint; custodia bigint;
BEGIN
 PERFORM public.acerto_parcela(_installment);
 saldo:=public.fin_installment_saldo(_installment);
 SELECT coalesce(sum(valor_cents),0) INTO custodia FROM fin_cheques WHERE installment_id=_installment AND status IN ('em_maos','depositado');
 RETURN jsonb_build_object('saldo_cents',saldo,'cheques_cents',custodia,'pix_cents',greatest(saldo-custodia,0));
END $$;
REVOKE ALL ON FUNCTION public.acerto_pagamento_saldos(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.acerto_pagamento_saldos(uuid) TO authenticated;