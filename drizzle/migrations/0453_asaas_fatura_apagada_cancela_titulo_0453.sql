-- 0453 — Fatura apagada no Asaas e nunca paga cancela o título nascido dela (Diego, 03/12/2026).
CREATE OR REPLACE FUNCTION public.asaas_titulo_fatura_apagada_cancelar(_charge uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE c public.asaas_charges; v_title uuid; v_motivo text;
BEGIN
  SELECT * INTO c FROM public.asaas_charges WHERE id = _charge;
  IF c.id IS NULL OR c.external_status IS DISTINCT FROM 'DELETED' THEN RETURN false; END IF;
  SELECT t.id INTO v_title FROM public.financial_titles t
   WHERE t.sistema_origem = 'asaas' AND t.id_externo = 'asaas:' || c.external_id
     AND t.direction = 'receivable' AND t.status IN ('ativo','aprovado')
     AND NOT EXISTS (SELECT 1 FROM public.financial_allocations a JOIN public.financial_installments i ON i.id = a.installment_id WHERE i.title_id = t.id)
   FOR UPDATE;
  IF v_title IS NULL THEN RETURN false; END IF;
  v_motivo := 'Fatura ' || c.external_id || ' apagada no Asaas e nunca paga: título cancelado automaticamente';
  UPDATE public.financial_titles SET status = 'cancelado', cancel_reason = v_motivo, updated_at = now() WHERE id = v_title;
  INSERT INTO public.financial_title_events (title_id, evento, motivo, payload)
  VALUES (v_title, 'cancelado', v_motivo, jsonb_build_object('origem', 'asaas_fatura_apagada', 'charge_id', c.id, 'valor_cents', c.value_cents));
  INSERT INTO public.audit_logs (action, entity, entity_id, payload)
  VALUES ('asaas.fatura_apagada.titulo_cancelado', 'financial_titles', v_title::text,
          jsonb_build_object('charge', c.external_id, 'valor_cents', c.value_cents, 'party_id', c.party_id));
  RETURN true;
END $f$;
REVOKE ALL ON FUNCTION public.asaas_titulo_fatura_apagada_cancelar(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.asaas_titulo_fatura_apagada_cancelar(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.asaas_fatura_apagada_trg() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  BEGIN
    PERFORM public.asaas_titulo_fatura_apagada_cancelar(NEW.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'asaas_fatura_apagada: % (%)', SQLERRM, NEW.external_id;  -- nunca derruba o aviso do Asaas
  END;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.asaas_fatura_apagada_trg() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS zz_asaas_fatura_apagada ON public.asaas_charges;
CREATE TRIGGER zz_asaas_fatura_apagada AFTER UPDATE OF external_status ON public.asaas_charges
FOR EACH ROW WHEN (NEW.external_status = 'DELETED' AND OLD.external_status IS DISTINCT FROM 'DELETED')
EXECUTE FUNCTION public.asaas_fatura_apagada_trg();

-- As que já estavam apagadas e ainda apareciam em aberto
DO $b$
DECLARE r record;
BEGIN
  FOR r IN SELECT ch.id FROM public.asaas_charges ch WHERE ch.external_status = 'DELETED'
            AND EXISTS (SELECT 1 FROM public.financial_titles t WHERE t.sistema_origem = 'asaas' AND t.id_externo = 'asaas:' || ch.external_id AND t.status IN ('ativo','aprovado'))
  LOOP PERFORM public.asaas_titulo_fatura_apagada_cancelar(r.id); END LOOP;
END $b$;