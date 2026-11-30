CREATE OR REPLACE FUNCTION public.assertiva_mensagem_erro(_resposta jsonb)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT nullif(left(regexp_replace(btrim(coalesce(
           _resposta->>'message', _resposta->>'mensagem', _resposta->>'error_description', _resposta->>'error',
           _resposta #>> '{erro,mensagem}', _resposta #>> '{erro,message}', _resposta #>> '{cabecalho,mensagem}',
           _resposta #>> '{errors,0,message}', _resposta #>> '{errors,0,mensagem}', _resposta->>'detail', '')),
         '\d{3}\.?\d{3}\.?\d{3}-?\d{2}', '***', 'g'), 200), '')
$$;
GRANT EXECUTE ON FUNCTION public.assertiva_mensagem_erro(jsonb) TO authenticated, service_role;

DO $do$ DECLARE def text; antes text; BEGIN
  def := pg_get_functiondef('public.candidatura_credito_registrar(uuid,integer,jsonb,text,uuid)'::regprocedure); antes := def;
  IF position('assertiva_mensagem_erro' IN def) = 0 THEN
    def := replace(def,
      $a$v_mot := 'A consulta falhou (HTTP ' || coalesce(_http::text, '—') || '). Tente de novo mais tarde.';$a$,
      $b$v_mot := 'A consulta falhou (HTTP ' || coalesce(_http::text, '—') || ')'
        || coalesce(': ' || public.assertiva_mensagem_erro(_resposta), '') || '. O sistema tenta de novo sozinho.';$b$);
    IF def = antes THEN RAISE EXCEPTION '0431: ponto não encontrado em candidatura_credito_registrar'; END IF;
    EXECUTE def;
  END IF;
END $do$;