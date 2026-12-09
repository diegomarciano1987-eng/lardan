-- 0479 — correções de segurança (apontamentos do scanner)

DO $mig$
DECLARE d text; n text;
BEGIN
  -- 1) vitrine: compra pública não grava e-mail em cliente já existente da consultora
  d := pg_get_functiondef('public.vitrine_comprar(text,jsonb,jsonb,text,text)'::regprocedure);
  n := replace(d, 'UPDATE consultant_clients SET ultima_interacao = now(), email = coalesce(consultant_clients.email, v_email) WHERE id = cli;',
                  'UPDATE consultant_clients SET ultima_interacao = now() WHERE id = cli;');
  IF n = d THEN RAISE EXCEPTION '0479: trecho da vitrine não encontrado'; END IF;
  EXECUTE n;

  -- 2) PDV: código do e-mail com sorteio criptográfico
  d := pg_get_functiondef('public.pdv_entrar_iniciar(text,text,text)'::regprocedure);
  n := replace(d, $a$cod := lpad((floor(random()*1000000))::int::text, 6, '0');$a$,
                  $a$cod := lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');$a$);
  IF n = d THEN RAISE EXCEPTION '0479: trecho do código do PDV não encontrado'; END IF;
  EXECUTE n;

  -- 3) PDV: antes do PIN a sessão da loja não recebe vendas do dia nem totais do caixa
  d := pg_get_functiondef('public.pdv_estado(text)'::regprocedure);
  n := replace(d, 'RETURN r;', $a$IF jsonb_typeof(r->'operadora') IS DISTINCT FROM 'object' THEN
    r := r || jsonb_build_object('hoje', '[]'::jsonb, 'maquininhas', '[]'::jsonb,
      'caixa', CASE WHEN cx.id IS NULL THEN null ELSE jsonb_build_object('aberto_por', r->'caixa'->'aberto_por') END);
  END IF;
  RETURN r;$a$);
  IF n = d THEN RAISE EXCEPTION '0479: trecho do estado do PDV não encontrado'; END IF;
  EXECUTE n;

  -- 4) candidatura: só troca respostas já gravadas quando WhatsApp ou e-mail também conferem; senão só preenche o que está vazio
  d := pg_get_functiondef('public.submit_candidatura(jsonb,jsonb)'::regprocedure);
  n := regexp_replace(d,
    '\m(financial_goal|availability|experience|audience|motivation|dream|dream_value_cents)(\s*)= coalesce\(([^\n]*), \1\),',
    '\1\2= CASE WHEN (whatsapp_norm = v_wa OR (v_email IS NOT NULL AND email_norm = v_email)) THEN coalesce(\3, \1) ELSE coalesce(\1, \3) END,', 'g');
  IF (length(n) - length(replace(n, 'THEN coalesce(', ''))) / length('THEN coalesce(') <> 7 THEN RAISE EXCEPTION '0479: campos da candidatura não encontrados'; END IF;
  EXECUTE n;
END $mig$;

-- 5) declaração de maioridade: a primeira registrada fica; reenvio não sobrescreve
CREATE OR REPLACE FUNCTION public.candidatura_maioridade_registrar(_lead uuid, _texto text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _nasc date;
  _hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF coalesce(btrim(_texto), '') = '' THEN RAISE EXCEPTION 'Declaração sem texto.'; END IF;
  SELECT data_nascimento INTO _nasc FROM leads WHERE id = _lead;
  IF NOT FOUND THEN RAISE EXCEPTION 'Candidatura não encontrada.'; END IF;
  IF _nasc IS NULL OR _nasc > (_hoje - interval '18 years')::date THEN
    RAISE EXCEPTION 'menor_idade';
  END IF;
  UPDATE leads SET maior_18_declarado_em = now(), maior_18_declaracao = left(btrim(_texto), 200)
   WHERE id = _lead AND maior_18_declarado_em IS NULL;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM public.crm_log(_lead, 'dados', 'Candidata declarou ser maior de 18 anos', left(btrim(_texto), 200),
    jsonb_build_object('origem', 'site', 'data_nascimento', _nasc), NULL);
END $function$;

-- 6) convite: registrar o resultado do envio exige poder conceder cada perfil do convite (mesma regra do reenvio)
CREATE OR REPLACE FUNCTION public.access_invite_envio(_id uuid, _ok boolean, _erro text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE i public.access_invites; r public.app_role; uid uuid := auth.uid();
BEGIN
  SELECT * INTO i FROM public.access_invites WHERE id=_id FOR UPDATE;
  IF i.id IS NULL OR uid IS NULL THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  FOREACH r IN ARRAY i.roles LOOP
    IF NOT (public.access_pode_conceder(uid, r) OR (r='consultora' AND public.access_rep_da_carteira(uid, i.party_id))) THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  END LOOP;
  UPDATE public.access_invites SET envios=envios+1, ultimo_envio_at=now(),
    status = CASE WHEN status IN ('pendente','falha_envio') THEN CASE WHEN _ok THEN 'pendente' ELSE 'falha_envio' END ELSE status END,
    ultimo_erro = CASE WHEN _ok THEN NULL ELSE left(_erro,300) END, updated_at=now()
   WHERE id=_id;
  INSERT INTO public.access_invite_events(invite_id,evento,actor_id,payload)
  VALUES (_id, CASE WHEN _ok THEN 'email_enviado' ELSE 'falha_envio' END, auth.uid(), jsonb_build_object('erro',left(_erro,300)));
END $function$;