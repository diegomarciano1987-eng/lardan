-- 03/12/2026 (Diego): a SEFAZ passa a trazer as notas desde 01/11/2026 (antes 30/11). As 3 notas de novembro que o corte
-- anterior tinha ignorado voltam para a lista; as 9 anteriores a novembro seguem ignoradas, com o motivo atualizado.
WITH c AS (UPDATE public.nfe_sync_estado SET data_corte = DATE '2026-11-01' WHERE id RETURNING 1),
volta AS (
  UPDATE public.nfe_recebidas
     SET status = CASE WHEN completa THEN 'nova' ELSE 'aguardando_xml' END, ignorada_motivo = NULL, ignorada_por = NULL, ignorada_em = NULL, updated_at = now()
   WHERE status = 'ignorada' AND data_emissao >= DATE '2026-11-01' AND ignorada_motivo LIKE 'Anterior a 30/11/2026%' RETURNING id),
antigas AS (
  UPDATE public.nfe_recebidas SET ignorada_motivo = 'Anterior a 01/11/2026: fora do período definido pelo Diego (03/12/2026).', updated_at = now()
   WHERE status = 'ignorada' AND data_emissao < DATE '2026-11-01' AND ignorada_motivo LIKE 'Anterior a 30/11/2026%' RETURNING id)
INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
SELECT NULL, 'compras.nota.reativar', 'nfe_recebidas', id::text, jsonb_build_object('motivo', 'Corte da SEFAZ passou para 01/11/2026 (Diego, 03/12/2026)', 'origem', 'corte_0466') FROM volta;
