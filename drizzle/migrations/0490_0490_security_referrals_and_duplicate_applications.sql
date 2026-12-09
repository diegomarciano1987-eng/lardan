CREATE OR REPLACE FUNCTION public.consultant_referral_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  mudou boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    mudou := NEW.sponsor_party_id IS NOT NULL OR NEW.sponsor_set_at IS NOT NULL OR NEW.sponsor_origin IS NOT NULL;
  ELSE
    mudou := NEW.sponsor_party_id IS DISTINCT FROM OLD.sponsor_party_id
          OR NEW.sponsor_set_at IS DISTINCT FROM OLD.sponsor_set_at
          OR NEW.sponsor_origin IS DISTINCT FROM OLD.sponsor_origin;
  END IF;

  -- O navegador nunca grava a madrinha diretamente. As rotinas privilegiadas de
  -- indicação e a correção auditada da Matriz executam como dona da rotina.
  IF mudou AND current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'A madrinha só pode ser definida pelo link de indicação ou pela Matriz.' USING errcode = '42501';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS aa_consultant_referral_guard ON public.consultant_profiles;
CREATE TRIGGER aa_consultant_referral_guard
BEFORE INSERT OR UPDATE OF sponsor_party_id, sponsor_set_at, sponsor_origin ON public.consultant_profiles
FOR EACH ROW EXECUTE FUNCTION public.consultant_referral_guard();

