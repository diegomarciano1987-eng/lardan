-- 0462b — Ciência recusada pela SEFAZ por prazo (596: mais de 10 dias). A Focus responde HTTP 200 mesmo assim, e a
-- primeira versão gravava como 'enviada'. Agora o servidor grava 'fora_do_prazo': não é reenviada e a tela orienta a
-- pedir o XML ao fornecedor (Enviar XML). Nada é apagado.

CREATE OR REPLACE FUNCTION public.nfe_aguardando_xml(_limite integer DEFAULT 80)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('chave', x.chave, 'manifestada', x.manifestada)), '[]'::jsonb) FROM (
    SELECT n.chave, EXISTS (SELECT 1 FROM public.nfe_manifestacoes m WHERE m.chave = n.chave AND m.status IN ('enviada', 'fora_do_prazo')) manifestada
      FROM public.nfe_recebidas n
     WHERE n.status = 'aguardando_xml' AND n.situacao NOT IN ('cancelada', 'denegada')
     ORDER BY n.data_emissao DESC NULLS LAST, n.created_at DESC
     LIMIT least(greatest(coalesce(_limite, 80), 1), 200)) x
$$;

CREATE OR REPLACE FUNCTION public.nfe_recebida_detalhe(_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n public.nfe_recebidas%rowtype; itens jsonb;
BEGIN
  PERFORM public.compras_exigir('ver');
  SELECT * INTO n FROM public.nfe_recebidas WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nota não encontrada.' USING errcode = 'P0002'; END IF;
  SELECT coalesce(jsonb_agg(it || jsonb_build_object('sugestao', public.nfe_item_sugestao(n.emitente_cnpj, it->>'codigo', it->>'ean')) ORDER BY (it->>'numero')::int), '[]'::jsonb)
    INTO itens FROM jsonb_array_elements(n.itens) it;
  RETURN jsonb_build_object(
    'id', n.id, 'chave', n.chave, 'numero', n.numero, 'serie', n.serie, 'data_emissao', n.data_emissao, 'emitente_nome', n.emitente_nome,
    'emitente_cnpj', n.emitente_cnpj, 'emitente', n.emitente, 'valor_cents', n.valor_cents, 'situacao', n.situacao, 'manifestacao', n.manifestacao,
    'completa', n.completa, 'status', n.status, 'origem', n.origem, 'totais', n.totais, 'duplicatas', n.duplicatas, 'itens', itens,
    'tem_xml', n.xml IS NOT NULL, 'ignorada_motivo', n.ignorada_motivo,
    'ciencia', (SELECT jsonb_build_object('status', m.status, 'em', m.created_at) FROM public.nfe_manifestacoes m
                 WHERE m.chave = n.chave ORDER BY (m.status = 'enviada') DESC, m.created_at DESC LIMIT 1),
    'fornecedor', (SELECT jsonb_build_object('id', s.id, 'nome', s.name) FROM public.suppliers s WHERE s.id = n.supplier_id),
    'pedido', (SELECT jsonb_build_object('id', p.id, 'codigo', public.pedido_compra_codigo(p.numero), 'status', p.status)
                 FROM public.pedidos_compra p WHERE p.id = n.pedido_id));
END $$;

REVOKE ALL ON FUNCTION public.nfe_aguardando_xml(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nfe_aguardando_xml(integer) TO service_role;
REVOKE ALL ON FUNCTION public.nfe_recebida_detalhe(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nfe_recebida_detalhe(uuid) TO authenticated, service_role;