DO $mig$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.vitrine_comprar(text,jsonb,jsonb,text,text)'::regprocedure);
  n := replace(d,
$old$  ELSE
    UPDATE consultant_clients SET ultima_interacao = now() WHERE id = cli;
  END IF;$old$,
$new$  END IF;
  -- 0487: checkout público não altera nenhum campo de uma cliente já existente.$new$);
  IF n = d THEN RAISE EXCEPTION '0487: atualização da cliente da vitrine não encontrada'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.access_invite_create(uuid,text,public.app_role[],text)'::regprocedure);
  n := replace(d,
$old$  PERFORM pg_advisory_xact_lock(hashtext('convite:' || _party));$old$,
$new$  -- 0487: destinatário precisa ser um contato já cadastrado para esta pessoa.
  IF NOT EXISTS (SELECT 1 FROM public.contact_points cp
                 WHERE cp.party_id=_party AND cp.kind='email'
                   AND lower(btrim(cp.value))=em) THEN
    RAISE EXCEPTION 'Use um e-mail já salvo no cadastro desta pessoa. Atualize o cadastro antes de enviar o convite.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('convite:' || _party));$new$);
  IF n = d THEN RAISE EXCEPTION '0487: proteção de destinatário do convite não encontrada'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.access_invite_resend(uuid,text)'::regprocedure);
  n := replace(d,
$old$  IF i.status NOT IN ('pendente','falha_envio') THEN$old$,
$new$  IF uid IS NULL THEN RAISE EXCEPTION 'Sem permissão para reenviar este convite.'; END IF;
  -- Revalida o contato atual também para convites antigos.
  IF NOT EXISTS (SELECT 1 FROM public.contact_points cp
                 WHERE cp.party_id=i.party_id AND cp.kind='email'
                   AND lower(btrim(cp.value))=lower(btrim(i.email))) THEN
    RAISE EXCEPTION 'Use um e-mail já salvo no cadastro desta pessoa. Atualize o cadastro antes de reenviar o convite.';
  END IF;
  IF i.status NOT IN ('pendente','falha_envio') THEN$new$);
  IF n = d THEN RAISE EXCEPTION '0487: proteção de reenvio não encontrada'; END IF;
  EXECUTE n;
END $mig$;