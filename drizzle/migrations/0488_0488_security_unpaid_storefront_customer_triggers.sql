CREATE OR REPLACE FUNCTION public.consultant_order_touch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  -- 0488: um pedido público não pago não prova interação da cliente.
  IF NEW.channel = 'vitrine' AND NEW.payment_status IS DISTINCT FROM 'pago' THEN RETURN NULL; END IF;
  IF NEW.client_id IS NOT NULL THEN
    IF NEW.status = 'concluido' THEN
      UPDATE public.consultant_clients SET etapa = 'cliente' WHERE id = NEW.client_id AND etapa <> 'cliente';
    ELSE
      UPDATE public.consultant_clients SET etapa = 'combinado' WHERE id = NEW.client_id AND etapa IN ('nova','conversa','escolhendo');
    END IF;
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.cliente_rede_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  BEGIN
    IF TG_TABLE_NAME = 'consultant_clients' THEN
      IF NEW.party_id IS NULL THEN PERFORM public.cliente_rede_garantir(NEW.id); END IF;
    ELSE
      -- 0488: não liga uma identidade a uma cliente por um pedido público ainda não pago.
      IF NEW.channel = 'vitrine' AND NEW.payment_status IS DISTINCT FROM 'pago' THEN RETURN NEW; END IF;
      IF NEW.client_id IS NOT NULL AND NEW.pay_party_id IS NOT NULL
         AND NEW.pay_party_id <> NEW.consultora_party_id THEN
        UPDATE public.consultant_clients SET party_id = NEW.pay_party_id
         WHERE id = NEW.client_id AND party_id IS NULL;
        IF NOT EXISTS (SELECT 1 FROM public.party_roles r WHERE r.party_id = NEW.pay_party_id AND r.role = 'cliente' AND r.ended_at IS NULL) THEN
          INSERT INTO public.party_roles (party_id, role, status, started_at, notes)
          VALUES (NEW.pay_party_id, 'cliente', 'ativo', current_date, 'Cliente da rede (pagamento)');
        END IF;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END $function$;