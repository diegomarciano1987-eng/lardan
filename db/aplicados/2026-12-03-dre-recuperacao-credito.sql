-- Daniel, 03/12/2026: recebimento judicial (7.1.7) sai de "Perdas da rede" e ganha a linha própria
-- "Recuperação de crédito", logo abaixo do EBITDA (ordem 95). Lucro líquido não muda.
-- Aplicado pela ferramenta de dados; mantido aqui para a bancada isolada e para o histórico.
INSERT INTO public.fin_dre_estrutura (versao, codigo, rotulo, ordem, tipo, sinal, formula, ativo)
SELECT 1, 'recuperacao_credito', '(+) Recuperação de crédito', 95, 'grupo', 1, NULL, true
WHERE NOT EXISTS (SELECT 1 FROM public.fin_dre_estrutura WHERE versao = 1 AND codigo = 'recuperacao_credito');
UPDATE public.fin_dre_mapa SET estrutura_codigo = 'recuperacao_credito', proposta = false, updated_at = now()
 WHERE versao = 1 AND estrutura_codigo = 'perdas'
   AND chart_id = (SELECT id FROM public.chart_of_accounts WHERE codigo = '7.1.7' LIMIT 1);
