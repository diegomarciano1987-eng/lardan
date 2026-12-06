-- 06/12/2026 — Pedido do Daniel: títulos dos 3 empréstimos do Santander renomeados por contrato.
-- Passa pela rotina oficial fin_title_descricao_atualizar (0470): só o texto muda e cada troca
-- fica no histórico do título e na auditoria com o texto anterior. Reexecutar não altera nada.
DO $$
declare r record; v jsonb; n int := 0;
begin
  for r in
    select * from (values
      ('2026-013257','PRONAMPE SANTANDER A - CNR 29350 - CRÉDITO'),
      ('2026-005809','PRONAMPE SANTANDER A - CNR 29350 - parcelas 01 a 42'),
      ('2026-025245','PRONAMPE SANTANDER A - CNR 29350 - parcela 07/42'),
      ('2026-025259','PRONAMPE SANTANDER A - CNR 29350 - parcela 08/42'),
      ('2026-026168','PRONAMPE SANTANDER A - CNR 29350 - parcela 10/42'),
      ('2026-016946','PRONAMPE SANTANDER B - CNR 30880 - CRÉDITO'),
      ('2026-009843','PRONAMPE SANTANDER B - CNR 30880 - parcela 01/42'),
      ('2026-010914','PRONAMPE SANTANDER B - CNR 30880 - parcela 02/42'),
      ('2026-025123','PRONAMPE SANTANDER B - CNR 30880 - parcela 03/42'),
      ('2026-026279','PRONAMPE SANTANDER B - CNR 30880 - parcela 04/42'),
      ('2026-021789','PRONAMPE SANTANDER C - CNR 32100 - CRÉDITO')
    ) as m(numero, nova)
  loop
    select public.fin_title_descricao_atualizar(t.id, r.nova,
             'Renomeação em lote pedida pelo Daniel em 06/12/2026 para acompanhar por contrato')
      into v from public.financial_titles t where t.numero = r.numero;
    if v is null then raise exception 'Título % não encontrado', r.numero; end if;
    if (v->>'alterado')::boolean then n := n + 1; end if;
  end loop;
  raise notice 'títulos renomeados: %', n;
end $$;
