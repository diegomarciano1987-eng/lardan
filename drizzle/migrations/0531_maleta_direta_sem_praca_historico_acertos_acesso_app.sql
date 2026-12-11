-- 0531 (Diego/Daniel, 11/12/2026)
-- 1) Maleta direta não pede praça: consultora sem praça sai pela praça interna "LARDAN (DIRETO)"; o cadastro dela não é alterado.
-- 2) Histórico de acertos por maleta na ficha da consultora (só leitura).
-- 3) Acesso ao aplicativo da consultora para quem já tem conta (colaboradora que também é consultora): mesmo login.

-- ------------------------------------------------------------------ 1) maleta direta sem praça
INSERT INTO public.cob_pracas (codigo, nome, ativo) VALUES (9000, 'LARDAN (DIRETO)', true)
ON CONFLICT (codigo) DO NOTHING;

CREATE OR REPLACE FUNCTION public.praca_lardan_direta() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT id FROM public.cob_pracas WHERE codigo = 9000
$$;
REVOKE ALL ON FUNCTION public.praca_lardan_direta() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.praca_lardan_direta() TO authenticated, service_role;

DO $do$
DECLARE d text; n text;
  velho_dir text := $v$  IF v_praca IS NULL THEN
    IF _praca IS NULL THEN RAISE EXCEPTION 'Esta consultora ainda não tem praça: escolha a praça da cidade dela.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cob_pracas WHERE id = _praca AND ativo) THEN RAISE EXCEPTION 'Escolha uma praça ativa.'; END IF;
    UPDATE public.consultant_profiles SET praca_id = _praca WHERE party_id = _consultora AND praca_id IS NULL;
    v_praca := _praca;
    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (auth.uid(), 'maleta_direta_praca', 'consultant_profiles', _consultora::text, jsonb_build_object('praca', _praca));
  END IF;$v$;
  novo_dir text := $v$  -- 0531: maleta direta não depende de praça. Sem praça no cadastro, sai pela praça interna da Lardan; o cadastro não muda.
  IF v_praca IS NULL THEN
    v_praca := public.praca_lardan_direta();
    IF v_praca IS NULL THEN RAISE EXCEPTION 'Praça interna da Lardan não encontrada.'; END IF;
  END IF;$v$;
  velho_chk text := $v$  IF NOT EXISTS (SELECT 1 FROM consultant_profiles WHERE party_id = _consultora AND praca_id = r.praca_id) THEN$v$;
  novo_chk text := $v$  IF NOT r.direta /*0531*/ AND NOT EXISTS (SELECT 1 FROM consultant_profiles WHERE party_id = _consultora AND praca_id = r.praca_id) THEN$v$;
  velho_vinc text := $v$  IF public.colab_rede_toda() AND public.colab_rem_ok(r.id) AND public.colab_party_ok(_consultora)$v$;
  novo_vinc text := $v$  IF NOT r.direta /*0531*/ AND public.colab_rede_toda() AND public.colab_rem_ok(r.id) AND public.colab_party_ok(_consultora)$v$;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'maleta_direta_abrir';
  n := replace(d, velho_dir, novo_dir);
  IF n = d THEN RAISE EXCEPTION '0531: trecho da praça em maleta_direta_abrir não encontrado'; END IF;
  EXECUTE n;

  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'remessa_abrir_maleta';
  n := replace(d, velho_chk, novo_chk);
  IF n = d THEN RAISE EXCEPTION '0531: conferência de praça em remessa_abrir_maleta não encontrada'; END IF;
  d := n; n := replace(d, velho_vinc, novo_vinc);
  IF n = d THEN RAISE EXCEPTION '0531: vínculo automático em remessa_abrir_maleta não encontrado'; END IF;
  EXECUTE n;

  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'remessa_abrir_segunda_maleta';
  n := replace(d, velho_chk, novo_chk);
  IF n = d THEN RAISE EXCEPTION '0531: conferência de praça em remessa_abrir_segunda_maleta não encontrada'; END IF;
  EXECUTE n;
END $do$;

