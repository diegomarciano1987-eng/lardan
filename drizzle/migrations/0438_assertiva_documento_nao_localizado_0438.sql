CREATE OR REPLACE FUNCTION public.assertiva_cpf_nao_encontrado(_http integer, _resposta jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT coalesce(_http = 202 OR (_http = 404 AND lower(coalesce(public.assertiva_mensagem_erro(_resposta), '')) ~ '^documento n(ã|a)o localizado[.! ]*$'), false)
$$;
REVOKE ALL ON FUNCTION public.assertiva_cpf_nao_encontrado(integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assertiva_cpf_nao_encontrado(integer,jsonb) TO service_role;

DO $do$ DECLARE def text; antes text; BEGIN
  def := pg_get_functiondef('public.candidatura_credito_registrar(uuid,integer,jsonb,text,uuid)'::regprocedure); antes := def;
  IF position('assertiva_cpf_nao_encontrado' IN def) = 0 THEN
    def := replace(def,
      $a$WHEN _http = 202 THEN 'cpf_nao_encontrado'$a$,
      $b$WHEN public.assertiva_cpf_nao_encontrado(_http, _resposta) THEN 'cpf_nao_encontrado'$b$);
    IF def = antes THEN RAISE EXCEPTION '0438: ponto não encontrado em candidatura_credito_registrar'; END IF;
    EXECUTE def;
  END IF;
END $do$;