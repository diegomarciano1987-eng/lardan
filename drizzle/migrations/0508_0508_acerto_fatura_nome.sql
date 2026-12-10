-- 0508 (Diego, 10/12/2026) — "Pix a prazo" do acerto passa a se chamar "Fatura". Só texto; a regra (até 90 dias) não muda.
DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.acerto_prazo_definir(uuid, date)'::regprocedure);
  n := replace(replace(d, $a$'Pix a prazo: $a$, $a$'Fatura: $a$), $a$'Pix a prazo combinado no acerto'$a$, $a$'Fatura combinada no acerto'$a$);
  IF n = d THEN RAISE EXCEPTION '0508: textos não encontrados em acerto_prazo_definir'; END IF;
  EXECUTE n;
END $patch$;