-- ------------------------------------------------------------------ 2) histórico de acertos por maleta
CREATE OR REPLACE FUNCTION public.consultora_acertos_historico(_party uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); tudo boolean; res jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Entre para ver os acertos.' USING errcode = '42501'; END IF;
  tudo := public.has_capability(uid, 'kit.manage') OR public.has_capability(uid, 'kit.view.all') OR public.cob_pode(uid);
  IF NOT tudo AND NOT public.has_role(uid, 'representante') THEN RAISE EXCEPTION 'Sem acesso aos acertos.' USING errcode = '42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'cycle_id', x.id, 'maleta', x.code, 'ciclo', x.cycle_no, 'remessa', x.numero, 'status', x.status,
      'saida', x.saida, 'acerto_em', x.acerto, 'pecas', x.quantity_total, 'valor_cents', x.reference_total_cents,
      'tem_acerto', x.pb_id IS NOT NULL,
      'situacao', CASE WHEN x.pb_id IS NULL THEN CASE WHEN x.status IN ('recebida','operacao','acerto') THEN 'a_fazer' ELSE 'sem_acerto' END
                       WHEN x.pb_sit = 'pendencia' THEN 'pendencia'
                       WHEN x.pb_sit = 'aguardando_pagamento' THEN 'a_receber'
                       WHEN x.pb_sit = 'aguardando_conferencia' THEN 'a_conferir'
                       WHEN x.pb_sit = 'aberta' THEN CASE WHEN x.campo_em IS NOT NULL THEN 'conferido' ELSE 'lancando' END
                       ELSE 'encerrado' END,
      'fechado_em', x.fechada_em, 'vendido_cents', x.vendido, 'comissao_cents', x.comissao_cents,
      'valor_pagar_cents', x.valor_pagar_cents,
      'saldo_cents', CASE WHEN x.installment_id IS NOT NULL THEN public.fin_installment_saldo(x.installment_id) END)
    ORDER BY x.created_at DESC), '[]'::jsonb) INTO res
  FROM (
    SELECT c.id, c.created_at, c.cycle_no, c.status::text status, k.code, r.numero, c.quantity_total, c.reference_total_cents,
           (coalesce(c.shipped_at, c.received_at) AT TIME ZONE 'America/Sao_Paulo')::date saida,
           coalesce((pb.fechada_em AT TIME ZONE 'America/Sao_Paulo')::date, (c.due_at AT TIME ZONE 'America/Sao_Paulo')::date) acerto,
           pb.id pb_id, CASE WHEN pb.id IS NULL THEN NULL ELSE public.pre_baixa_situacao(pb) END pb_sit, pb.campo_em,
           (pb.fechada_em AT TIME ZONE 'America/Sao_Paulo')::date fechada_em,
           CASE WHEN pb.id IS NOT NULL AND pb.status <> 'aberta' THEN coalesce(pb.vendido_final_cents, pb.total_vendido_cents) END vendido,
           CASE WHEN pb.id IS NOT NULL AND pb.status <> 'aberta' THEN pb.comissao_cents END comissao_cents,
           CASE WHEN pb.id IS NOT NULL AND pb.status <> 'aberta' THEN coalesce(pb.valor_final_cents, pb.valor_pagar_cents) END valor_pagar_cents,
           pb.installment_id
    FROM kit_cycles c JOIN kits k ON k.id = c.kit_id
    LEFT JOIN remessas r ON r.id = c.remessa_id
    LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = c.id AND pb.status <> 'cancelada'
    LEFT JOIN consultant_profiles cp ON cp.party_id = c.consultora_party_id
    WHERE c.consultora_party_id = ANY (coalesce(public.party_e_unificadas(_party), ARRAY[]::uuid[]) || _party)
      AND c.status <> 'cancelada'
      AND ((tudo AND public.kit_cycle_in_scope(c.id))
        OR (cp.representative_party_id IS NOT NULL AND public.rep_portal_pode(cp.representative_party_id)))
    ORDER BY c.created_at DESC LIMIT 200) x;
  RETURN res;
END $$;
REVOKE ALL ON FUNCTION public.consultora_acertos_historico(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultora_acertos_historico(uuid) TO authenticated, service_role;

-- ------------------------------------------------------------------ 3) acesso ao aplicativo para quem já tem conta
CREATE OR REPLACE FUNCTION public.consultora_acesso_situacao(_party uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); conta text; conta_id uuid; ativa boolean; inv record; em text; nome text; zap text;
  tem_papel boolean := false; eh_colab boolean := false; login_colab text;
