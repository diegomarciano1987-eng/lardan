-- 0482 — o advogado assinante do acordo judicial só pode ser um usuário ativo com o papel Jurídico.
CREATE OR REPLACE FUNCTION public.cob_judicial_advogado_por_email(_email text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  select jsonb_build_object('email', lower(btrim(p.email)), 'nome', nullif(btrim(coalesce(p.full_name, p.display_name, '')), ''))
  from public.profiles p
  where lower(btrim(p.email)) = lower(btrim(_email))
    and coalesce(p.is_active, true)
    and exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'juridico'::public.app_role)
  order by p.created_at
  limit 1
$$;
REVOKE ALL ON FUNCTION public.cob_judicial_advogado_por_email(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cob_judicial_advogado_por_email(text) TO service_role;