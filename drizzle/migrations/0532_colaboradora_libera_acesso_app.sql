-- 0532 (Diego, 11/12/2026): a colaboradora que monta maletas libera o aplicativo da consultora da carteira dela
-- (convite com link ou mesmo login), sem ganhar permissão de acessos. Master, equipe com convite e representante seguem iguais.

CREATE OR REPLACE FUNCTION public.access_colab_da_carteira(_uid uuid, _party uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _uid IS NOT NULL AND _uid = auth.uid()
     AND public.meu_acesso_colab()
     AND public.can_manage_kits(_uid)
     AND EXISTS (SELECT 1 FROM public.party_roles pr WHERE pr.party_id = _party AND pr.role = 'consultora')
     AND public.colab_party_ok(_party)
$function$;
REVOKE ALL ON FUNCTION public.access_colab_da_carteira(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.access_colab_da_carteira(uuid, uuid) TO service_role;

DO $do$
DECLARE f text; def text; novo text;
BEGIN
  FOREACH f IN ARRAY ARRAY['access_invite_create','access_invite_resend','access_invite_revoke','access_invite_envio','consultora_acesso_situacao'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = f;
    IF def IS NULL THEN RAISE EXCEPTION '0532: função % não encontrada', f; END IF;
    IF def LIKE '%access_colab_da_carteira%' THEN CONTINUE; END IF;
    novo := regexp_replace(def, 'public\.access_rep_da_carteira\((uid, ?[a-z_.]+)\)',
                           '(public.access_rep_da_carteira(\1) OR public.access_colab_da_carteira(\1))', 'g');
    IF novo = def THEN RAISE EXCEPTION '0532: trecho da carteira não encontrado em %', f; END IF;
    IF f = 'consultora_acesso_situacao' THEN
      def := novo;
      novo := replace(def, $a$'pode_liberar', public.access_pode_conceder(uid, 'consultora'),$a$,
                           $a$'pode_liberar', (public.access_pode_conceder(uid, 'consultora') OR public.access_colab_da_carteira(uid, _party)),$a$);
      IF novo = def THEN RAISE EXCEPTION '0532: pode_liberar não encontrado'; END IF;
    END IF;
    IF f = 'access_invite_resend' THEN
      def := novo;
      -- devolve quantos envios já houve: quem não lê a tabela de convites não repete a chave do e-mail
      novo := replace(def, $a$RETURN jsonb_build_object('id',_id,'email',i.email);$a$,
                           $a$RETURN jsonb_build_object('id',_id,'email',i.email,'envios',i.envios);$a$);
      IF novo = def THEN RAISE EXCEPTION '0532: retorno do reenvio não encontrado'; END IF;
    END IF;
    EXECUTE novo;
  END LOOP;

  SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'consultora_acesso_mesmo_login';
  IF def NOT LIKE '%access_colab_da_carteira%' THEN
    novo := replace(def, $a$NOT public.access_pode_conceder(uid, 'consultora') THEN$a$,
                         $a$NOT (public.access_pode_conceder(uid, 'consultora') OR public.access_colab_da_carteira(uid, _party)) THEN$a$);
    IF novo = def THEN RAISE EXCEPTION '0532: permissão do mesmo login não encontrada'; END IF;
    EXECUTE novo;
  END IF;
END $do$;