CREATE OR REPLACE FUNCTION public.consultora_madrinha_definir(_party uuid, _madrinha uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE antes uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'master') THEN
    RAISE EXCEPTION 'Somente a Matriz pode corrigir a madrinha.' USING errcode = '42501';
  END IF;
  IF _madrinha = _party THEN RAISE EXCEPTION 'A consultora não pode ser madrinha dela mesma.'; END IF;
  IF _madrinha IS NOT NULL AND NOT EXISTS (SELECT 1 FROM party_roles WHERE party_id = _madrinha AND role = 'consultora') THEN
    RAISE EXCEPTION 'A madrinha precisa ser consultora.';
  END IF;
  SELECT sponsor_party_id INTO antes FROM consultant_profiles WHERE party_id = _party;
  INSERT INTO consultant_profiles (party_id, sponsor_party_id, sponsor_set_at, sponsor_origin) VALUES (_party, _madrinha, now(), 'manual')
  ON CONFLICT (party_id) DO UPDATE SET sponsor_party_id = excluded.sponsor_party_id, sponsor_set_at = now(), sponsor_origin = 'manual';
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'consultora.madrinha', 'consultant_profiles', _party::text, jsonb_build_object('antes', antes, 'depois', _madrinha));
END
$function$;
REVOKE ALL ON FUNCTION public.consultora_madrinha_definir(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultora_madrinha_definir(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.submit_candidatura(_payload jsonb, _tracking jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_stage uuid;
  v_wa text := regexp_replace(coalesce(_payload->>'whatsapp',''), '\D', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(_payload->>'email',''))), '');
  v_ip inet := nullif(btrim(coalesce(_tracking->>'ip','')), '')::inet;
  v_ua text := left(coalesce(_tracking->>'user_agent',''), 500);
  v_src text;
  v_parsed jsonb;
  v_dup boolean := false;
  v_recent integer;
  v_first text := left(btrim(coalesce(_payload->>'first_name','')), 80);
  v_last  text := left(btrim(coalesce(_payload->>'last_name','')), 120);
  v_cpf   text := nullif(regexp_replace(coalesce(_payload->>'cpf',''), '\D', '', 'g'), '');
  v_full  text;
  v_rep_cod text := lower(btrim(coalesce(_tracking->>'representante','')));
  v_rep uuid;
  v_pode boolean := true;
BEGIN
  IF length(v_first) < 2 THEN RAISE EXCEPTION 'nome_invalido'; END IF;
  IF length(v_last) < 2 THEN RAISE EXCEPTION 'sobrenome_invalido'; END IF;
  v_full := left(btrim(v_first || ' ' || v_last), 160);

  IF v_cpf IS NULL OR NOT public.cpf_is_valid(v_cpf) THEN RAISE EXCEPTION 'cpf_invalido'; END IF;
  IF length(v_wa) < 10 THEN RAISE EXCEPTION 'whatsapp_invalido'; END IF;
  IF length(btrim(coalesce(_payload->>'city',''))) < 2 THEN RAISE EXCEPTION 'cidade_invalida'; END IF;
  IF upper(coalesce(_payload->>'uf','')) !~ '^[A-Z]{2}$' THEN RAISE EXCEPTION 'uf_invalida'; END IF;
  IF coalesce(_payload->>'privacy_version','') = '' THEN RAISE EXCEPTION 'privacidade_ausente'; END IF;
  IF v_email IS NOT NULL AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'email_invalido'; END IF;

  IF v_ip IS NOT NULL THEN
    SELECT count(*) INTO v_recent FROM public.candidatura_submissions
     WHERE ip = v_ip AND created_at > now() - interval '10 minutes';
    IF v_recent >= 5 THEN RAISE EXCEPTION 'limite_envios'; END IF;
  END IF;
  IF NOT public.seguranca_limite('candidatura:cpf:' || v_cpf, 3, 86400) THEN RAISE EXCEPTION 'limite_envios'; END IF;
  IF NOT public.seguranca_limite('candidatura:total', 200, 3600) THEN RAISE EXCEPTION 'limite_envios'; END IF;

  IF v_rep_cod ~ '^lc-[0-9]{6}$' THEN
    SELECT p.id INTO v_rep FROM public.parties p
      JOIN public.party_roles pr ON pr.party_id = p.id AND pr.role = 'representante' AND pr.status = 'ativo'
     WHERE lower(p.code) = v_rep_cod
     ORDER BY p.created_at LIMIT 1;
  END IF;

  v_src := public.crm_normalize_source(_tracking);
  v_parsed := public.crm_parse_ua(v_ua);

  SELECT * INTO v_lead FROM public.leads
   WHERE cpf_digits = v_cpf OR (cpf_digits IS NULL AND (whatsapp_norm = v_wa OR (v_email IS NOT NULL AND email_norm = v_email)))
   ORDER BY created_at DESC LIMIT 1;

  IF FOUND THEN
    v_dup := true;
    v_pode := v_lead.cpf_digits IS NULL OR v_lead.whatsapp_norm = v_wa OR (v_email IS NOT NULL AND v_lead.email_norm = v_email);

    -- 0490: CPF sozinho não autoriza nem mesmo uma nova submissão ou evento
    -- no histórico da pessoa. A resposta permanece igual para não revelar dados.
    IF NOT v_pode THEN
      RETURN jsonb_build_object('protocol', v_lead.protocol, 'duplicate', true, 'pode_atualizar', false);
    END IF;

    UPDATE public.leads SET
      submissions_count = submissions_count + 1,
      email = coalesce(email, v_email),
      cpf = coalesce(cpf, v_cpf),
      first_name = coalesce(first_name, v_first),
      last_name = coalesce(last_name, v_last),
      financial_goal = coalesce(nullif(btrim(_payload->>'financial_goal'),''), financial_goal),
      availability = coalesce(nullif(btrim(_payload->>'availability'),''), availability),
      experience = coalesce(nullif(btrim(_payload->>'experience'),''), experience),
      audience = coalesce(nullif(btrim(_payload->>'audience'),''), audience),
      motivation = coalesce(nullif(btrim(_payload->>'motivation'),''), motivation),
      dream = coalesce(nullif(left(btrim(_payload->>'dream'), 300),''), dream),
      dream_value_cents = coalesce(CASE WHEN coalesce(_payload->>'dream_value_cents','') ~ '^[0-9]{1,12}$' THEN (_payload->>'dream_value_cents')::bigint END, dream_value_cents),
      last_touch = jsonb_build_object('source', v_src, 'tracking', _tracking, 'at', now()),
      representante_origem = CASE WHEN representante_party_id IS NULL AND v_rep IS NOT NULL THEN 'link' ELSE representante_origem END,
      representante_party_id = coalesce(representante_party_id, v_rep),
      updated_at = now()
    WHERE id = v_lead.id
    RETURNING * INTO v_lead;

    INSERT INTO public.candidatura_submissions (lead_id, protocol, payload, tracking, ip, user_agent, is_duplicate)
    VALUES (v_lead.id, v_lead.protocol, (_payload - 'email') - 'cpf', _tracking - 'ip', v_ip, v_ua, true);

    PERFORM public.crm_log(v_lead.id, 'submissao',
      'Nova candidatura recebida novamente pelo site',
      'Mesma pessoa identificada por CPF, WhatsApp ou e-mail. O histórico anterior foi mantido.',
      jsonb_build_object('source', v_src, 'duplicate', true), NULL);

    RETURN jsonb_build_object('protocol', v_lead.protocol, 'duplicate', true, 'pode_atualizar', true);
  END IF;

  SELECT id INTO v_stage FROM public.candidatura_stages
   WHERE is_initial AND is_active ORDER BY sort_order LIMIT 1;
  IF v_stage IS NULL THEN
    SELECT id INTO v_stage FROM public.candidatura_stages WHERE is_active ORDER BY sort_order LIMIT 1;
  END IF;

  INSERT INTO public.leads (
    full_name, first_name, last_name, cpf,
    whatsapp, email, street, street_number, no_number, city, uf, postal_code,
    financial_goal, availability, experience, audience, motivation, dream, dream_value_cents,
    source, entry_url, utm, privacy_version, marketing_consent,
    stage_id, stage_entered_at, landing_page, referrer, first_referrer,
    gclid, fbclid, msclkid, ip, user_agent, browser, os, device_type, language,
    source_normalized, first_touch, last_touch,
    representante_party_id, representante_origem
  ) VALUES (
    v_full, v_first, v_last, v_cpf,
    left(btrim(_payload->>'whatsapp'), 32),
    v_email,
    left(btrim(_payload->>'street'), 200),
    CASE WHEN (_payload->>'no_number')::boolean IS TRUE THEN NULL ELSE left(btrim(_payload->>'street_number'), 20) END,
    coalesce((_payload->>'no_number')::boolean, false),
    left(btrim(_payload->>'city'), 120),
    upper(_payload->>'uf'),
    left(btrim(_payload->>'postal_code'), 20),
    left(btrim(_payload->>'financial_goal'), 200),
    left(btrim(_payload->>'availability'), 200),
    left(btrim(_payload->>'experience'), 400),
    left(btrim(_payload->>'audience'), 400),
    left(btrim(_payload->>'motivation'), 2000),
    nullif(left(btrim(coalesce(_payload->>'dream','')), 300), ''),
    CASE WHEN coalesce(_payload->>'dream_value_cents','') ~ '^[0-9]{1,12}$' THEN (_payload->>'dream_value_cents')::bigint END,
    left(coalesce(_payload->>'source', 'site/seja-lardan'), 120),
    left(_tracking->>'landing_page', 500),
    coalesce(_tracking->'utm', '{}'::jsonb),
    left(_payload->>'privacy_version', 60),
    coalesce((_payload->>'marketing_consent')::boolean, false),
    v_stage, now(),
    left(_tracking->>'landing_page', 500),
    left(_tracking->>'referrer', 500),
    left(coalesce(_tracking->>'first_referrer', _tracking->>'referrer'), 500),
    left(_tracking->>'gclid', 200), left(_tracking->>'fbclid', 200), left(_tracking->>'msclkid', 200),
    v_ip, v_ua,
    v_parsed->>'browser', v_parsed->>'os', v_parsed->>'device_type',
    left(_tracking->>'language', 20),
    v_src,
    jsonb_build_object('source', v_src, 'tracking', _tracking - 'ip', 'at', now()),
    jsonb_build_object('source', v_src, 'tracking', _tracking - 'ip', 'at', now()),
    v_rep, CASE WHEN v_rep IS NOT NULL THEN 'link' END
  ) RETURNING * INTO v_lead;

  INSERT INTO public.candidatura_submissions (lead_id, protocol, payload, tracking, ip, user_agent)
  VALUES (v_lead.id, v_lead.protocol, (_payload - 'email') - 'cpf', _tracking - 'ip', v_ip, v_ua);

  PERFORM public.crm_log(v_lead.id, 'submissao', 'Candidatura recebida pelo site', NULL,
    jsonb_build_object('protocol', v_lead.protocol), NULL);
  PERFORM public.crm_log(v_lead.id, 'origem',
    'Origem identificada: ' || v_src, NULL, jsonb_build_object('source', v_src), NULL);

  IF v_rep IS NOT NULL THEN
    PERFORM public.crm_log(v_lead.id, 'responsavel',
      'Veio pelo link do representante ' || coalesce((SELECT display_name FROM public.parties WHERE id = v_rep), ''), NULL,
      jsonb_build_object('representante', v_rep, 'codigo', v_rep_cod), NULL);
  END IF;

  INSERT INTO public.candidatura_stage_history (lead_id, to_stage_id, note)
  VALUES (v_lead.id, v_stage, 'Entrada automática pelo formulário');

  INSERT INTO public.candidatura_assessments (lead_id, assessment_type, status)
  VALUES (v_lead.id, 'disc', 'nao_realizado');

  RETURN jsonb_build_object('protocol', v_lead.protocol, 'duplicate', false);
END
$function$;

CREATE OR REPLACE FUNCTION public.captacao_reenvio(_protocolo text, _payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  l leads;
  v_wa text := regexp_replace(coalesce(_payload->>'whatsapp', ''), '\D', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(_payload->>'email', ''))), '');
  v_first text := left(btrim(coalesce(_payload->>'first_name', '')), 80);
  v_last text := left(btrim(coalesce(_payload->>'last_name', '')), 120);
  v_reabrir boolean;
  v_mesma boolean;
  v_nova uuid;
  v_antes jsonb;
  v_teste_ok boolean;
