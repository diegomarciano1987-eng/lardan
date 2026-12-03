-- 03/12/2026 (Diego): SEFAZ só de 30/11/2026 em diante. As 12 notas anteriores já puxadas saem da lista de trabalho
-- como "ignorada", com motivo e auditoria. Nada apagado; voltam pelo botão "Voltar para a lista".
WITH alvo AS (
  UPDATE public.nfe_recebidas
     SET status = 'ignorada', ignorada_motivo = 'Anterior a 30/11/2026: fora do período definido pelo Diego (03/12/2026).', ignorada_em = now(), updated_at = now()
   WHERE data_emissao < DATE '2026-11-30' AND status IN ('nova', 'aguardando_xml') AND pedido_id IS NULL
  RETURNING id, status
)
INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
SELECT NULL, 'compras.nota.ignorar', 'nfe_recebidas', id::text, jsonb_build_object('motivo', 'Anterior a 30/11/2026: fora do período definido pelo Diego (03/12/2026).', 'origem', 'corte_0466')
  FROM alvo;
