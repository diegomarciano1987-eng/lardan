-- 0520 (Diego, 10/12/2026) — Central de avisos (sino do topo) + e-mail diário das contas a pagar.
-- Só leitura dos dados oficiais: nenhum aviso move dinheiro, estoque, nota ou cadastro.

CREATE TABLE IF NOT EXISTS public.central_avisos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE,
  categoria text NOT NULL CHECK (categoria IN ('financeiro','anomalia','comercial','captacao')),
  gravidade text NOT NULL DEFAULT 'info' CHECK (gravidade IN ('info','atencao','critico')),
  titulo text NOT NULL,
  texto text NOT NULL DEFAULT '',
  link text CHECK (link IS NULL OR link ~ '^/admin(/|\?|$)'),
  capability text,
  medida bigint,
  dados jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  encerrado_em timestamptz
);
CREATE INDEX IF NOT EXISTS central_avisos_abertos ON public.central_avisos (criado_em DESC) WHERE encerrado_em IS NULL;

CREATE TABLE IF NOT EXISTS public.central_avisos_lidos (
  aviso_id uuid NOT NULL REFERENCES public.central_avisos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  lido_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aviso_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.central_avisos_estado (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  gerado_em timestamptz,
  ultimo_erro text
);
INSERT INTO public.central_avisos_estado (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.central_emails (
  tipo text PRIMARY KEY,
  destinatario text NOT NULL CHECK (destinatario ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  ligado boolean NOT NULL DEFAULT true,
  ultimo_dia date,
  ultimo_envio_em timestamptz,
  ultimo_erro text
);
INSERT INTO public.central_emails (tipo, destinatario) VALUES ('contas_pagar_hoje', 'lardansemijoias@gmail.com')
ON CONFLICT (tipo) DO NOTHING;

ALTER TABLE public.central_avisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.central_avisos_lidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.central_avisos_estado ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.central_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.central_avisos, public.central_avisos_lidos, public.central_avisos_estado, public.central_emails FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.central_avisos, public.central_avisos_lidos, public.central_avisos_estado, public.central_emails TO service_role;

-- Visitas na vitrine de cada consultora: só a contagem por dia, sem nenhum dado de quem visitou.
CREATE TABLE IF NOT EXISTS public.vitrine_visitas_dia (
  party_id uuid NOT NULL,
  dia date NOT NULL,
  visitas integer NOT NULL DEFAULT 0,
  PRIMARY KEY (party_id, dia)
);
ALTER TABLE public.vitrine_visitas_dia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vitrine_visitas_dia FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vitrine_visitas_dia TO service_role;

CREATE OR REPLACE FUNCTION public.vitrine_visita_registrar(_slug text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p uuid;
BEGIN
  SELECT party_id INTO p FROM consultant_showcases WHERE slug = lower(btrim(_slug)) AND is_public;
  IF p IS NULL THEN RETURN false; END IF;
  INSERT INTO vitrine_visitas_dia (party_id, dia, visitas) VALUES (p, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 1)
  ON CONFLICT (party_id, dia) DO UPDATE SET visitas = vitrine_visitas_dia.visitas + 1;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.vitrine_visita_registrar(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vitrine_visita_registrar(text) TO service_role;

CREATE OR REPLACE FUNCTION public.central_brl(_cents bigint) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT 'R$ ' || translate(to_char(coalesce(_cents, 0) / 100.0, 'FM999,999,999,990.00'), ',.', '.,');
$$;

-- Quem enxerga o aviso: sem permissão marcada = equipe interna; '@gestao' = Master/Diretoria; senão, a permissão.
CREATE OR REPLACE FUNCTION public.central_aviso_visivel(_cap text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NOT NULL
     AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_active)
     AND CASE
           WHEN _cap IS NULL THEN public.has_any_role(auth.uid(), ARRAY['master','diretoria','financeiro','cobranca','estoque','marketing','montagem','qualidade','suporte']::public.app_role[])
           WHEN _cap = '@gestao' THEN public.has_any_role(auth.uid(), ARRAY['master','diretoria']::public.app_role[])
           ELSE public.has_capability(auth.uid(), _cap)
         END;
$$;

-- Grava (ou atualiza) um aviso pela chave. Volta a ficar "não lido" quando reaparece ou quando o número piora.
CREATE OR REPLACE FUNCTION public.central_aviso_por(
  _chave text, _categoria text, _gravidade text, _titulo text, _texto text, _link text,
  _capability text DEFAULT NULL, _medida bigint DEFAULT NULL, _dados jsonb DEFAULT '{}'::jsonb
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v record;
BEGIN
  SELECT id, medida, encerrado_em INTO v FROM central_avisos WHERE chave = _chave FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO central_avisos (chave, categoria, gravidade, titulo, texto, link, capability, medida, dados)
    VALUES (_chave, _categoria, _gravidade, _titulo, coalesce(_texto, ''), _link, _capability, _medida, coalesce(_dados, '{}'::jsonb));
  ELSE
    IF v.encerrado_em IS NOT NULL OR coalesce(_medida, 0) > coalesce(v.medida, 0) THEN
      DELETE FROM central_avisos_lidos WHERE aviso_id = v.id;
    END IF;
    UPDATE central_avisos
       SET categoria = _categoria, gravidade = _gravidade, titulo = _titulo, texto = coalesce(_texto, ''), link = _link,
           capability = _capability, medida = _medida, dados = coalesce(_dados, '{}'::jsonb), atualizado_em = now(),
           criado_em = CASE WHEN v.encerrado_em IS NOT NULL OR coalesce(_medida, 0) > coalesce(v.medida, 0) THEN now() ELSE criado_em END,
           encerrado_em = NULL
     WHERE id = v.id;
  END IF;
  RETURN _chave;
END $$;

-- Contas a pagar em aberto de um dia (e o resumo das vencidas). Base do e-mail e dos avisos do financeiro.
CREATE OR REPLACE FUNCTION public.contas_pagar_resumo(_dia date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH abertas AS (
    SELECT i.id AS installment_id, t.id AS title_id, t.numero AS titulo_numero, t.descricao, t.documento,
           i.numero AS parcela, i.total_parcelas, i.vencimento, i.valor_cents,
           public.fin_installment_saldo(i.id) AS saldo_cents,
           pa.display_name AS favorecido, cc.nome AS centro, ca.codigo || ' ' || ca.nome AS conta, pm.nome AS forma
      FROM financial_installments i
      JOIN financial_titles t ON t.id = i.title_id
      LEFT JOIN parties pa ON pa.id = t.party_id
      LEFT JOIN cost_centers cc ON cc.id = t.cost_center_id
      LEFT JOIN chart_of_accounts ca ON ca.id = t.chart_account_id
      LEFT JOIN payment_methods pm ON pm.id = t.payment_method_id
     WHERE t.direction = 'payable' AND t.status = 'ativo'
       AND i.settlement_status IN ('nao_liquidado','parcial')
       AND i.vencimento <= _dia
  ), a AS (SELECT * FROM abertas WHERE saldo_cents > 0)
  SELECT jsonb_build_object(
    'dia', _dia,
    'hoje', coalesce((SELECT jsonb_agg(jsonb_build_object(
              'title_id', title_id, 'installment_id', installment_id, 'numero', titulo_numero, 'descricao', descricao,
              'documento', documento, 'parcela', parcela, 'total_parcelas', total_parcelas, 'valor_cents', valor_cents,
              'saldo_cents', saldo_cents, 'favorecido', favorecido, 'centro', centro, 'conta', conta, 'forma', forma)
              ORDER BY saldo_cents DESC, descricao) FROM a WHERE vencimento = _dia), '[]'::jsonb),
    'hoje_qtd', (SELECT count(*) FROM a WHERE vencimento = _dia),
    'hoje_cents', coalesce((SELECT sum(saldo_cents) FROM a WHERE vencimento = _dia), 0),
    'vencidas_qtd', (SELECT count(*) FROM a WHERE vencimento < _dia),
    'vencidas_cents', coalesce((SELECT sum(saldo_cents) FROM a WHERE vencimento < _dia), 0),
    'vencida_mais_antiga', (SELECT min(vencimento) FROM a WHERE vencimento < _dia));
$$;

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
  UPDATE central_avisos_estado SET gerado_em = now(), ultimo_erro = NULL;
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
      UPDATE central_avisos_estado SET ultimo_erro = left(SQLERRM, 300);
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

CREATE OR REPLACE FUNCTION public.central_avisos_marcar_lidos(_ids uuid[] DEFAULT NULL) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE u uuid := auth.uid(); n integer;
BEGIN
  IF u IS NULL OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = u AND is_active) THEN
    RAISE EXCEPTION 'Entre no sistema para ver os avisos.' USING errcode = '42501';
  END IF;
  INSERT INTO central_avisos_lidos (aviso_id, user_id)
  SELECT a.id, u FROM central_avisos a
   WHERE a.encerrado_em IS NULL AND (_ids IS NULL OR a.id = ANY (_ids)) AND public.central_aviso_visivel(a.capability)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- E-mail do dia: reserva o envio (uma vez por dia) e devolve o destinatário cadastrado; falha libera para tentar de novo.
CREATE OR REPLACE FUNCTION public.central_email_reservar(_tipo text, _dia date) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE central_emails SET ultimo_dia = _dia, ultimo_envio_em = now(), ultimo_erro = NULL
   WHERE tipo = _tipo AND ligado AND ultimo_dia IS DISTINCT FROM _dia
  RETURNING destinatario;
$$;
CREATE OR REPLACE FUNCTION public.central_email_falhou(_tipo text, _dia date, _erro text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE central_emails SET ultimo_dia = NULL, ultimo_erro = left(coalesce(_erro, 'falha'), 300)
   WHERE tipo = _tipo AND ultimo_dia = _dia;
$$;

REVOKE ALL ON FUNCTION public.central_brl(bigint), public.central_aviso_visivel(text),
  public.central_aviso_por(text, text, text, text, text, text, text, bigint, jsonb),
  public.contas_pagar_resumo(date), public.central_avisos_gerar(boolean),
  public.central_avisos_meus(int), public.central_avisos_marcar_lidos(uuid[]),
  public.central_email_reservar(text, date), public.central_email_falhou(text, date, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.central_avisos_meus(int), public.central_avisos_marcar_lidos(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.central_brl(bigint), public.central_aviso_visivel(text),
  public.central_aviso_por(text, text, text, text, text, text, text, bigint, jsonb),
  public.contas_pagar_resumo(date), public.central_avisos_gerar(boolean),
  public.central_avisos_meus(int), public.central_avisos_marcar_lidos(uuid[]),
  public.central_email_reservar(text, date), public.central_email_falhou(text, date, text) TO service_role;