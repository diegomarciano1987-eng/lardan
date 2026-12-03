-- 0467 — Sincronização automática das notas recebidas (Diego, 03/12/2026): 8h e 14h de Brasília, além do botão.
-- Abre a sessão sem usuário (por = NULL no log = "automática"). Mesma trava de concorrência do clique. Só o servidor.
CREATE OR REPLACE FUNCTION public.nfe_sync_abrir_servico()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e public.nfe_sync_estado%rowtype; _log uuid := gen_random_uuid(); _nonce uuid := gen_random_uuid();
BEGIN
  SELECT * INTO e FROM public.nfe_sync_estado WHERE id FOR UPDATE;
  IF e.executando_desde IS NOT NULL AND e.executando_desde > now() - interval '10 minutes' THEN
    RAISE EXCEPTION 'Já existe uma sincronização em andamento (desde %). Aguarde terminar.',
      to_char(e.executando_desde AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') USING errcode = '55P03';
  END IF;
  IF e.log_id IS NOT NULL THEN
    UPDATE public.nfe_sync_log SET status = 'interrompida', encerrado_em = now(), mensagem = coalesce(mensagem, 'Interrompida sem encerramento.')
     WHERE id = e.log_id AND status = 'rodando';
  END IF;
  INSERT INTO public.nfe_sync_log (id, por, versao_inicio) VALUES (_log, NULL, e.ult_versao);
  UPDATE public.nfe_sync_estado SET executando_desde = now(), nonce = _nonce, log_id = _log WHERE id;
  RETURN jsonb_build_object('log_id', _log, 'nonce', _nonce, 'ult_versao', e.ult_versao, 'cnpj', public.nfe_cnpj_lardan(), 'data_corte', e.data_corte);
END $$;
REVOKE ALL ON FUNCTION public.nfe_sync_abrir_servico() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nfe_sync_abrir_servico() TO service_role;