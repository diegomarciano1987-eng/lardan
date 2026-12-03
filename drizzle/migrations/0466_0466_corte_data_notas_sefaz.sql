-- 0466 — Corte de data das notas da SEFAZ (Diego, 03/12/2026): só entram notas emitidas a partir de 30/11/2026.
-- A data fica em nfe_sync_estado.data_corte; o servidor pula o que for mais antigo (não grava, não manda ciência, não baixa XML).
-- XML enviado à mão (Enviar XML) continua livre: é uma decisão de quem envia. Nada é apagado.
ALTER TABLE public.nfe_sync_estado ADD COLUMN IF NOT EXISTS data_corte date;
UPDATE public.nfe_sync_estado SET data_corte = DATE '2026-11-30' WHERE id AND data_corte IS NULL;
COMMENT ON COLUMN public.nfe_sync_estado.data_corte IS 'Notas emitidas antes desta data não entram pela sincronização com a SEFAZ (0466).';

CREATE OR REPLACE FUNCTION public.nfe_sync_abrir()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e public.nfe_sync_estado%rowtype; _log uuid := gen_random_uuid(); _nonce uuid := gen_random_uuid();
BEGIN
  PERFORM public.compras_exigir('operar');
  SELECT * INTO e FROM public.nfe_sync_estado WHERE id FOR UPDATE;
  IF e.executando_desde IS NOT NULL AND e.executando_desde > now() - interval '10 minutes' THEN
    RAISE EXCEPTION 'Já existe uma sincronização em andamento (desde %). Aguarde terminar.',
      to_char(e.executando_desde AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') USING errcode = '55P03';
  END IF;
  IF e.log_id IS NOT NULL THEN
    UPDATE public.nfe_sync_log SET status = 'interrompida', encerrado_em = now(), mensagem = coalesce(mensagem, 'Interrompida sem encerramento.')
     WHERE id = e.log_id AND status = 'rodando';
  END IF;
  INSERT INTO public.nfe_sync_log (id, por, versao_inicio) VALUES (_log, auth.uid(), e.ult_versao);
  UPDATE public.nfe_sync_estado SET executando_desde = now(), nonce = _nonce, log_id = _log WHERE id;
  RETURN jsonb_build_object('log_id', _log, 'nonce', _nonce, 'ult_versao', e.ult_versao, 'cnpj', public.nfe_cnpj_lardan(), 'data_corte', e.data_corte);
END $$;

CREATE OR REPLACE FUNCTION public.nfe_recebidas_lista(_de date DEFAULT NULL, _ate date DEFAULT NULL, _status text DEFAULT NULL, _busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(coalesce(_busca, '')), ''); bd text; res jsonb; tot jsonb; est jsonb;
BEGIN
  PERFORM public.compras_exigir('ver');
  bd := nullif(regexp_replace(coalesce(b, ''), '\D', '', 'g'), '');
  WITH f AS (
    SELECT n.*, p.numero pnum, p.status pstatus, s.name fornecedor
      FROM public.nfe_recebidas n
      LEFT JOIN public.pedidos_compra p ON p.id = n.pedido_id
      LEFT JOIN public.suppliers s ON s.id = n.supplier_id
     WHERE (_de IS NULL OR coalesce(n.data_emissao, n.created_at::date) >= _de)
       AND (_ate IS NULL OR coalesce(n.data_emissao, n.created_at::date) <= _ate)
       AND (b IS NULL OR coalesce(n.emitente_nome, '') ILIKE '%' || b || '%' OR coalesce(s.name, '') ILIKE '%' || b || '%'
            OR (bd IS NOT NULL AND (n.chave LIKE '%' || bd || '%' OR coalesce(n.numero, '') = ltrim(bd, '0') OR coalesce(n.emitente_cnpj, '') LIKE bd || '%'))
            OR upper(b) = public.pedido_compra_codigo(p.numero)))
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'chave', chave, 'numero', numero, 'serie', serie, 'data_emissao', data_emissao, 'emitente_nome', coalesce(fornecedor, emitente_nome),
        'emitente_razao', emitente_nome, 'emitente_cnpj', emitente_cnpj, 'valor_cents', valor_cents, 'situacao', situacao, 'manifestacao', manifestacao,
        'completa', completa, 'status', status, 'itens', jsonb_array_length(itens), 'origem', origem, 'supplier_id', supplier_id,
        'pedido_id', pedido_id, 'pedido', CASE WHEN pnum IS NOT NULL THEN public.pedido_compra_codigo(pnum) END, 'pedido_status', pstatus,
        'ignorada_motivo', ignorada_motivo, 'recebida_em', created_at)
        ORDER BY data_emissao DESC NULLS LAST, created_at DESC), '[]'::jsonb)
       FROM (SELECT * FROM f WHERE _status IS NULL OR _status = '' OR status = _status OR (_status = 'cancelada' AND situacao = 'cancelada')
              ORDER BY data_emissao DESC NULLS LAST, created_at DESC LIMIT 1000) x),
    (SELECT jsonb_build_object('notas', count(*), 'valor_cents', coalesce(sum(valor_cents) FILTER (WHERE situacao <> 'cancelada'), 0),
        'aguardando_xml', count(*) FILTER (WHERE status = 'aguardando_xml'), 'nova', count(*) FILTER (WHERE status = 'nova'),
        'em_pedido', count(*) FILTER (WHERE status = 'em_pedido'), 'concluida', count(*) FILTER (WHERE status = 'concluida'),
        'ignorada', count(*) FILTER (WHERE status = 'ignorada'), 'canceladas', count(*) FILTER (WHERE situacao = 'cancelada')) FROM f)
  INTO res, tot;
  SELECT jsonb_build_object('ultimo_sync_em', ultimo_sync_em, 'ultimo_status', ultimo_status, 'ultima_mensagem', ultima_mensagem,
           'executando', executando_desde IS NOT NULL AND executando_desde > now() - interval '10 minutes', 'ult_versao', ult_versao, 'data_corte', data_corte,
           'pode_sincronizar', public.has_capability(auth.uid(), 'stock.operate'))
    INTO est FROM public.nfe_sync_estado WHERE id;
  RETURN jsonb_build_object('linhas', res, 'totais', tot, 'sincronizacao', est);
END $$;