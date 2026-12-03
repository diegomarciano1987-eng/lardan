-- 03/12/2026 (Daniel/Diego): segundo título de teste HOMOLOG-CLASS-1792193113138 (2026-025589, R$ 500,00) cancelado.
-- A baixa de R$ 200,00 era de teste, em caixa de homologação desativado, sem linha de extrato: estornada pelo motor oficial.
DO $$
DECLARE v_ator uuid; v_motivo text := 'Daniel/Diego 03/12/2026: título de teste do sistema (HOMOLOG), não é conta real; baixa de R$ 200,00 era de teste, em caixa de homologação, sem extrato';
BEGIN
  SELECT ator_user_id INTO v_ator FROM public.consultora_cobranca_config LIMIT 1;
  PERFORM public.pdv_como(v_ator);
  PERFORM public.fin_settlement_reverse('10da837c-dee0-495b-812b-aeb6cdf923a7', 'Baixa de teste HOMOLOG em conta de homologação: ' || v_motivo);
  PERFORM public.fin_title_cancel('6a59043e-c621-4160-8c49-7e5d27996c4e', v_motivo);
END $$;
