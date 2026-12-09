CREATE OR REPLACE FUNCTION public.access_invite_create(_party uuid, _email text, _roles app_role[], _token_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); r public.app_role; v_id uuid; em text := lower(btrim(coalesce(_email,'')));
  conflito text;
BEGIN
  IF uid IS NULL OR NOT (public.access_pode_ver_convites(uid) OR public.access_rep_da_carteira(uid,_party)) THEN RAISE EXCEPTION 'Sem permissão para convidar.'; END IF;
  IF em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido.'; END IF;
  IF _roles IS NULL OR array_length(_roles,1) IS NULL THEN RAISE EXCEPTION 'Escolha ao menos um papel.'; END IF;
  IF length(coalesce(_token_hash,'')) <> 64 THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
  FOREACH r IN ARRAY _roles LOOP
    IF NOT (public.access_pode_conceder(uid, r) OR (r='consultora' AND public.access_rep_da_carteira(uid,_party))) THEN RAISE EXCEPTION 'Você não pode conceder o papel %.', r; END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM public.parties WHERE id=_party) THEN RAISE EXCEPTION 'Cadastro inexistente.'; END IF;
  IF 'consultora' = ANY(_roles) AND NOT EXISTS (SELECT 1 FROM public.party_roles
       WHERE party_id=_party AND role='consultora') THEN
    RAISE EXCEPTION 'Só consultoras aprovadas (com papel de consultora no cadastro) podem ser convidadas como consultora.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('convite:' || _party));
  SELECT 'Esta pessoa já tem conta de acesso (' || coalesce(p.email,'sem e-mail') || ').' INTO conflito
    FROM public.profiles p WHERE p.party_id=_party;
  IF conflito IS NULL THEN
    SELECT 'Este e-mail já pertence à conta de outra pessoa.' INTO conflito
      FROM public.profiles p WHERE lower(p.email)=em AND p.party_id IS NOT NULL AND p.party_id<>_party
        AND NOT EXISTS (SELECT 1 FROM public.parties x WHERE x.id=p.party_id AND x.created_by=p.id);
  END IF;
  IF conflito IS NULL AND EXISTS (SELECT 1 FROM public.access_invites WHERE party_id=_party AND status IN ('pendente','falha_envio')) THEN
    conflito := 'Já existe convite pendente para esta pessoa. Use reenviar ou revogue antes.';
  END IF;
  IF conflito IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'conflito',conflito); END IF;
  -- 0485: o maior volume diário legítimo observado foi 20; 40 preserva o trabalho e impede disparo em massa.
  IF NOT public.seguranca_limite('access-invite:user:' || uid::text, 40, 86400)
     OR NOT public.seguranca_limite('access-invite:email:' || em, 3, 86400) THEN
    RAISE EXCEPTION 'Limite de convites atingido. Aguarde antes de enviar mais convites.';
  END IF;
  INSERT INTO public.access_invites(party_id,email,roles,token_hash,created_by)
  VALUES (_party, em, _roles, _token_hash, uid) RETURNING id INTO v_id;
  INSERT INTO public.access_invite_events(invite_id,evento,actor_id,payload)
  VALUES (v_id,'criado',uid,jsonb_build_object('email',em,'roles',_roles,'party_id',_party));
  INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,payload)
  VALUES (uid,'access.invite.create','access_invites',v_id,jsonb_build_object('party_id',_party,'roles',_roles));
  RETURN jsonb_build_object('ok',true,'id',v_id,'email',em);
END $function$;

CREATE OR REPLACE FUNCTION public.access_mfa_situacao()
 RETURNS TABLE(user_id uuid, email text, tem_autenticador boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(),'master') THEN RAISE EXCEPTION 'Somente o Master.'; END IF;
  IF coalesce(auth.jwt()->>'aal','') <> 'aal2' THEN RAISE EXCEPTION 'Entre com seu autenticador antes de ver o segundo fator da equipe.'; END IF;
  RETURN QUERY SELECT DISTINCT p.id, p.email,
    EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=p.id AND f.status='verified')
  FROM public.user_roles ur JOIN public.role_capabilities rc ON rc.role=ur.role
  JOIN public.profiles p ON p.id=ur.user_id AND p.is_active
  WHERE rc.capability ~ '^(finance\.|users\.|access\.)';
END $function$;

CREATE OR REPLACE FUNCTION public.access_mfa_exigir(_ligar boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE faltam text[];
BEGIN
  IF NOT public.has_role(auth.uid(),'master') THEN RAISE EXCEPTION 'Somente o Master.'; END IF;
  IF coalesce(auth.jwt()->>'aal','') <> 'aal2' THEN RAISE EXCEPTION 'Entre com o autenticador antes de alterar a exigência.'; END IF;
  IF _ligar THEN
    SELECT array_agg(DISTINCT coalesce(p.email,p.id::text)) INTO faltam
      FROM public.user_roles ur JOIN public.role_capabilities rc ON rc.role=ur.role
      JOIN public.profiles p ON p.id=ur.user_id AND p.is_active
     WHERE rc.capability ~ '^(finance\.|users\.|access\.)'
       AND NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=ur.user_id AND f.status='verified');
    IF faltam IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'faltam',faltam); END IF;
  END IF;
  UPDATE public.access_security_settings SET mfa_obrigatorio=_ligar, updated_by=auth.uid(), updated_at=now() WHERE true;
  INSERT INTO public.audit_logs(actor_id,action,entity,payload) VALUES (auth.uid(),'access.mfa.exigir','access_security_settings',jsonb_build_object('ligado',_ligar));
  RETURN jsonb_build_object('ok',true);
END $function$;

-- O par código/nome de acesso não é mais consultado antes da senha.
REVOKE EXECUTE ON FUNCTION public.colab_login_par(text) FROM PUBLIC, anon, authenticated;

-- O navegador grava a própria inscrição; o banco também impede endereços fora dos serviços de push conhecidos.
ALTER TABLE public.push_subscriptions
  ADD CONSTRAINT push_subscriptions_endpoint_conhecido CHECK (
    endpoint ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)(/|\?|$)'
  );
