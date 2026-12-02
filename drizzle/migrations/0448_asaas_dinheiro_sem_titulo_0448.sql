-- 0448 — Fatura do Asaas "recebida em dinheiro" SEM título no Lardan vira ENCERRADA.
-- Pedido do Daniel (02/12/2026): não conta como vencida nem inadimplência, não lança caixa,
-- não mexe em conciliação, continua no histórico e pode ser reaberta.

CREATE TABLE IF NOT EXISTS public.asaas_dinheiro_encerradas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  charge_id uuid NOT NULL REFERENCES public.asaas_charges(id),
  account_id uuid NOT NULL,
  external_id text NOT NULL,
  value_cents bigint NOT NULL,
  due_date date,
  payment_date date,
  party_id uuid,
  origem text NOT NULL CHECK (origem IN ('lote','regra')),
  lote text,
  motivo text NOT NULL,
  sugestoes_recusadas uuid[] NOT NULL DEFAULT '{}',
  encerrada_em timestamptz NOT NULL DEFAULT now(),
  encerrada_por uuid,
  reaberta_em timestamptz,
  reaberta_por uuid,
  reaberta_motivo text
);
GRANT SELECT ON public.asaas_dinheiro_encerradas TO authenticated;
GRANT ALL ON public.asaas_dinheiro_encerradas TO service_role;
ALTER TABLE public.asaas_dinheiro_encerradas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "financeiro le faturas encerradas em dinheiro" ON public.asaas_dinheiro_encerradas
  FOR SELECT TO authenticated USING ((SELECT public.asaas_eu_posso('finance.receivable.view')));
CREATE UNIQUE INDEX IF NOT EXISTS asaas_dinheiro_encerradas_ativa ON public.asaas_dinheiro_encerradas (charge_id) WHERE reaberta_em IS NULL;
CREATE INDEX IF NOT EXISTS asaas_dinheiro_encerradas_charge ON public.asaas_dinheiro_encerradas (charge_id);
CREATE INDEX IF NOT EXISTS asaas_dinheiro_encerradas_lote ON public.asaas_dinheiro_encerradas (lote);

-- Núcleo: única rotina que encerra. Nunca cria título, baixa ou movimento.
CREATE OR REPLACE FUNCTION public.asaas_dinheiro_encerrar_nucleo(_charge uuid, _origem text, _lote text, _motivo text, _ator uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE c record; v_prev text := coalesce(nullif(current_setting('lardann.asaas_link', true), ''), 'off');
        v_sug uuid[]; v_id uuid;
BEGIN
  SELECT * INTO c FROM public.asaas_charges WHERE id = _charge FOR UPDATE;
  IF c.id IS NULL THEN RETURN jsonb_build_object('ok', false, 'motivo', 'cobranca_inexistente'); END IF;
  IF c.reconcile_status = 'ignorado' THEN RETURN jsonb_build_object('ok', false, 'motivo', 'ja_encerrada'); END IF;
  IF c.external_status IS DISTINCT FROM 'RECEIVED_IN_CASH' THEN RETURN jsonb_build_object('ok', false, 'motivo', 'nao_e_recebida_em_dinheiro'); END IF;
  IF c.title_id IS NOT NULL OR c.installment_id IS NOT NULL OR c.reconcile_status <> 'pendente' THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'tem_titulo');
  END IF;
  IF EXISTS (SELECT 1 FROM public.asaas_charge_matches m WHERE m.charge_id = c.id AND m.status = 'confirmado') THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'conferida_com_titulo');
  END IF;
  IF EXISTS (SELECT 1 FROM public.asaas_auto_decisoes d WHERE d.charge_id = c.id AND d.desfeito_em IS NULL AND d.settlement_id IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.asaas_baixas_outra_forma b WHERE b.charge_id = c.id)
     OR EXISTS (SELECT 1 FROM public.financial_settlements s
                 WHERE (s.idempotency_key = 'asaas:baixa:' || c.account_id || ':' || c.external_id
                        OR s.idempotency_key LIKE 'asaas:baixa:' || c.account_id || ':r%:' || c.external_id
                        OR s.referencia = 'Asaas ' || c.external_id)
                   AND NOT s.is_reversal
                   AND NOT EXISTS (SELECT 1 FROM public.financial_settlements x WHERE x.reversed_of = s.id)) THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'tem_baixa_no_lardan');
  END IF;

  WITH u AS (
    UPDATE public.asaas_charge_matches m
       SET status = 'recusado', decidido_em = now(), decidido_por = _ator,
           motivo = 'Fatura encerrada: recebida em dinheiro no Asaas, sem título no Lardan'
     WHERE m.charge_id = c.id AND m.status = 'sugerido' RETURNING m.id)
  SELECT coalesce(array_agg(id), '{}') INTO v_sug FROM u;

  PERFORM set_config('lardann.asaas_link', 'on', true);
  UPDATE public.asaas_charges
     SET reconcile_status = 'ignorado',
         reconcile_note = 'Encerrada: recebida em dinheiro no Asaas, sem título no Lardan. ' || coalesce(_motivo, '')
   WHERE id = c.id;
  PERFORM set_config('lardann.asaas_link', v_prev, true);

  INSERT INTO public.asaas_dinheiro_encerradas (charge_id, account_id, external_id, value_cents, due_date, payment_date, party_id,
                                                origem, lote, motivo, sugestoes_recusadas, encerrada_por)
  VALUES (c.id, c.account_id, c.external_id, c.value_cents, c.due_date, c.payment_date, c.party_id,
          _origem, _lote, coalesce(nullif(btrim(_motivo), ''), 'Recebida em dinheiro no Asaas, sem título no Lardan'), v_sug, _ator)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok', true, 'registro', v_id, 'external_id', c.external_id, 'value_cents', c.value_cents);
