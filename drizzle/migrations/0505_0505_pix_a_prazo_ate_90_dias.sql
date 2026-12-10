-- 0505 (Diego, 10/12/2026) — Pix a prazo do acerto: no máximo 90 dias à frente.
CREATE OR REPLACE FUNCTION public.acerto_prazo_definir(_installment uuid, _vencimento date)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c uuid; i financial_installments; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 c := public.acerto_parcela(_installment);
 SELECT * INTO i FROM financial_installments WHERE id = _installment FOR UPDATE;
 IF public.fin_installment_saldo(_installment) <= 0 THEN RAISE EXCEPTION 'Este acerto já está pago.'; END IF;
 IF _vencimento IS NULL OR _vencimento <= hoje THEN RAISE EXCEPTION 'Pix a prazo: escolha uma data depois de hoje.'; END IF;
 IF _vencimento > hoje + 90 THEN RAISE EXCEPTION 'Pix a prazo: a data pode ser no máximo 90 dias à frente.'; END IF;
 IF EXISTS (SELECT 1 FROM asaas_charges ch WHERE ch.installment_id = _installment AND coalesce(ch.external_status, '') NOT IN ('DELETED', 'REFUNDED', 'RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH')) THEN
   RAISE EXCEPTION 'Já existe cobrança aberta no Asaas para este acerto. Peça ao financeiro para cancelar antes de mudar a data.'; END IF;
 IF i.vencimento IS DISTINCT FROM _vencimento THEN
   UPDATE financial_installments SET vencimento = _vencimento WHERE id = _installment;
   PERFORM public.fin_installment_refresh(_installment);
   INSERT INTO financial_title_events (title_id, evento, motivo, payload, actor_id)
   VALUES (i.title_id, 'parcela_editada', 'Pix a prazo combinado no acerto', jsonb_build_object('installment_id', i.id, 'numero', i.numero,
     'antes', jsonb_build_object('vencimento', i.vencimento), 'depois', jsonb_build_object('vencimento', _vencimento)), auth.uid());
 END IF;
 INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'acerto.pix_a_prazo', 'financial_installments', _installment::text,
   jsonb_build_object('cycle_id', c, 'vencimento_antes', i.vencimento, 'vencimento', _vencimento));
 RETURN jsonb_build_object('vencimento', _vencimento, 'cycle_id', c);
END $function$;