BEGIN
  SELECT * INTO l FROM leads WHERE protocol = _protocolo FOR UPDATE;
  IF l.id IS NULL THEN RETURN jsonb_build_object('aberta', false, 'reaberta', false, 'motivo', 'sem_candidatura'); END IF;

  v_reabrir := l.archived_at IS NOT NULL OR l.outcome <> 'aberta';
  v_mesma := (length(v_wa) >= 10 AND l.whatsapp_norm = v_wa) OR (v_email IS NOT NULL AND l.email_norm = v_email);

  -- 0490: a confirmação de identidade vem antes de qualquer escrita, inclusive
  -- para candidatura aprovada ou com maleta.
  IF NOT v_mesma THEN
    RETURN jsonb_build_object('aberta', NOT v_reabrir, 'reaberta', false, 'mesmo_contato', false, 'motivo', 'contato_diferente');
  END IF;

  IF l.outcome = 'ganha' OR public.crm_lead_maleta(l) IS NOT NULL THEN
    PERFORM public.crm_log(l.id, 'submissao', 'Reenvio de quem já foi aprovada',
      'A candidatura não foi alterada. Confira com a equipe se ela precisa de algo.', jsonb_build_object('reenvio', true), NULL);
    RETURN jsonb_build_object('aberta', false, 'reaberta', false, 'mesmo_contato', true, 'motivo', 'ja_aprovada');
  END IF;

  v_antes := jsonb_build_object('nome', l.full_name, 'whatsapp', l.whatsapp, 'email', l.email, 'cidade', l.city, 'uf', l.uf,
                                'arquivada_em', l.archived_at, 'desfecho', l.outcome);

  UPDATE leads SET
    first_name = CASE WHEN length(v_first) >= 2 THEN v_first ELSE first_name END,
    last_name = CASE WHEN length(v_last) >= 2 THEN v_last ELSE last_name END,
    full_name = CASE WHEN length(v_first) >= 2 AND length(v_last) >= 2 THEN left(btrim(v_first || ' ' || v_last), 160) ELSE full_name END,
    whatsapp = CASE WHEN length(v_wa) >= 10 THEN left(btrim(_payload->>'whatsapp'), 32) ELSE whatsapp END,
    email = coalesce(v_email, email),
    street = coalesce(nullif(left(btrim(_payload->>'street'), 200), ''), street),
    street_number = CASE WHEN (_payload->>'no_number')::boolean IS TRUE THEN NULL
                         ELSE coalesce(nullif(left(btrim(_payload->>'street_number'), 20), ''), street_number) END,
    no_number = coalesce((_payload->>'no_number')::boolean, no_number),
    city = coalesce(nullif(left(btrim(_payload->>'city'), 120), ''), city),
    uf = coalesce(nullif(upper(_payload->>'uf'), ''), uf),
    postal_code = coalesce(nullif(left(btrim(_payload->>'postal_code'), 20), ''), postal_code),
    availability = coalesce(nullif(btrim(_payload->>'availability'), ''), availability),
    experience = coalesce(nullif(btrim(_payload->>'experience'), ''), experience),
    dream = coalesce(nullif(left(btrim(_payload->>'dream'), 300), ''), dream),
    dream_value_cents = coalesce(CASE WHEN coalesce(_payload->>'dream_value_cents', '') ~ '^[0-9]{1,12}$'
                                      THEN (_payload->>'dream_value_cents')::bigint END, dream_value_cents),
    marketing_consent = coalesce((_payload->>'marketing_consent')::boolean, marketing_consent),
    updated_at = now()
  WHERE id = l.id;

  IF v_reabrir THEN
    SELECT id INTO v_nova FROM candidatura_stages WHERE key = 'nova' AND is_active LIMIT 1;
    UPDATE leads SET archived_at = NULL, outcome = 'aberta', lost_at = NULL, lost_reason_id = NULL, lost_notes = NULL,
            first_response_at = NULL, next_followup_at = NULL,
           stage_id = coalesce(v_nova, stage_id), stage_entered_at = now(), updated_at = now()
     WHERE id = l.id;
    IF v_nova IS NOT NULL AND v_nova IS DISTINCT FROM l.stage_id THEN
      INSERT INTO candidatura_stage_history (lead_id, from_stage_id, to_stage_id, actor_id, note)
      VALUES (l.id, l.stage_id, v_nova, NULL, 'Reaberta: a candidata enviou o formulário de novo');
    END IF;
    UPDATE candidatura_testes SET cancelado_em = now(), atualizado_em = now() WHERE lead_id = l.id AND cancelado_em IS NULL;
    UPDATE candidatura_assessments SET status = 'nao_realizado', completed_at = NULL, result_reference = NULL,
           metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('reaberta_em', now()), updated_at = now()
     WHERE lead_id = l.id AND assessment_type = 'disc';
    PERFORM public.crm_log(l.id, 'submissao', 'Candidatura reaberta: enviou o formulário de novo',
      'Estava ' || CASE WHEN l.archived_at IS NOT NULL THEN 'arquivada' ELSE 'encerrada (' || l.outcome || ')' END
        || '. Nome e contato atualizados com o envio novo; testes antigos arquivados.',
      jsonb_build_object('antes', v_antes, 'reenvio', true), NULL);
  ELSE
    PERFORM public.crm_log(l.id, 'submissao', 'Dados atualizados pelo reenvio do site',
      'Mesma pessoa (WhatsApp ou e-mail igual). Os dados novos substituíram os anteriores.',
      jsonb_build_object('antes', v_antes, 'reenvio', true), NULL);
  END IF;

  SELECT EXISTS (SELECT 1 FROM candidatura_testes WHERE lead_id = l.id AND concluido_em IS NOT NULL AND cancelado_em IS NULL)
    INTO v_teste_ok;
  RETURN jsonb_build_object('aberta', true, 'reaberta', v_reabrir, 'mesmo_contato', true, 'teste_concluido', v_teste_ok);
END
$function$;