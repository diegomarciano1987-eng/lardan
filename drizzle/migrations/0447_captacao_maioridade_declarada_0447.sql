-- 0447: declaração de maior de 18 anos no Seja Lardan
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS maior_18_declarado_em timestamptz,
  ADD COLUMN IF NOT EXISTS maior_18_declaracao text;

CREATE OR REPLACE FUNCTION public.candidatura_maioridade_registrar(_lead uuid, _texto text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
  UPDATE leads SET maior_18_declarado_em = now(), maior_18_declaracao = left(btrim(_texto), 200) WHERE id = _lead;
  PERFORM public.crm_log(_lead, 'dados', 'Candidata declarou ser maior de 18 anos', left(btrim(_texto), 200),
    jsonb_build_object('origem', 'site', 'data_nascimento', _nasc), NULL);
END $$;

REVOKE ALL ON FUNCTION public.candidatura_maioridade_registrar(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.candidatura_maioridade_registrar(uuid, text) TO service_role;