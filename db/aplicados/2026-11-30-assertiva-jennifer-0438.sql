-- Correção de dados autorizada por Diego em 30/11/2026, aplicada via ferramenta de dados.
-- Não executa uma nova consulta na Assertiva. As tentativas anteriores permanecem intactas.
INSERT INTO public.audit_logs (action,entity,entity_id,payload)
SELECT 'candidatura.credito_correcao_0438','leads',c.lead_id::text,
  jsonb_build_object('motivo','Diego autorizou corrigir HTTP 404 Documento não localizado; sem nova consulta à Assertiva','consulta_anterior',c.id,'situacao_anterior',c.situacao,'consulta_corrigida',public.candidatura_credito_registrar(c.lead_id,c.http,c.resposta,'automatica',null))
FROM (SELECT * FROM public.candidatura_credito_consultas WHERE lead_id='72cea504-4d68-4658-aed1-7164837bcb42' ORDER BY consultado_em DESC LIMIT 1) c
WHERE c.http=404 AND c.situacao='erro' AND lower(c.resposta->>'message')='documento não localizado.';

INSERT INTO public.audit_logs (action,entity,entity_id,payload)
SELECT 'candidatura.credito_decisao_corrigida_0438','leads',c.lead_id::text,
  jsonb_build_object('motivo','Correção autorizada por Diego: documento não localizado exige conferência humana','decisao',public.captacao_decidir(c.lead_id))
FROM (SELECT * FROM public.candidatura_credito_consultas WHERE lead_id='72cea504-4d68-4658-aed1-7164837bcb42' ORDER BY consultado_em DESC LIMIT 1) c
WHERE c.situacao='cpf_nao_encontrado' AND c.http=404;

UPDATE public.captacao_fila f SET feito_em=now(),erro=null
WHERE f.lead_id='72cea504-4d68-4658-aed1-7164837bcb42' AND f.feito_em IS NULL
AND EXISTS (SELECT 1 FROM public.captacao_decisoes d WHERE d.lead_id=f.lead_id AND d.decisao='revisao' AND d.credito_id=(SELECT id FROM public.candidatura_credito_consultas WHERE lead_id=f.lead_id ORDER BY consultado_em DESC LIMIT 1));