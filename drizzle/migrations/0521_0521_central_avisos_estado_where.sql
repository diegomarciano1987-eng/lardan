-- 0521 — o banco oficial recusa UPDATE sem WHERE: as duas rotinas da central passam a dizer a linha do estado.
-- Passa por todas as regras e deixa o quadro de avisos igual à situação de agora.
CREATE OR REPLACE FUNCTION public.central_avisos_gerar(_so_se_velho boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  seg date; dom date;
  vivas text[] := '{}';
  cp jsonb; n bigint; txt text; r record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('central_avisos_gerar'));
  IF _so_se_velho AND EXISTS (SELECT 1 FROM central_avisos_estado WHERE gerado_em > now() - interval '10 minutes') THEN
    RETURN jsonb_build_object('pulou', true);
  END IF;

  -- Financeiro: contas a pagar de hoje e vencidas
  cp := public.contas_pagar_resumo(hoje);
  IF (cp->>'hoje_qtd')::bigint > 0 THEN
    vivas := vivas || public.central_aviso_por('financeiro:pagar-hoje:' || hoje, 'financeiro', 'atencao',
      (cp->>'hoje_qtd') || CASE WHEN (cp->>'hoje_qtd')::bigint = 1 THEN ' conta a pagar vence hoje' ELSE ' contas a pagar vencem hoje' END,
      'Total em aberto: ' || public.central_brl((cp->>'hoje_cents')::bigint) || '.',
      '/admin/financeiro/pagar-receber?natureza=pagar&situacao=aberto&de=' || hoje || '&ate=' || hoje,
      'finance.view', (cp->>'hoje_qtd')::bigint, jsonb_build_object('total_cents', cp->'hoje_cents'));
  END IF;
  IF (cp->>'vencidas_qtd')::bigint > 0 THEN
    vivas := vivas || public.central_aviso_por('financeiro:pagar-vencidas', 'financeiro', 'critico',
      (cp->>'vencidas_qtd') || CASE WHEN (cp->>'vencidas_qtd')::bigint = 1 THEN ' conta a pagar vencida' ELSE ' contas a pagar vencidas' END,
      'Total em aberto: ' || public.central_brl((cp->>'vencidas_cents')::bigint) || '. A mais antiga venceu em ' || to_char((cp->>'vencida_mais_antiga')::date, 'DD/MM/YYYY') || '.',
      '/admin/financeiro/pagar-receber?natureza=pagar&situacao=vencido',
      'finance.view', (cp->>'vencidas_qtd')::bigint, jsonb_build_object('total_cents', cp->'vencidas_cents'));
  END IF;

  -- Anomalia: maletas sem nota fiscal
  SELECT count(*) INTO n FROM fiscal_fila WHERE status = 'erro';
  IF n > 0 THEN
    SELECT string_agg(m || ' (' || q || ')', '; ') INTO txt
      FROM (SELECT coalesce(nullif(left(erro, 70), ''), 'sem motivo informado') m, count(*) q FROM fiscal_fila WHERE status = 'erro' GROUP BY 1 ORDER BY 2 DESC LIMIT 3) x;
    vivas := vivas || public.central_aviso_por('anomalia:fiscal-fila', 'anomalia', 'critico',
      n || CASE WHEN n = 1 THEN ' maleta parada sem nota fiscal' ELSE ' maletas paradas sem nota fiscal' END,
      'Motivos: ' || coalesce(txt, 'sem motivo informado') || '.', '/admin/maletas', 'kit.view', n, '{}'::jsonb);
  END IF;

  -- Anomalia: diferenças entre o Lardan e o Asaas
  SELECT count(*) INTO n FROM asaas_divergencia_alertas WHERE resolvido_em IS NULL;
  IF n > 0 THEN
    vivas := vivas || public.central_aviso_por('anomalia:asaas-diferencas', 'anomalia', 'atencao',
      n || CASE WHEN n = 1 THEN ' cobrança diferente entre o Lardan e o Asaas' ELSE ' cobranças diferentes entre o Lardan e o Asaas' END,
      'Cobranças apagadas ou alteradas direto no Asaas, esperando a decisão de uma pessoa.', '/admin/financeiro/asaas', 'finance.view', n, '{}'::jsonb);
  END IF;

  -- Anomalia: notas de compra sem o XML
  SELECT count(*) INTO n FROM nfe_recebidas WHERE status = 'aguardando_xml';
  IF n > 0 THEN
    vivas := vivas || public.central_aviso_por('anomalia:notas-sem-xml', 'anomalia', 'atencao',
      n || CASE WHEN n = 1 THEN ' nota de compra esperando o XML' ELSE ' notas de compra esperando o XML' END,
      'A SEFAZ entregou só o resumo. Confirme o recebimento ou envie o XML para usar a nota.', '/admin/estoque/notas', 'stock.view', n, '{}'::jsonb);
  END IF;

  -- Captação: candidatas que pediram uma pessoa hoje
  SELECT count(DISTINCT lead_id) INTO n FROM captacao_alertas WHERE (criado_em AT TIME ZONE 'America/Sao_Paulo')::date = hoje;
  IF n > 0 THEN
    vivas := vivas || public.central_aviso_por('captacao:precisa-pessoa:' || hoje, 'captacao', 'atencao',
      n || CASE WHEN n = 1 THEN ' candidata esperando uma pessoa da equipe' ELSE ' candidatas esperando uma pessoa da equipe' END,
      'Paradas há mais de 48 horas ou com dúvida que a rotina automática não resolve.', '/admin/candidaturas', 'candidaturas.view', n, '{}'::jsonb);
  END IF;

  -- Comercial: consultora que mais vendeu na semana passada (segunda a domingo), pelos acertos fechados
  seg := date_trunc('week', hoje)::date - 7; dom := seg + 6;
  SELECT v.party_id, max(v.consultora) AS nome, max(v.codigo) AS codigo, sum(v.vendido_cents) AS total, sum(v.pecas_vendidas) AS pecas, count(*) AS acertos
    INTO r FROM public.vendas_base(seg, dom) v
   WHERE v.party_id IS NOT NULL AND v.vendido_cents > 0
   GROUP BY v.party_id ORDER BY sum(v.vendido_cents) DESC LIMIT 1;
  IF FOUND THEN
    vivas := vivas || public.central_aviso_por('comercial:destaque-consultora:' || to_char(seg, 'IYYY-IW'), 'comercial', 'info',
      'Destaque da semana: ' || CASE WHEN r.codigo IS NOT NULL THEN '[Cód. ' || r.codigo || '] ' ELSE '' END || r.nome,
      'Vendeu ' || public.central_brl(r.total::bigint) || ' em ' || r.pecas || ' peças nos acertos de ' || to_char(seg, 'DD/MM') || ' a ' || to_char(dom, 'DD/MM') || '.',
      '/admin/cadastros/pessoas/' || r.party_id, NULL, NULL, jsonb_build_object('total_cents', r.total, 'pecas', r.pecas));
  END IF;

  -- Comercial: vitrine com muito acesso hoje (20 visitas ou mais e pelo menos 3 vezes a média dela nos 14 dias anteriores)
  FOR r IN
    SELECT h.party_id, h.visitas, pa.display_name AS nome, pa.code AS codigo,
           coalesce((SELECT sum(a.visitas) FROM vitrine_visitas_dia a WHERE a.party_id = h.party_id AND a.dia BETWEEN hoje - 14 AND hoje - 1), 0) / 14.0 AS media
      FROM vitrine_visitas_dia h JOIN parties pa ON pa.id = h.party_id
     WHERE h.dia = hoje AND h.visitas >= 20
     ORDER BY h.visitas DESC LIMIT 5
  LOOP
    IF r.visitas >= 3 * r.media THEN
      vivas := vivas || public.central_aviso_por('comercial:vitrine-acesso:' || r.party_id || ':' || hoje, 'comercial', 'info',
        'Vitrine com muito acesso: ' || CASE WHEN r.codigo IS NOT NULL THEN '[Cód. ' || r.codigo || '] ' ELSE '' END || r.nome,
        r.visitas || ' visitas hoje. A média dela nos últimos 14 dias é ' || round(r.media)::text || ' por dia.',
        '/admin/cadastros/pessoas/' || r.party_id, NULL, r.visitas, jsonb_build_object('visitas', r.visitas));
    END IF;
  END LOOP;

  UPDATE central_avisos SET encerrado_em = now() WHERE encerrado_em IS NULL AND NOT (chave = ANY (vivas));
  UPDATE central_avisos_estado SET gerado_em = now(), ultimo_erro = NULL WHERE id;
  RETURN jsonb_build_object('abertos', coalesce(array_length(vivas, 1), 0), 'chaves', to_jsonb(vivas));
