-- Labels and cancellation use the authenticated actor's existing kit scope.
CREATE OR REPLACE FUNCTION public.correios_envio_acesso(_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.can_manage_kits(auth.uid())
    AND EXISTS (SELECT 1 FROM public.correios_envios e
      WHERE e.id = _id AND public.kit_cycle_in_scope(e.cycle_id));
$$;
REVOKE ALL ON FUNCTION public.correios_envio_acesso(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correios_envio_acesso(uuid) TO authenticated;

-- Preserve same-store retries, but never return another store's sale.
DO $migration$
DECLARE original text; patched text;
BEGIN
  SELECT pg_get_functiondef('public.pdv_venda_concluir(text,jsonb)'::regprocedure) INTO original;
  patched := replace(original,
    'IF ex.id IS NOT NULL THEN RETURN jsonb_build_object',
    'IF ex.id IS NOT NULL AND ex.unidade_id <> u.id THEN RAISE EXCEPTION ''Identificador de venda indisponível. Inicie uma nova venda.'' USING ERRCODE = ''42501''; END IF;
  IF ex.id IS NOT NULL THEN RETURN jsonb_build_object');
  IF patched = original THEN RAISE EXCEPTION 'Expected PDV retry guard not found'; END IF;
  EXECUTE patched;
END $migration$;