-- 0517: nomes da equipe da loja (colaboradoras e gestão apareciam como "Usuária" na aba Equipe). Só leitura, só gestão do PDV.
CREATE OR REPLACE FUNCTION public.pdv_equipe_nomes(_unidade uuid)
 RETURNS TABLE(user_id uuid, nome text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.pdv_gestao(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão' USING errcode = '42501'; END IF;
  RETURN QUERY
    SELECT m.user_id, coalesce(nullif(pa.display_name, ''), public.pdv_nome_usuario(m.user_id))::text
      FROM pdv_membros m
      LEFT JOIN profiles p ON p.id = m.user_id
      LEFT JOIN parties pa ON pa.id = p.party_id
     WHERE m.unidade_id = _unidade;
END $function$;
REVOKE ALL ON FUNCTION public.pdv_equipe_nomes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pdv_equipe_nomes(uuid) TO authenticated, service_role;