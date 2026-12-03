-- 03/12/2026 — pedido do Daniel (via Diego). Dados apenas; nada apagado.
-- Empréstimos e acertos de saldo saem do resultado (natureza "resultado" = fora da DRE);
-- empréstimos aparecem no fluxo de caixa como financiamento; acertos de saldo como ajustes.
UPDATE public.chart_of_accounts SET natureza = 'resultado', dfc_atividade = 'financiamento', updated_at = now()
 WHERE codigo = '7.1.1' AND natureza = 'receita';
UPDATE public.chart_of_accounts SET natureza = 'resultado', dfc_atividade = 'ajustes', updated_at = now()
 WHERE codigo IN ('ajuste_manuel_de_caixa','entrada_para_arrumar_caixa') AND natureza IN ('receita','despesa');
INSERT INTO public.audit_logs (action, entity, entity_id, payload)
SELECT 'fin.plano.natureza', 'chart_of_accounts', c.id::text,
       jsonb_build_object('codigo', c.codigo, 'antes', CASE c.codigo WHEN 'ajuste_manuel_de_caixa' THEN 'despesa' ELSE 'receita' END,
                          'depois', 'resultado', 'dfc_atividade', c.dfc_atividade, 'motivo', 'Daniel 03/12/2026: fora do resultado da DRE')
  FROM public.chart_of_accounts c WHERE c.codigo IN ('7.1.1','ajuste_manuel_de_caixa','entrada_para_arrumar_caixa');
-- 6.1.3 Participação em Eventos é despesa de verdade: entra em Despesas comerciais.
INSERT INTO public.fin_dre_mapa (versao, chart_id, estrutura_codigo, proposta)
SELECT (SELECT max(versao) FROM public.fin_dre_estrutura WHERE ativo), c.id, 'comerciais', false
  FROM public.chart_of_accounts c WHERE c.codigo = '6.1.3'
ON CONFLICT (versao, chart_id) DO UPDATE SET estrutura_codigo = 'comerciais', proposta = false, updated_at = now();
INSERT INTO public.audit_logs (action, entity, entity_id, payload)
SELECT 'fin.dre.mapa', 'fin_dre_mapa', c.id::text, jsonb_build_object('linha', 'comerciais', 'motivo', 'Daniel 03/12/2026')
  FROM public.chart_of_accounts c WHERE c.codigo = '6.1.3';
-- Silvana (R$ 181,56) e Edina (R$ 110,96): fatura apagada no Asaas e nunca paga; título nascido dela é cancelado.
WITH alvo AS (
  SELECT t.id FROM public.financial_titles t
   WHERE t.numero IN ('2026-026994','2026-027052') AND t.status = 'ativo' AND t.sistema_origem = 'asaas'
     AND EXISTS (SELECT 1 FROM public.asaas_charges ch WHERE 'asaas:' || ch.external_id = t.id_externo AND ch.external_status = 'DELETED')
     AND NOT EXISTS (SELECT 1 FROM public.financial_allocations a JOIN public.financial_installments i ON i.id = a.installment_id WHERE i.title_id = t.id)
), upd AS (
  UPDATE public.financial_titles t SET status = 'cancelado', updated_at = now(),
         cancel_reason = 'Fatura apagada no Asaas e nunca paga (pedido do Daniel em 03/12/2026)'
    FROM alvo WHERE t.id = alvo.id RETURNING t.id
)
INSERT INTO public.financial_title_events (title_id, evento, motivo)
SELECT id, 'cancelado', 'Fatura apagada no Asaas e nunca paga (pedido do Daniel em 03/12/2026)' FROM upd;
