-- Daniel/Diego, 03/12/2026: o Pix de R$ 300,00 de 26/10 (CPF final 798-10) é da Lara Santos Oliveira (cód. 814).
-- Diego escolheu o título 2026-027142 (R$ 479,79, venc. 31/12). O título HOMOLOG 2026-025980 era teste e foi cancelado.
-- Aplicado pela ferramenta de dados com o ator técnico (consultora_cobranca_config.ator_user_id), só pelos motores oficiais.
DO $$
DECLARE v_ator uuid; v_motivo text := 'Daniel/Diego 03/12/2026: Pix de R$ 300,00 de 26/10 (CPF final 798-10) é da Lara Santos Oliveira (cód. 814); título HOMOLOG era teste';
        v_rec jsonb;
BEGIN
  SELECT ator_user_id INTO v_ator FROM public.consultora_cobranca_config LIMIT 1;
  PERFORM public.pdv_como(v_ator);
  PERFORM public.fin_reconcile_undo('0462cd94-e43b-4a75-97ab-b03cdc1a967c', v_motivo);
  v_rec := public.fin_reconcile(jsonb_build_object(
    'line_ids', jsonb_build_array('fb0cb75c-3060-4c0c-958d-0adc7193c7b4'),
    'alocacoes', jsonb_build_array(jsonb_build_object('installment_id', 'bcc0aaba-e58c-4e61-a481-79739823a09a', 'valor_cents', 30000)),
    'idempotency_key', 'fb0cb75c-3060-4c0c-958d-0adc7193c7b4:lara-814:2026-027142',
    'observacao', 'Pix recebido em 26/10/2026 — Lara Santos Oliveira (cód. 814)'));
  PERFORM public.fin_settlement_reverse('fd626bb6-20bd-4fd9-bc1f-9b88fb2113e0', 'Baixa de teste HOMOLOG em conta de homologação: ' || v_motivo);
  PERFORM public.fin_title_cancel('f20361b3-daa6-4f55-9552-4add25f681ca', v_motivo);
END $$;