END $$;

-- O sino: avisos que a pessoa pode ver, com o que ainda não leu. Atualiza o quadro se ele tiver mais de 10 minutos.
CREATE OR REPLACE FUNCTION public.central_avisos_meus(_limite int DEFAULT 60) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE u uuid := auth.uid(); res jsonb;
BEGIN
  IF u IS NULL OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = u AND is_active) THEN
    RAISE EXCEPTION 'Entre no sistema para ver os avisos.' USING errcode = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM central_avisos_estado WHERE gerado_em > now() - interval '10 minutes') THEN
    BEGIN
      PERFORM public.central_avisos_gerar(true);
    EXCEPTION WHEN OTHERS THEN
      UPDATE central_avisos_estado SET ultimo_erro = left(SQLERRM, 300) WHERE id;
    END;
  END IF;
  WITH v AS (
    SELECT a.*, (l.aviso_id IS NOT NULL) AS lido
      FROM central_avisos a
      LEFT JOIN central_avisos_lidos l ON l.aviso_id = a.id AND l.user_id = u
     WHERE a.encerrado_em IS NULL AND public.central_aviso_visivel(a.capability)
  )
  SELECT jsonb_build_object(
    'gerado_em', (SELECT gerado_em FROM central_avisos_estado),
    'nao_lidos', (SELECT count(*) FROM v WHERE NOT lido),
    'itens', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'categoria', categoria, 'gravidade', gravidade, 'titulo', titulo, 'texto', texto,
        'link', link, 'criado_em', criado_em, 'lido', lido)
        ORDER BY lido, CASE gravidade WHEN 'critico' THEN 0 WHEN 'atencao' THEN 1 ELSE 2 END, criado_em DESC)
      FROM (SELECT * FROM v ORDER BY lido, criado_em DESC LIMIT greatest(1, least(coalesce(_limite, 60), 200))) x), '[]'::jsonb))
    INTO res;
  RETURN res;
END $$;