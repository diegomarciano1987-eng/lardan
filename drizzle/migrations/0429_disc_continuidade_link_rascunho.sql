ALTER TABLE public.candidatura_testes ADD COLUMN IF NOT EXISTS disc_rascunhos jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.candidatura_teste_link_continuo()
RETURNS trigger LANGUAGE plpgsql SET search_path TO public AS $$
BEGIN
  IF NEW.cancelado_em IS NULL AND NEW.concluido_em IS NULL THEN
    NEW.expira_em := '9999-12-31T23:59:59Z'::timestamptz;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.candidatura_teste_link_continuo() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS candidatura_teste_link_continuo ON public.candidatura_testes;
CREATE TRIGGER candidatura_teste_link_continuo BEFORE INSERT OR UPDATE OF expira_em ON public.candidatura_testes FOR EACH ROW EXECUTE FUNCTION public.candidatura_teste_link_continuo();
UPDATE public.candidatura_testes SET expira_em = '9999-12-31T23:59:59Z'::timestamptz WHERE cancelado_em IS NULL AND concluido_em IS NULL;

CREATE OR REPLACE FUNCTION public.candidatura_disc_escolha_salvar(_token text, _grupo integer, _mais text, _menos text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE t public.candidatura_testes; d jsonb; escolha jsonb;
BEGIN
  IF coalesce(_token, '') !~ '^[a-f0-9]{64}$' OR _grupo IS NULL OR _grupo < 0 OR _grupo > 19 THEN RAISE EXCEPTION 'escolha_invalida'; END IF;
  IF (_mais IS NOT NULL AND _mais NOT IN ('D','I','S','C')) OR (_menos IS NOT NULL AND _menos NOT IN ('D','I','S','C')) OR (_mais IS NOT NULL AND _mais = _menos) THEN RAISE EXCEPTION 'escolha_invalida'; END IF;
  SELECT * INTO t FROM public.candidatura_testes WHERE token = _token FOR UPDATE;
  IF t.id IS NULL OR t.cancelado_em IS NOT NULL THEN RAISE EXCEPTION 'link_invalido'; END IF;
  IF t.concluido_em IS NOT NULL THEN RAISE EXCEPTION 'teste_concluido'; END IF;
  IF t.aceite_em IS NULL THEN RAISE EXCEPTION 'aceite_necessario'; END IF;
  escolha := jsonb_build_object('mais', _mais, 'menos', _menos);
  d := coalesce(t.disc_respostas, '[]'::jsonb);
  WHILE jsonb_array_length(d) < 20 LOOP d := d || '[null]'::jsonb; END LOOP;
  d := jsonb_set(d, ARRAY[_grupo::text], CASE WHEN _mais IS NOT NULL AND _menos IS NOT NULL THEN escolha ELSE 'null'::jsonb END);
  UPDATE public.candidatura_testes SET disc_rascunhos = jsonb_set(coalesce(disc_rascunhos, '{}'::jsonb), ARRAY[_grupo::text], escolha),
    disc_respostas = d, parte = greatest(parte, 3), atualizado_em = now(), disc_inicio = coalesce(disc_inicio, now()) WHERE id = t.id;
  RETURN jsonb_build_object('ok', true);
END $$;
REVOKE ALL ON FUNCTION public.candidatura_disc_escolha_salvar(text, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.candidatura_disc_escolha_salvar(text, integer, text, text) TO service_role;