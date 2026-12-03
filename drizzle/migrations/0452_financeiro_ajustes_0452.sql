-- 0452 — Ajustes do financeiro (Daniel, 03/12/2026). Nada é apagado.
-- 1) Atividade do fluxo de caixa por conta (empréstimos = financiamento; acertos de saldo = ajustes).
ALTER TABLE public.chart_of_accounts ADD COLUMN IF NOT EXISTS dfc_atividade text;
ALTER TABLE public.chart_of_accounts DROP CONSTRAINT IF EXISTS chart_of_accounts_dfc_atividade_ck;
ALTER TABLE public.chart_of_accounts ADD CONSTRAINT chart_of_accounts_dfc_atividade_ck
  CHECK (dfc_atividade IS NULL OR dfc_atividade IN ('operacional','investimento','financiamento','ajustes'));
COMMENT ON COLUMN public.chart_of_accounts.dfc_atividade IS 'Atividade no fluxo de caixa (DFC). Vazio = deduzida da natureza da conta.';

DO $mig$
DECLARE d text; n text;
BEGIN
  -- 2) fin_dfc respeita a atividade marcada na conta
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'fin_dfc';
  n := replace(d, $a$(select ca.natureza::text || '|' || ca.codigo || ' ' || ca.nome$a$,
                  $a$(select coalesce(ca.dfc_atividade, ca.natureza::text) || '|' || ca.codigo || ' ' || ca.nome$a$);
  IF n = d THEN RAISE EXCEPTION '0452: trecho da conta em fin_dfc não encontrado'; END IF;
  d := n;
  n := replace(d, $a$when split_part(plano,'|',1) in ('receita','deducao','custo','despesa') then 'operacional'$a$,
                  $a$when split_part(plano,'|',1) in ('operacional','investimento','financiamento','ajustes') then split_part(plano,'|',1) /* 0452 */
      when split_part(plano,'|',1) in ('receita','deducao','custo','despesa') then 'operacional'$a$);
  IF n = d THEN RAISE EXCEPTION '0452: trecho da atividade em fin_dfc não encontrado'; END IF;
  EXECUTE n;

  -- 3) Controle geral da Cobrança sem maletas perdidas (elas ficam na aba própria e na ficha)
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'cob_carteira2';
  n := replace(d, $a$with p as (select * from public.cob_parcelas_abertas() x where x.saldo_cents>0),$a$,
                  $a$with p as (select x.* from public.cob_parcelas_abertas() x join financial_titles ft on ft.id = x.title_id
              where x.saldo_cents>0 and coalesce(ft.sistema_origem,'') <> 'maleta_perdida' /* 0452 */),$a$);
  IF n = d THEN RAISE EXCEPTION '0452: trecho de cob_carteira2 não encontrado'; END IF;
  EXECUTE n;

  -- 4) Relatório 13a: só quem tem excesso; mostra o que é fatura do Asaas ainda sem título no Cloud
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'rel_cobranca';
  n := replace(d, $a$WHERE a.n>1 OR a.v>coalesce(d.saldo,0)+100 LIMIT 300$a$, $a$WHERE a.v>coalesce(d.saldo,0)+100 /* 0452 */ LIMIT 300$a$);
  IF n = d THEN RAISE EXCEPTION '0452: filtro do 13a não encontrado'; END IF;
  d := n;
  n := replace(d, $a$'excesso_cents',greatest(a.v-coalesce(d.saldo,0),0),'vencimentos',a.vencs)$a$,
                  $a$'excesso_cents',greatest(a.v-coalesce(d.saldo,0),0),'sem_titulo_cents',a.st,'vencimentos',a.vencs)$a$);
  IF n = d THEN RAISE EXCEPTION '0452: colunas do 13a não encontradas'; END IF;
  d := n;
  n := replace(d, $a$count(*) n,sum(ch.value_cents) v,string_agg($a$,
                  $a$count(*) n,sum(ch.value_cents) v,coalesce(sum(ch.value_cents) FILTER(WHERE ch.title_id IS NULL AND ch.installment_id IS NULL),0) st,string_agg($a$);
  IF n = d THEN RAISE EXCEPTION '0452: soma do 13a não encontrada'; END IF;
  EXECUTE n;
END $mig$;