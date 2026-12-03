-- 0454 — Carteira vencida = controle geral da Cobrança (sem maletas perdidas); perdidas informadas à parte.
DO $mig$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'painel_carteira_vencida';
  n := replace(d, $a$FROM public.cob_parcelas_abertas() x WHERE x.saldo_cents > 0$a$,
                  $a$FROM public.cob_parcelas_abertas() x JOIN financial_titles ft ON ft.id = x.title_id
     WHERE x.saldo_cents > 0 AND coalesce(ft.sistema_origem,'') <> 'maleta_perdida' /* 0454 */$a$);
  IF n = d THEN RAISE EXCEPTION '0454: base da carteira não encontrada'; END IF;
  d := n;
  n := replace(d, $a$RETURN r || jsonb_build_object('inadimplencia_pct',$a$,
                  $a$RETURN r || jsonb_build_object('maletas_perdidas_cents', (SELECT coalesce(sum(x.saldo_cents), 0) FROM public.cob_parcelas_abertas() x
        JOIN financial_titles ft ON ft.id = x.title_id WHERE x.saldo_cents > 0 AND ft.sistema_origem = 'maleta_perdida')) || jsonb_build_object('inadimplencia_pct',$a$);
  IF n = d THEN RAISE EXCEPTION '0454: retorno da carteira não encontrado'; END IF;
  EXECUTE n;
END $mig$;