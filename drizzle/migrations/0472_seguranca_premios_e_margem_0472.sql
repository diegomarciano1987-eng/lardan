-- 0472: premiações só pelo servidor; margem do catálogo respeita a exigência do autenticador.

DROP POLICY IF EXISTS award_grants_write ON public.award_grants;
REVOKE INSERT, UPDATE, DELETE ON public.award_grants FROM authenticated, anon;
GRANT ALL ON public.award_grants TO service_role;

CREATE OR REPLACE FUNCTION public.catalog_markup_set(_percent numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _v numeric := round(coalesce(_percent,0)::numeric, 2);
begin
  if not public.has_capability(auth.uid(),'product.manage') then
    raise exception 'Somente o perfil Master pode alterar a margem padrão.' using errcode = '42501';
  end if;
  if not public.access_mfa_ok() then
    raise exception 'Entre com o autenticador antes de alterar a margem padrão.' using errcode = '42501';
  end if;
  if _v < 0 or _v > 10000 then
    raise exception 'Informe uma margem entre 0%% e 10000%%.' using errcode = '23514';
  end if;
  insert into public.site_settings (key, value, is_public, updated_by, updated_at)
  values ('catalogo.markup', jsonb_build_object('percent', _v), false, auth.uid(), now())
  on conflict (key) do update
    set value = excluded.value, updated_by = auth.uid(), updated_at = now();
  insert into public.audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(),'catalogo.markup.alterar','site_settings','catalogo.markup',
          jsonb_build_object('percent', _v));
  return _v;
end $function$;