BEGIN
  IF uid IS NULL OR NOT (public.access_pode_ver_convites(uid) OR public.access_rep_da_carteira(uid,_party)) THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  SELECT display_name INTO nome FROM public.parties WHERE id=_party;
  IF nome IS NULL THEN RAISE EXCEPTION 'Cadastro inexistente.'; END IF;
  SELECT id, email INTO conta_id, conta FROM public.profiles WHERE party_id=_party LIMIT 1;
  IF conta_id IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = conta_id AND role = 'consultora') INTO tem_papel;
    SELECT true, coalesce(nullif(usuario, ''), codigo) INTO eh_colab, login_colab FROM public.colab_acessos WHERE user_id = conta_id;
    eh_colab := coalesce(eh_colab, false);
    -- 0485: o nome de acesso da colaboradora só aparece para o Master
    IF NOT public.has_role(uid, 'master') THEN login_colab := NULL; END IF;
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.party_roles WHERE party_id=_party AND role='consultora' AND status='ativo') INTO ativa;
  SELECT value INTO em FROM public.contact_points WHERE party_id=_party AND kind='email' ORDER BY is_primary DESC NULLS LAST LIMIT 1;
  SELECT value INTO zap FROM public.contact_points WHERE party_id=_party AND kind='whatsapp' ORDER BY is_primary DESC NULLS LAST LIMIT 1;
  SELECT id, email, CASE WHEN status IN ('pendente','falha_envio') AND expires_at < now() THEN 'expirado' ELSE status END AS status,
         expires_at, envios, ultimo_envio_at, ultimo_erro, aceito_at
    INTO inv FROM public.access_invites WHERE party_id=_party ORDER BY created_at DESC LIMIT 1;
  RETURN jsonb_build_object('party_id',_party,'nome',nome,'conta_email',conta,'consultora_ativa',ativa,
    'conta_consultora', tem_papel, 'conta_colab', eh_colab, 'colab_login', login_colab,
    'pode_liberar', public.access_pode_conceder(uid, 'consultora'),
    'email',coalesce(inv.email, em),'whatsapp',zap,
    'convite', CASE WHEN inv.id IS NULL THEN NULL ELSE jsonb_build_object('id',inv.id,'email',inv.email,'status',inv.status,
      'expira',inv.expires_at,'envios',inv.envios,'ultimo_envio',inv.ultimo_envio_at,'erro',inv.ultimo_erro,'aceito_em',inv.aceito_at) END);
END $function$;

CREATE OR REPLACE FUNCTION public.consultora_acesso_mesmo_login(_party uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); v_user uuid; v_ativo boolean; n int; eh_colab boolean;
BEGIN
  IF uid IS NULL OR NOT public.access_pode_conceder(uid, 'consultora') THEN
    RAISE EXCEPTION 'Sem permissão para liberar o aplicativo da consultora.' USING errcode = '42501';
  END IF;
  IF NOT public.access_segundo_fator_sessao_ok() THEN
    RAISE EXCEPTION 'Confirme o segundo fator (autenticador) antes de liberar acessos.' USING errcode = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('convite:' || _party));
  IF NOT EXISTS (SELECT 1 FROM public.parties p WHERE p.id = _party AND p.status NOT IN ('bloqueado','desligado')) THEN
    RAISE EXCEPTION 'Cadastro inexistente, bloqueado ou desligado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.party_roles WHERE party_id = _party AND role = 'consultora' AND status = 'ativo') THEN
    RAISE EXCEPTION 'Esta pessoa ainda não é consultora ativa no cadastro.';
  END IF;
  SELECT count(*) INTO n FROM public.profiles WHERE party_id = _party;
  IF n = 0 THEN RAISE EXCEPTION 'Esta pessoa ainda não tem conta: gere o convite para ela criar a senha.'; END IF;
  IF n > 1 THEN RAISE EXCEPTION 'Há mais de uma conta ligada a este cadastro: confira em Acessos antes de liberar.'; END IF;
  SELECT id, is_active INTO v_user, v_ativo FROM public.profiles WHERE party_id = _party;
  IF NOT coalesce(v_ativo, false) THEN RAISE EXCEPTION 'A conta desta pessoa está desativada.'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.colab_acessos WHERE user_id = v_user) INTO eh_colab;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_user AND role = 'consultora') THEN
    RETURN jsonb_build_object('ok', true, 'repetido', true, 'colab', eh_colab);
  END IF;
  INSERT INTO public.user_roles (user_id, role, granted_by) VALUES (v_user, 'consultora', uid) ON CONFLICT DO NOTHING;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'access.consultora.mesmo_login', 'user_roles', v_user::text, jsonb_build_object('party_id', _party, 'colaboradora', eh_colab));
  RETURN jsonb_build_object('ok', true, 'repetido', false, 'colab', eh_colab);
END $$;
REVOKE ALL ON FUNCTION public.consultora_acesso_mesmo_login(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultora_acesso_mesmo_login(uuid) TO authenticated, service_role;