END $fn$;
REVOKE ALL ON FUNCTION public.asaas_dinheiro_encerrar_nucleo(uuid, text, text, text, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.asaas_dinheiro_encerrar_nucleo(uuid, text, text, text, uuid) TO service_role;

-- Lote conferido: tudo ou nada, com quantidade e total esperados.
CREATE OR REPLACE FUNCTION public.asaas_dinheiro_encerrar_lote(_pays text[], _lote text, _motivo text, _qtd int, _total_cents bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE ch record; r jsonb; v_n int := 0; v_total bigint := 0; v_dist int;
BEGIN
  IF coalesce(btrim(_lote), '') = '' OR coalesce(btrim(_motivo), '') = '' THEN RAISE EXCEPTION 'Lote e motivo são obrigatórios.'; END IF;
  SELECT count(DISTINCT p) INTO v_dist FROM unnest(_pays) p;
  IF v_dist <> coalesce(array_length(_pays, 1), 0) OR v_dist <> _qtd THEN
    RAISE EXCEPTION 'Lista com % códigos distintos; esperado %.', v_dist, _qtd;
  END IF;
  FOR ch IN
    SELECT c.id, c.external_id, c.value_cents
      FROM public.asaas_charges c JOIN public.asaas_accounts ac ON ac.id = c.account_id AND ac.environment = 'producao'
     WHERE c.external_id = ANY(_pays) ORDER BY c.due_date, c.external_id
  LOOP
    r := public.asaas_dinheiro_encerrar_nucleo(ch.id, 'lote', _lote, _motivo, NULL);
    IF NOT (r->>'ok')::boolean THEN
      RAISE EXCEPTION 'Fatura % não pode ser encerrada: %. Nada foi alterado.', ch.external_id, r->>'motivo';
    END IF;
    v_n := v_n + 1; v_total := v_total + ch.value_cents;
  END LOOP;
  IF v_n <> _qtd OR v_total <> _total_cents THEN
    RAISE EXCEPTION 'Conferência não fechou: % faturas / % centavos; esperado % / %. Nada foi alterado.', v_n, v_total, _qtd, _total_cents;
  END IF;
  INSERT INTO public.audit_logs (action, entity, entity_id, payload)
  VALUES ('asaas.dinheiro_sem_titulo.lote', 'asaas_dinheiro_encerradas', _lote,
          jsonb_build_object('lote', _lote, 'motivo', _motivo, 'faturas', v_n, 'total_cents', v_total));
  RETURN jsonb_build_object('lote', _lote, 'encerradas', v_n, 'total_cents', v_total);
END $fn$;
REVOKE ALL ON FUNCTION public.asaas_dinheiro_encerrar_lote(text[], text, text, int, bigint) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.asaas_dinheiro_encerrar_lote(text[], text, text, int, bigint) TO service_role;

-- Reabrir (desfazer): a fatura volta a aparecer para conferência. Nada financeiro é criado.
CREATE OR REPLACE FUNCTION public.asaas_dinheiro_reabrir(_charge uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE e record; v_prev text := coalesce(nullif(current_setting('lardann.asaas_link', true), ''), 'off');
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_capability(auth.uid(), 'finance.receivable.manage') THEN
    RAISE EXCEPTION 'Sem permissão.';
  END IF;
  IF length(coalesce(btrim(_motivo), '')) < 5 THEN RAISE EXCEPTION 'Informe o motivo para reabrir a fatura.'; END IF;
  SELECT * INTO e FROM public.asaas_dinheiro_encerradas WHERE charge_id = _charge AND reaberta_em IS NULL FOR UPDATE;
  IF e.id IS NULL THEN RAISE EXCEPTION 'Esta fatura não está encerrada.'; END IF;
  UPDATE public.asaas_dinheiro_encerradas SET reaberta_em = now(), reaberta_por = auth.uid(), reaberta_motivo = btrim(_motivo) WHERE id = e.id;
  UPDATE public.asaas_charge_matches SET status = 'sugerido', decidido_em = NULL, decidido_por = NULL, motivo = NULL
   WHERE id = ANY(e.sugestoes_recusadas) AND status = 'recusado';
  PERFORM set_config('lardann.asaas_link', 'on', true);
  UPDATE public.asaas_charges SET reconcile_status = 'pendente', reconcile_note = 'Reaberta: ' || btrim(_motivo)
   WHERE id = _charge AND reconcile_status = 'ignorado';
  PERFORM set_config('lardann.asaas_link', v_prev, true);
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'asaas.dinheiro_sem_titulo.reabrir', 'asaas_charges', _charge::text,
          jsonb_build_object('external_id', e.external_id, 'value_cents', e.value_cents, 'motivo', btrim(_motivo), 'registro', e.id));
  RETURN jsonb_build_object('ok', true, 'external_id', e.external_id);
END $fn$;
REVOKE ALL ON FUNCTION public.asaas_dinheiro_reabrir(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.asaas_dinheiro_reabrir(uuid, text) TO authenticated, service_role;

-- Regra permanente: a fatura que PASSA a "recebida em dinheiro" sem título encerra sozinha;
-- se o Asaas mudar a situação depois, ou ela ganhar título, o encerramento é desfeito.
CREATE OR REPLACE FUNCTION public.asaas_dinheiro_sem_titulo_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_prev text := coalesce(nullif(current_setting('lardann.asaas_link', true), ''), 'off');
BEGIN
  IF NEW.external_status = 'RECEIVED_IN_CASH' AND NEW.reconcile_status = 'pendente'
     AND NEW.title_id IS NULL AND NEW.installment_id IS NULL
     AND (TG_OP = 'INSERT' OR OLD.external_status IS DISTINCT FROM 'RECEIVED_IN_CASH') THEN
    BEGIN
      PERFORM public.asaas_dinheiro_encerrar_nucleo(NEW.id, 'regra', NULL, 'Regra automática 0448', NULL);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'asaas_dinheiro_sem_titulo: % não encerrada (%).', NEW.external_id, SQLERRM;
    END;
    RETURN NULL;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.reconcile_status = 'ignorado' THEN
    IF NEW.reconcile_status <> 'ignorado' THEN
      UPDATE public.asaas_dinheiro_encerradas
         SET reaberta_em = now(), reaberta_motivo = 'A fatura saiu de encerrada (' || NEW.reconcile_status || ')'
       WHERE charge_id = NEW.id AND reaberta_em IS NULL;
    ELSIF NEW.external_status IS DISTINCT FROM 'RECEIVED_IN_CASH'
          AND EXISTS (SELECT 1 FROM public.asaas_dinheiro_encerradas WHERE charge_id = NEW.id AND reaberta_em IS NULL) THEN
      UPDATE public.asaas_dinheiro_encerradas
         SET reaberta_em = now(), reaberta_motivo = 'Situação mudou no Asaas para ' || coalesce(NEW.external_status, '?')
       WHERE charge_id = NEW.id AND reaberta_em IS NULL;
      PERFORM set_config('lardann.asaas_link', 'on', true);
      UPDATE public.asaas_charges SET reconcile_status = 'pendente',
             reconcile_note = 'Reaberta: situação mudou no Asaas para ' || coalesce(NEW.external_status, '?')
       WHERE id = NEW.id;
      PERFORM set_config('lardann.asaas_link', v_prev, true);
    END IF;
  END IF;
  RETURN NULL;
END $fn$;
REVOKE ALL ON FUNCTION public.asaas_dinheiro_sem_titulo_trg() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS asaas_dinheiro_sem_titulo ON public.asaas_charges;
CREATE TRIGGER asaas_dinheiro_sem_titulo AFTER INSERT OR UPDATE ON public.asaas_charges
  FOR EACH ROW EXECUTE FUNCTION public.asaas_dinheiro_sem_titulo_trg();

-- A conferência por valor/fatura deixa de sugerir vínculo para fatura encerrada.
DO $do$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'asaas_conferencia_gerar';
  IF d IS NULL OR d LIKE '%0448%' THEN RETURN; END IF;
  n := replace(d, $a$where c.title_id is null and coalesce(c.external_status,'') not in ('DELETED','REFUNDED')$a$,
                  $a$where c.title_id is null and c.reconcile_status <> 'ignorado' /* 0448 */ and coalesce(c.external_status,'') not in ('DELETED','REFUNDED')$a$);
  n := replace(n, $a$where c.title_id is null and c.external_status in ('RECEIVED','RECEIVED_IN_CASH','CONFIRMED')$a$,
                  $a$where c.title_id is null and c.reconcile_status <> 'ignorado' /* 0448 */ and c.external_status in ('RECEIVED','RECEIVED_IN_CASH','CONFIRMED')$a$);
  IF (length(n) - length(replace(n, '/* 0448 */', ''))) / length('/* 0448 */') <> 2 THEN
    RAISE EXCEPTION 'asaas_conferencia_gerar mudou de forma: ajuste 0448 não aplicado.';
  END IF;
  EXECUTE n;
END $do$;