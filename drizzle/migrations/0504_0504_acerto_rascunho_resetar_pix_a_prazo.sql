-- 0504 (Diego, 10/12/2026) — Acerto: bipagem salva para continuar depois, resetar acerto e Pix a prazo.
CREATE TABLE IF NOT EXISTS public.acerto_rascunhos (
  cycle_id uuid PRIMARY KEY REFERENCES public.kit_cycles(id) ON DELETE CASCADE,
  leituras jsonb NOT NULL,
  pecas integer NOT NULL DEFAULT 0,
  salvo_por uuid,
  salvo_em timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.acerto_rascunhos IS 'Bipagem do acerto ainda não conferida (uma linha por acerto, chave = primeira maleta do grupo). Não mexe em estoque nem em dinheiro.';
REVOKE ALL ON public.acerto_rascunhos FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.acerto_rascunhos TO service_role;
ALTER TABLE public.acerto_rascunhos ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.acerto_rascunho_salvar(_cycle uuid, _leituras jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; n int; quando timestamptz := now();
BEGIN
 IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
 IF _leituras IS NULL OR jsonb_typeof(_leituras) <> 'array' OR jsonb_array_length(_leituras) > 5000 THEN RAISE EXCEPTION 'Leituras inválidas.'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(_leituras) e WHERE coalesce(e->>'variant_id', '') !~* '^[0-9a-f-]{36}$' OR coalesce(e->>'qtd', '') !~ '^[0-9]{1,4}$') THEN RAISE EXCEPTION 'Leituras inválidas.'; END IF;
 ids := public.pre_baixa_grupo_ciclos(_cycle);
 IF EXISTS (SELECT 1 FROM kit_pre_baixas WHERE cycle_id = ANY (ids) AND status <> 'aberta') THEN RAISE EXCEPTION 'O acerto desta maleta já foi fechado.'; END IF;
 SELECT coalesce(sum((e->>'qtd')::int), 0) INTO n FROM jsonb_array_elements(_leituras) e;
 INSERT INTO acerto_rascunhos (cycle_id, leituras, pecas, salvo_por, salvo_em) VALUES (ids[1], _leituras, n, auth.uid(), quando)
 ON CONFLICT (cycle_id) DO UPDATE SET leituras = excluded.leituras, pecas = excluded.pecas, salvo_por = excluded.salvo_por, salvo_em = excluded.salvo_em;
 RETURN jsonb_build_object('salvo_em', quando, 'pecas', n);
END $function$;

-- Devolve a bipagem guardada; nada quando o acerto já fechou ou quando uma conferência mais nova foi gravada.
CREATE OR REPLACE FUNCTION public.acerto_rascunho_ler(_cycle uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; r acerto_rascunhos;
BEGIN
 IF NOT public.acerto_pode(_cycle, false) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
 ids := public.pre_baixa_grupo_ciclos(_cycle);
 SELECT * INTO r FROM acerto_rascunhos WHERE cycle_id = ids[1];
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF EXISTS (SELECT 1 FROM kit_pre_baixas WHERE cycle_id = ANY (ids) AND (status <> 'aberta' OR campo_em >= r.salvo_em)) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('leituras', r.leituras, 'pecas', r.pecas, 'salvo_em', r.salvo_em,
   'salvo_por', (SELECT coalesce(nullif(p.full_name, ''), 'equipe') FROM profiles p WHERE p.id = r.salvo_por));
END $function$;

-- Zera a bipagem do acerto ainda aberto: apaga o que estava guardado e desfaz a leitura já conferida. Acerto fechado não reseta.
CREATE OR REPLACE FUNCTION public.acerto_resetar(_cycle uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; antes jsonb; rasc jsonb;
BEGIN
 IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
 ids := public.pre_baixa_grupo_ciclos(_cycle);
 PERFORM 1 FROM kit_pre_baixas WHERE cycle_id = ANY (ids) FOR UPDATE;
 IF EXISTS (SELECT 1 FROM kit_pre_baixas WHERE cycle_id = ANY (ids) AND status <> 'aberta') THEN
   RAISE EXCEPTION 'Este acerto já foi fechado: só a equipe consegue desfazer.'; END IF;
 SELECT to_jsonb(r) INTO rasc FROM acerto_rascunhos r WHERE r.cycle_id = ids[1];
 SELECT coalesce(jsonb_agg(jsonb_build_object('pre_baixa', i.pre_baixa_id, 'variant_id', i.variant_id, 'devolvida', i.qtd_devolvida_campo, 'vendida', i.qtd_vendida)), '[]'::jsonb) INTO antes
   FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) AND p.campo_em IS NOT NULL;
 UPDATE kit_pre_baixa_itens i SET qtd_devolvida_campo = NULL, qtd_vendida = i.qtd_app
   FROM kit_pre_baixas p WHERE p.id = i.pre_baixa_id AND p.cycle_id = ANY (ids) AND p.campo_em IS NOT NULL;
 UPDATE kit_pre_baixas SET campo_em = NULL, campo_por = NULL, origem = 'app', updated_at = now() WHERE cycle_id = ANY (ids) AND campo_em IS NOT NULL;
 DELETE FROM acerto_rascunhos WHERE cycle_id = ids[1];
 INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'acerto.resetado', 'kit_cycles', _cycle::text,
   jsonb_build_object('ciclos', to_jsonb(ids), 'conferido_antes', antes, 'rascunho_antes', rasc));
 RETURN public.acerto_conferido(_cycle);
END $function$;

-- Pix a prazo: o saldo do acerto passa a vencer na data escolhida (boleto com Pix sai pelo motor oficial do Asaas).
CREATE OR REPLACE FUNCTION public.acerto_prazo_definir(_installment uuid, _vencimento date)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c uuid; i financial_installments; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 c := public.acerto_parcela(_installment);
 SELECT * INTO i FROM financial_installments WHERE id = _installment FOR UPDATE;
 IF public.fin_installment_saldo(_installment) <= 0 THEN RAISE EXCEPTION 'Este acerto já está pago.'; END IF;
 IF _vencimento IS NULL OR _vencimento <= hoje THEN RAISE EXCEPTION 'Pix a prazo: escolha uma data depois de hoje.'; END IF;
 IF _vencimento > hoje + 365 THEN RAISE EXCEPTION 'Pix a prazo: a data não pode passar de um ano.'; END IF;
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

REVOKE ALL ON FUNCTION public.acerto_rascunho_salvar(uuid, jsonb), public.acerto_rascunho_ler(uuid), public.acerto_resetar(uuid), public.acerto_prazo_definir(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_rascunho_salvar(uuid, jsonb), public.acerto_rascunho_ler(uuid), public.acerto_resetar(uuid), public.acerto_prazo_definir(uuid, date) TO authenticated, service_role;