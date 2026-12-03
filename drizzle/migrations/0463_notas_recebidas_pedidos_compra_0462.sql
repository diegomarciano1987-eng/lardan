-- 0462 — Notas recebidas da SEFAZ (Focus NF-e, Distribuição DF-e) + Pedidos de compra no Estoque (Daniel, 03/12/2026).
-- Fluxo: sincroniza as notas emitidas contra o CNPJ da Lardan → confere o XML (todos os itens) → cria o pedido de compra
-- da nota (ou do zero) → vincula cada item a um produto do estoque ou cria um produto novo, corrigindo nome, quantidade
-- e custo (a nota vem com valor fiscal, não o real) → confere a chegada → o pedido conclui e dá entrada no estoque.
-- Motores únicos: a entrada usa register_stock_movement (entrada/compra) e o custo usa produto_compra_registrar (custo
-- médio ponderado da 0455). Nada é apagado: pedido cancelado e nota ignorada ficam guardados com motivo.

-- ─────────────── NOTAS RECEBIDAS ───────────────
DROP FUNCTION IF EXISTS public.nfe_aguardando_xml(integer);  -- 1ª versão devolvia TABLE (só no rascunho)
CREATE TABLE IF NOT EXISTS public.nfe_recebidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE CHECK (chave ~ '^\d{44}$'),
  nsu bigint,
  origem text NOT NULL DEFAULT 'sefaz' CHECK (origem IN ('sefaz', 'upload')),
  emitente_cnpj text,
  emitente_nome text,
  emitente jsonb,
  destinatario_cnpj text,
  numero text,
  serie text,
  data_emissao date,
  valor_cents bigint NOT NULL DEFAULT 0,
  situacao text NOT NULL DEFAULT 'autorizada',
  manifestacao text,
  completa boolean NOT NULL DEFAULT false,
  xml text,
  xml_sha256 text,
  itens jsonb NOT NULL DEFAULT '[]'::jsonb,
  totais jsonb,
  duplicatas jsonb,
  status text NOT NULL DEFAULT 'aguardando_xml'
    CHECK (status IN ('aguardando_xml', 'nova', 'em_pedido', 'concluida', 'ignorada')),
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  pedido_id uuid,
  ignorada_motivo text,
  ignorada_por uuid,
  ignorada_em timestamptz,
  importada_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.nfe_recebidas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nfe_recebidas FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nfe_recebidas TO service_role;
CREATE INDEX IF NOT EXISTS nfe_recebidas_emissao_idx ON public.nfe_recebidas (data_emissao DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS nfe_recebidas_status_idx ON public.nfe_recebidas (status);
CREATE INDEX IF NOT EXISTS nfe_recebidas_emitente_idx ON public.nfe_recebidas (emitente_cnpj);
COMMENT ON TABLE public.nfe_recebidas IS 'Notas emitidas contra o CNPJ da Lardan (Focus nfes_recebidas ou XML enviado). Sem acesso direto: leitura por nfe_recebidas_lista/nfe_recebida_detalhe, escrita por nfe_recebida_gravar (servidor). 0462.';

CREATE TABLE IF NOT EXISTS public.nfe_sync_estado (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  ult_versao bigint NOT NULL DEFAULT 0,
  executando_desde timestamptz,
  nonce uuid,
  log_id uuid,
  ultimo_sync_em timestamptz,
  ultimo_status text,
  ultima_mensagem text
);
INSERT INTO public.nfe_sync_estado (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.nfe_sync_estado ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nfe_sync_estado FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nfe_sync_estado TO service_role;

CREATE TABLE IF NOT EXISTS public.nfe_sync_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iniciado_em timestamptz NOT NULL DEFAULT now(),
  encerrado_em timestamptz,
  por uuid,
  status text NOT NULL DEFAULT 'rodando',
  mensagem text,
  versao_inicio bigint,
  versao_fim bigint,
  encontrados integer NOT NULL DEFAULT 0,
  importados integer NOT NULL DEFAULT 0,
  resumos integer NOT NULL DEFAULT 0,
  completadas integer NOT NULL DEFAULT 0,
  manifestadas integer NOT NULL DEFAULT 0,
  erro text
);
ALTER TABLE public.nfe_sync_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nfe_sync_log FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nfe_sync_log TO service_role;

CREATE TABLE IF NOT EXISTS public.nfe_manifestacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL,
  tipo text NOT NULL DEFAULT 'ciencia',
  status text NOT NULL,
  protocolo text,
  resposta jsonb,
  por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.nfe_manifestacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nfe_manifestacoes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nfe_manifestacoes TO service_role;
CREATE INDEX IF NOT EXISTS nfe_manifestacoes_chave_idx ON public.nfe_manifestacoes (chave, created_at DESC);

-- Memória de vínculo: o mesmo código do fornecedor volta a cair no mesmo produto na próxima nota.
CREATE TABLE IF NOT EXISTS public.nfe_item_vinculos (
  emitente_cnpj text NOT NULL,
  codigo text NOT NULL,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  descricao text,
  usos integer NOT NULL DEFAULT 1,
  atualizado_por uuid,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (emitente_cnpj, codigo)
);
ALTER TABLE public.nfe_item_vinculos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nfe_item_vinculos FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nfe_item_vinculos TO service_role;

-- ─────────────── PEDIDOS DE COMPRA ───────────────
CREATE SEQUENCE IF NOT EXISTS public.pedido_compra_seq START 1;

CREATE TABLE IF NOT EXISTS public.pedidos_compra (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero integer NOT NULL UNIQUE DEFAULT nextval('public.pedido_compra_seq'),
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho', 'aguardando', 'parcial', 'concluido', 'cancelado')),
  nfe_id uuid REFERENCES public.nfe_recebidas(id) ON DELETE RESTRICT,
  local_id uuid REFERENCES public.locations(id) ON DELETE RESTRICT,
  previsao date,
  observacao text,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  confirmado_em timestamptz,
  confirmado_por uuid,
  concluido_em timestamptz,
  concluido_por uuid,
  concluido_com_faltas boolean NOT NULL DEFAULT false,
  cancelado_em timestamptz,
  cancelado_por uuid,
  cancelado_motivo text
);
ALTER SEQUENCE public.pedido_compra_seq OWNED BY public.pedidos_compra.numero;
ALTER TABLE public.pedidos_compra ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pedidos_compra FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.pedidos_compra TO service_role;
GRANT USAGE ON SEQUENCE public.pedido_compra_seq TO service_role;
CREATE UNIQUE INDEX IF NOT EXISTS pedidos_compra_nfe_viva_uidx ON public.pedidos_compra (nfe_id) WHERE nfe_id IS NOT NULL AND status <> 'cancelado';
CREATE INDEX IF NOT EXISTS pedidos_compra_status_idx ON public.pedidos_compra (status, created_at DESC);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'nfe_recebidas_pedido_fk') THEN
    ALTER TABLE public.nfe_recebidas ADD CONSTRAINT nfe_recebidas_pedido_fk FOREIGN KEY (pedido_id) REFERENCES public.pedidos_compra(id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.pedido_compra_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos_compra(id) ON DELETE RESTRICT,
  posicao integer NOT NULL DEFAULT 0,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  descricao text NOT NULL,
  quantidade integer NOT NULL CHECK (quantidade > 0 AND quantidade <= 1000000),
  custo_unit_cents integer CHECK (custo_unit_cents IS NULL OR custo_unit_cents >= 0),
  qtd_recebida integer NOT NULL DEFAULT 0 CHECK (qtd_recebida >= 0),
  nfe_item integer,
  nfe_codigo text,
  nfe_descricao text,
  nfe_ean text,
  nfe_ncm text,
  nfe_unidade text,
  nfe_quantidade numeric(15,4),
  nfe_valor_unit_cents integer,
  observacao text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pedido_compra_itens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pedido_compra_itens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.pedido_compra_itens TO service_role;
CREATE INDEX IF NOT EXISTS pedido_compra_itens_pedido_idx ON public.pedido_compra_itens (pedido_id, posicao);
CREATE INDEX IF NOT EXISTS pedido_compra_itens_variant_idx ON public.pedido_compra_itens (variant_id);

CREATE TABLE IF NOT EXISTS public.pedido_compra_recebimentos (
  id uuid PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES public.pedidos_compra(id) ON DELETE RESTRICT,
  local_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  nota text,
  itens jsonb NOT NULL,
  pecas integer NOT NULL,
  valor_cents bigint,
  por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pedido_compra_recebimentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pedido_compra_recebimentos FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.pedido_compra_recebimentos TO service_role;
CREATE INDEX IF NOT EXISTS pedido_compra_recebimentos_pedido_idx ON public.pedido_compra_recebimentos (pedido_id, created_at);

-- ─────────────── AUXILIARES ───────────────
CREATE OR REPLACE FUNCTION public.pedido_compra_codigo(_numero integer)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT 'PC-' || lpad(_numero::text, 5, '0')
$$;

CREATE OR REPLACE FUNCTION public.compras_exigir(_acao text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE u uuid := auth.uid();
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Entre para continuar.' USING errcode = '42501'; END IF;
  IF _acao = 'ver' AND NOT public.has_capability(u, 'stock.view') THEN
    RAISE EXCEPTION 'Seu perfil não acessa o estoque.' USING errcode = '42501';
  ELSIF _acao = 'operar' AND NOT public.has_capability(u, 'stock.operate') THEN
    RAISE EXCEPTION 'Seu perfil não opera compras do estoque.' USING errcode = '42501';
  ELSIF _acao = 'produto' AND NOT public.has_capability(u, 'product.manage') THEN
    RAISE EXCEPTION 'Só quem cadastra produtos pode criar um produto novo.' USING errcode = '42501';
  ELSIF _acao = 'receber' AND NOT (public.has_capability(u, 'stock.operate') AND public.has_capability(u, 'product.manage') AND public.can_view_costs(u)) THEN
    RAISE EXCEPTION 'Só quem opera estoque, cadastra produtos e vê custos conclui o recebimento (ele grava o custo).' USING errcode = '42501';
  END IF;
END $$;

-- Pode sincronizar com a SEFAZ? (o servidor confere antes de chamar a Focus)
CREATE OR REPLACE FUNCTION public.nfe_pode_sincronizar()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NOT NULL AND public.has_capability(auth.uid(), 'stock.operate')
$$;

-- CNPJ da Lardan (destinatário das notas), do cadastro fiscal.
CREATE OR REPLACE FUNCTION public.nfe_cnpj_lardan()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT nullif(regexp_replace(coalesce(b.tax_id, ''), '[^0-9]', '', 'g'), '')
    FROM fiscal_settings s LEFT JOIN business_entities b ON b.id = s.emitter_entity_id
   WHERE s.id
$$;

-- ─────────────── SINCRONIZAÇÃO (abre pelo usuário, escreve e encerra pelo servidor) ───────────────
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
  RETURN jsonb_build_object('log_id', _log, 'nonce', _nonce, 'ult_versao', e.ult_versao, 'cnpj', public.nfe_cnpj_lardan());
END $$;

CREATE OR REPLACE FUNCTION public.nfe_sync_encerrar(_p jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e public.nfe_sync_estado%rowtype;
BEGIN
  SELECT * INTO e FROM public.nfe_sync_estado WHERE id FOR UPDATE;
  IF e.nonce IS NULL OR e.nonce::text <> coalesce(_p->>'nonce', '') THEN
    RAISE EXCEPTION 'Sessão de sincronização inválida ou já encerrada.' USING errcode = '42501';
  END IF;
  UPDATE public.nfe_sync_log SET encerrado_em = now(), status = coalesce(_p->>'status', 'sucesso'), mensagem = left(_p->>'mensagem', 2000),
         versao_fim = greatest(e.ult_versao, coalesce((_p->>'ult_versao')::bigint, 0)),
         encontrados = coalesce((_p->>'encontrados')::int, 0), importados = coalesce((_p->>'importados')::int, 0),
         resumos = coalesce((_p->>'resumos')::int, 0), completadas = coalesce((_p->>'completadas')::int, 0),
         manifestadas = coalesce((_p->>'manifestadas')::int, 0), erro = left(_p->>'erro', 4000)
   WHERE id = e.log_id;
  UPDATE public.nfe_sync_estado SET executando_desde = NULL, nonce = NULL,
         ult_versao = greatest(ult_versao, coalesce((_p->>'ult_versao')::bigint, 0)),
         ultimo_sync_em = now(), ultimo_status = coalesce(_p->>'status', 'sucesso'), ultima_mensagem = left(_p->>'mensagem', 2000)
   WHERE id;
END $$;

-- Grava/atualiza uma nota (servidor). Nunca rebaixa: nota completa não volta a resumo.
CREATE OR REPLACE FUNCTION public.nfe_recebida_gravar(_p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _chave text := regexp_replace(coalesce(_p->>'chave', ''), '\D', '', 'g');
        _completa boolean := coalesce((_p->>'completa')::boolean, false) AND nullif(_p->>'xml', '') IS NOT NULL;
        _ant public.nfe_recebidas%rowtype; _id uuid; _emit text := nullif(regexp_replace(coalesce(_p->>'emitente_cnpj', ''), '\D', '', 'g'), '');
        _dest text := nullif(regexp_replace(coalesce(_p->>'destinatario_cnpj', ''), '\D', '', 'g'), '');
        _lardan text := public.nfe_cnpj_lardan(); _sup uuid; _novo boolean := false;
BEGIN
  IF _chave !~ '^\d{44}$' THEN RAISE EXCEPTION 'Chave de acesso inválida.' USING errcode = '22023'; END IF;
  IF _dest IS NOT NULL AND _lardan IS NOT NULL AND _dest <> _lardan THEN
    RAISE EXCEPTION 'Nota destinada a outro CNPJ: não é da Lardan.' USING errcode = '22023';
  END IF;
  IF _emit IS NOT NULL THEN
    SELECT id INTO _sup FROM public.suppliers WHERE regexp_replace(coalesce(tax_id, ''), '\D', '', 'g') = _emit ORDER BY is_active DESC, created_at LIMIT 1;
  END IF;
  SELECT * INTO _ant FROM public.nfe_recebidas WHERE chave = _chave FOR UPDATE;
  IF NOT FOUND THEN
    _novo := true;
    INSERT INTO public.nfe_recebidas (chave, nsu, origem, emitente_cnpj, emitente_nome, emitente, destinatario_cnpj, numero, serie, data_emissao,
      valor_cents, situacao, manifestacao, completa, xml, xml_sha256, itens, totais, duplicatas, status, supplier_id, importada_por)
    VALUES (_chave, (_p->>'nsu')::bigint, coalesce(_p->>'origem', 'sefaz'), _emit, nullif(_p->>'emitente_nome', ''), _p->'emitente', _dest,
      nullif(_p->>'numero', ''), nullif(_p->>'serie', ''), nullif(_p->>'data_emissao', '')::date,
      coalesce(round((_p->>'valor_total')::numeric * 100), 0), coalesce(nullif(_p->>'situacao', ''), 'autorizada'), nullif(_p->>'manifestacao', ''),
      _completa, CASE WHEN _completa THEN _p->>'xml' END, CASE WHEN _completa THEN _p->>'xml_sha256' END,
      CASE WHEN _completa THEN coalesce(_p->'itens', '[]'::jsonb) ELSE '[]'::jsonb END,
      CASE WHEN _completa THEN _p->'totais' END, CASE WHEN _completa THEN _p->'duplicatas' END,
      CASE WHEN _completa THEN 'nova' ELSE 'aguardando_xml' END, _sup, (_p->>'ator')::uuid)
    RETURNING id INTO _id;
  ELSE
    _id := _ant.id;
    UPDATE public.nfe_recebidas SET
      nsu = greatest(coalesce(nsu, 0), coalesce((_p->>'nsu')::bigint, 0)),
      situacao = coalesce(nullif(_p->>'situacao', ''), situacao),
      manifestacao = coalesce(nullif(_p->>'manifestacao', ''), manifestacao),
      emitente_nome = coalesce(emitente_nome, nullif(_p->>'emitente_nome', '')),
      supplier_id = coalesce(supplier_id, _sup),
      updated_at = now()
     WHERE id = _id;
    IF _completa AND NOT _ant.completa THEN
      UPDATE public.nfe_recebidas SET completa = true, xml = _p->>'xml', xml_sha256 = _p->>'xml_sha256',
             itens = coalesce(_p->'itens', '[]'::jsonb), totais = _p->'totais', duplicatas = _p->'duplicatas', emitente = coalesce(_p->'emitente', emitente),
             emitente_cnpj = coalesce(emitente_cnpj, _emit), destinatario_cnpj = coalesce(destinatario_cnpj, _dest),
             numero = coalesce(nullif(_p->>'numero', ''), numero), serie = coalesce(nullif(_p->>'serie', ''), serie),
             data_emissao = coalesce(nullif(_p->>'data_emissao', '')::date, data_emissao),
             valor_cents = CASE WHEN (_p->>'valor_total') IS NOT NULL THEN round((_p->>'valor_total')::numeric * 100) ELSE valor_cents END,
             status = CASE WHEN status = 'aguardando_xml' THEN 'nova' ELSE status END
       WHERE id = _id;
    END IF;
  END IF;
  RETURN jsonb_build_object('id', _id, 'novo', _novo, 'completada', _completa AND (_novo OR NOT coalesce(_ant.completa, false)));
END $$;

CREATE OR REPLACE FUNCTION public.nfe_manifestacao_registrar(_p jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  INSERT INTO public.nfe_manifestacoes (chave, tipo, status, protocolo, resposta, por)
  VALUES (_p->>'chave', coalesce(_p->>'tipo', 'ciencia'), coalesce(_p->>'status', 'enviada'), nullif(_p->>'protocolo', ''), _p->'resposta', (_p->>'ator')::uuid)
$$;

-- Chaves que ainda esperam o XML completo (repescagem) — servidor.
CREATE OR REPLACE FUNCTION public.nfe_aguardando_xml(_limite integer DEFAULT 80)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('chave', x.chave, 'manifestada', x.manifestada)), '[]'::jsonb) FROM (
    SELECT n.chave, EXISTS (SELECT 1 FROM public.nfe_manifestacoes m WHERE m.chave = n.chave AND m.status = 'enviada') manifestada
      FROM public.nfe_recebidas n
     WHERE n.status = 'aguardando_xml' AND n.situacao NOT IN ('cancelada', 'denegada')
     ORDER BY n.data_emissao DESC NULLS LAST, n.created_at DESC
     LIMIT least(greatest(coalesce(_limite, 80), 1), 200)) x
$$;

-- Quais destas chaves já estão completas no banco (para não baixar o XML de novo) — servidor.
CREATE OR REPLACE FUNCTION public.nfe_chaves_completas(_chaves text[])
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(array_agg(chave), '{}') FROM public.nfe_recebidas WHERE chave = ANY (_chaves) AND completa
$$;

-- ─────────────── LEITURA DAS NOTAS ───────────────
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
           'executando', executando_desde IS NOT NULL AND executando_desde > now() - interval '10 minutes', 'ult_versao', ult_versao,
           'pode_sincronizar', public.has_capability(auth.uid(), 'stock.operate'))
    INTO est FROM public.nfe_sync_estado WHERE id;
  RETURN jsonb_build_object('linhas', res, 'totais', tot, 'sincronizacao', est);
END $$;

-- Detalhe da nota com todos os itens do XML e a sugestão de vínculo de cada um.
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
    'fornecedor', (SELECT jsonb_build_object('id', s.id, 'nome', s.name) FROM public.suppliers s WHERE s.id = n.supplier_id),
    'pedido', (SELECT jsonb_build_object('id', p.id, 'codigo', public.pedido_compra_codigo(p.numero), 'status', p.status)
                 FROM public.pedidos_compra p WHERE p.id = n.pedido_id));
END $$;

-- Sugestão de produto para um item da nota: memória de vínculo → referência do fornecedor → código de barras.
CREATE OR REPLACE FUNCTION public.nfe_item_sugestao(_emitente text, _codigo text, _ean text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v uuid; como text; c text := upper(btrim(coalesce(_codigo, ''))); e text := btrim(coalesce(_ean, ''));
BEGIN
  IF c <> '' AND _emitente IS NOT NULL THEN
    SELECT k.variant_id INTO v FROM public.nfe_item_vinculos k JOIN public.product_variants pv ON pv.id = k.variant_id AND pv.is_active
     WHERE k.emitente_cnpj = _emitente AND upper(k.codigo) = c;
    IF v IS NOT NULL THEN como := 'memoria'; END IF;
  END IF;
  IF v IS NULL AND c <> '' THEN
    SELECT pv.id INTO v FROM public.products p JOIN public.product_variants pv ON pv.product_id = p.id AND pv.is_active
     WHERE upper(btrim(p.supplier_reference)) = c
       -- a referência é do fornecedor: só vale para produtos dele (ou sem fornecedor no cadastro)
       AND (p.supplier_id IS NULL OR p.supplier_id IN (SELECT s.id FROM public.suppliers s WHERE regexp_replace(coalesce(s.tax_id, ''), '\D', '', 'g') = _emitente))
     ORDER BY (p.supplier_id IS NOT NULL) DESC, pv.is_default DESC, pv.position LIMIT 1;
    IF v IS NOT NULL THEN como := 'referencia_fornecedor'; END IF;
  END IF;
  IF v IS NULL AND e ~ '^\d{8,14}$' THEN
    SELECT pv.id INTO v FROM public.product_variants pv WHERE pv.is_active AND pv.barcode = e LIMIT 1;
    IF v IS NOT NULL THEN como := 'codigo_barras'; END IF;
  END IF;
  IF v IS NULL THEN RETURN NULL; END IF;
  RETURN (SELECT jsonb_build_object('variant_id', pv.id, 'product_id', p.id, 'produto', p.name, 'variante', pv.label, 'como', como,
                   'referencia', coalesce(nullif(pv.reference_code, ''), p.reference_code))
            FROM public.product_variants pv JOIN public.products p ON p.id = pv.product_id WHERE pv.id = v);
END $$;

-- XML para baixar (texto).
CREATE OR REPLACE FUNCTION public.nfe_recebida_xml(_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE x text;
BEGIN
  PERFORM public.compras_exigir('ver');
  SELECT xml INTO x FROM public.nfe_recebidas WHERE id = _id;
  IF x IS NULL THEN RAISE EXCEPTION 'O XML completo desta nota ainda não chegou.' USING errcode = 'P0002'; END IF;
  RETURN x;
END $$;

CREATE OR REPLACE FUNCTION public.nfe_recebida_ignorar(_id uuid, _motivo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n public.nfe_recebidas%rowtype; m text := btrim(coalesce(_motivo, ''));
BEGIN
  PERFORM public.compras_exigir('operar');
  SELECT * INTO n FROM public.nfe_recebidas WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nota não encontrada.' USING errcode = 'P0002'; END IF;
  IF n.status IN ('em_pedido', 'concluida') THEN RAISE EXCEPTION 'A nota já está num pedido de compra.' USING errcode = '23514'; END IF;
  IF length(m) < 3 THEN RAISE EXCEPTION 'Escreva o motivo (ex.: material de escritório, não é peça).' USING errcode = '23514'; END IF;
  UPDATE public.nfe_recebidas SET status = 'ignorada', ignorada_motivo = m, ignorada_por = auth.uid(), ignorada_em = now(), updated_at = now() WHERE id = _id;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'compras.nota.ignorar', 'nfe_recebidas', _id::text, jsonb_build_object('motivo', m));
END $$;

CREATE OR REPLACE FUNCTION public.nfe_recebida_reativar(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.compras_exigir('operar');
  UPDATE public.nfe_recebidas SET status = CASE WHEN completa THEN 'nova' ELSE 'aguardando_xml' END, ignorada_motivo = NULL, ignorada_por = NULL, ignorada_em = NULL, updated_at = now()
   WHERE id = _id AND status = 'ignorada';
  IF NOT FOUND THEN RAISE EXCEPTION 'Nota não está ignorada.' USING errcode = '23514'; END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'compras.nota.reativar', 'nfe_recebidas', _id::text, '{}'::jsonb);
END $$;

-- ─────────────── PEDIDOS DE COMPRA ───────────────
CREATE OR REPLACE FUNCTION public.pedido_compra_situacao_sync(_pedido uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.pedidos_compra%rowtype; falta integer; recebido integer; novo text;
BEGIN
  SELECT * INTO p FROM public.pedidos_compra WHERE id = _pedido;
  IF p.status IN ('rascunho', 'cancelado', 'concluido') THEN RETURN p.status; END IF;
  SELECT coalesce(sum(greatest(quantidade - qtd_recebida, 0)), 0), coalesce(sum(qtd_recebida), 0) INTO falta, recebido
    FROM public.pedido_compra_itens WHERE pedido_id = _pedido AND ativo;
  novo := CASE WHEN recebido = 0 THEN 'aguardando' WHEN falta = 0 THEN 'concluido' ELSE 'parcial' END;
  IF novo = 'concluido' THEN
    UPDATE public.pedidos_compra SET status = 'concluido', concluido_em = now(), concluido_por = auth.uid(), updated_at = now() WHERE id = _pedido;
    UPDATE public.nfe_recebidas SET status = 'concluida', updated_at = now() WHERE pedido_id = _pedido;
  ELSIF novo <> p.status THEN
    UPDATE public.pedidos_compra SET status = novo, updated_at = now() WHERE id = _pedido;
  END IF;
  RETURN novo;
END $$;

CREATE OR REPLACE FUNCTION public.pedido_compra_detalhe(_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.pedidos_compra%rowtype; custo boolean;
BEGIN
  PERFORM public.compras_exigir('ver');
  custo := public.has_capability(auth.uid(), 'stock.cost.view');
  SELECT * INTO p FROM public.pedidos_compra WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING errcode = 'P0002'; END IF;
  RETURN jsonb_build_object(
    'id', p.id, 'codigo', public.pedido_compra_codigo(p.numero), 'numero', p.numero, 'status', p.status, 'previsao', p.previsao, 'observacao', p.observacao,
    'criado_em', p.created_at, 'criado_por', (SELECT full_name FROM public.profiles WHERE id = p.criado_por),
    'confirmado_em', p.confirmado_em, 'concluido_em', p.concluido_em, 'concluido_com_faltas', p.concluido_com_faltas,
    'cancelado_em', p.cancelado_em, 'cancelado_motivo', p.cancelado_motivo, 've_custo', custo,
    'pode_operar', public.has_capability(auth.uid(), 'stock.operate'), 'pode_produto', public.has_capability(auth.uid(), 'product.manage'),
    'pode_receber', public.has_capability(auth.uid(), 'stock.operate') AND public.has_capability(auth.uid(), 'product.manage') AND public.can_view_costs(auth.uid()),
    'fornecedor', (SELECT jsonb_build_object('id', s.id, 'nome', s.name, 'cnpj', s.tax_id) FROM public.suppliers s WHERE s.id = p.supplier_id),
    'local', (SELECT jsonb_build_object('id', l.id, 'nome', l.name) FROM public.locations l WHERE l.id = p.local_id),
    'nota', (SELECT jsonb_build_object('id', n.id, 'numero', n.numero, 'serie', n.serie, 'chave', n.chave, 'data_emissao', n.data_emissao,
                     'valor_cents', n.valor_cents, 'emitente_nome', n.emitente_nome, 'situacao', n.situacao)
               FROM public.nfe_recebidas n WHERE n.id = p.nfe_id),
    'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'posicao', i.posicao, 'descricao', i.descricao, 'quantidade', i.quantidade, 'qtd_recebida', i.qtd_recebida,
        'custo_unit_cents', CASE WHEN custo THEN i.custo_unit_cents END, 'variant_id', i.variant_id, 'product_id', pv.product_id,
        'produto', pr.name, 'variante', pv.label, 'referencia', coalesce(nullif(pv.reference_code, ''), pr.reference_code), 'barcode', pv.barcode,
        'preco_cents', coalesce(pv.price_cents, pr.price_cents), 'custo_atual_cents', CASE WHEN custo THEN pr.cost_price_cents END,
        'nfe_item', i.nfe_item, 'nfe_codigo', i.nfe_codigo, 'nfe_descricao', i.nfe_descricao, 'nfe_ean', i.nfe_ean, 'nfe_ncm', i.nfe_ncm,
        'nfe_unidade', i.nfe_unidade, 'nfe_quantidade', i.nfe_quantidade, 'nfe_valor_unit_cents', CASE WHEN custo THEN i.nfe_valor_unit_cents END,
        'observacao', i.observacao) ORDER BY i.posicao, i.created_at), '[]'::jsonb)
        FROM public.pedido_compra_itens i LEFT JOIN public.product_variants pv ON pv.id = i.variant_id LEFT JOIN public.products pr ON pr.id = pv.product_id
       WHERE i.pedido_id = p.id AND i.ativo),
    'recebimentos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'em', r.created_at, 'por', pf.full_name, 'local', l.name, 'nota', r.nota,
        'pecas', r.pecas, 'valor_cents', CASE WHEN custo THEN r.valor_cents END) ORDER BY r.created_at), '[]'::jsonb)
        FROM public.pedido_compra_recebimentos r LEFT JOIN public.profiles pf ON pf.id = r.por LEFT JOIN public.locations l ON l.id = r.local_id
       WHERE r.pedido_id = p.id),
    'totais', (SELECT jsonb_build_object('itens', count(*), 'pecas', coalesce(sum(quantidade), 0), 'recebidas', coalesce(sum(qtd_recebida), 0),
        'sem_produto', count(*) FILTER (WHERE variant_id IS NULL), 'sem_custo', count(*) FILTER (WHERE coalesce(custo_unit_cents, 0) = 0),
        'valor_cents', CASE WHEN custo THEN coalesce(sum(quantidade::bigint * coalesce(custo_unit_cents, 0)), 0) END,
        'valor_nota_cents', CASE WHEN custo THEN coalesce(sum(round(coalesce(nfe_quantidade, 0) * coalesce(nfe_valor_unit_cents, 0))), 0) END)
        FROM public.pedido_compra_itens WHERE pedido_id = p.id AND ativo));
END $$;

CREATE OR REPLACE FUNCTION public.pedidos_compra_lista(_status text DEFAULT NULL, _busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(coalesce(_busca, '')), ''); custo boolean; res jsonb; tot jsonb;
BEGIN
  PERFORM public.compras_exigir('ver');
  custo := public.has_capability(auth.uid(), 'stock.cost.view');
  WITH base AS (
    SELECT p.*, s.name fornecedor, n.numero nf_numero,
           (SELECT count(*) FROM public.pedido_compra_itens i WHERE i.pedido_id = p.id AND i.ativo) itens,
           (SELECT coalesce(sum(i.quantidade), 0) FROM public.pedido_compra_itens i WHERE i.pedido_id = p.id AND i.ativo) pecas,
           (SELECT coalesce(sum(i.qtd_recebida), 0) FROM public.pedido_compra_itens i WHERE i.pedido_id = p.id AND i.ativo) recebidas,
           (SELECT coalesce(sum(i.quantidade::bigint * coalesce(i.custo_unit_cents, 0)), 0) FROM public.pedido_compra_itens i WHERE i.pedido_id = p.id AND i.ativo) valor
      FROM public.pedidos_compra p LEFT JOIN public.suppliers s ON s.id = p.supplier_id LEFT JOIN public.nfe_recebidas n ON n.id = p.nfe_id
     WHERE (b IS NULL OR public.pedido_compra_codigo(p.numero) ILIKE '%' || b || '%' OR coalesce(s.name, '') ILIKE '%' || b || '%'
            OR coalesce(n.numero, '') = b OR p.numero::text = ltrim(regexp_replace(b, '\D', '', 'g'), '0')
            OR EXISTS (SELECT 1 FROM public.pedido_compra_itens i WHERE i.pedido_id = p.id AND i.ativo AND (i.descricao ILIKE '%' || b || '%' OR coalesce(i.nfe_descricao, '') ILIKE '%' || b || '%'))))
  SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'codigo', public.pedido_compra_codigo(numero), 'status', status, 'fornecedor', fornecedor,
             'nota', nf_numero, 'itens', itens, 'pecas', pecas, 'recebidas', recebidas, 'valor_cents', CASE WHEN custo THEN valor END,
             'previsao', previsao, 'criado_em', created_at, 'concluido_em', concluido_em) ORDER BY numero DESC), '[]'::jsonb)
            FROM (SELECT * FROM base WHERE _status IS NULL OR _status = '' OR status = _status OR (_status = 'abertos' AND status IN ('rascunho', 'aguardando', 'parcial'))
                   ORDER BY numero DESC LIMIT 500) x),
         (SELECT jsonb_build_object('rascunho', count(*) FILTER (WHERE status = 'rascunho'), 'aguardando', count(*) FILTER (WHERE status = 'aguardando'),
             'parcial', count(*) FILTER (WHERE status = 'parcial'), 'concluido', count(*) FILTER (WHERE status = 'concluido'),
             'cancelado', count(*) FILTER (WHERE status = 'cancelado'),
             'valor_aberto_cents', CASE WHEN custo THEN coalesce(sum(valor) FILTER (WHERE status IN ('aguardando', 'parcial')), 0) END) FROM base)
    INTO res, tot;
  RETURN jsonb_build_object('linhas', res, 'totais', tot, 've_custo', custo);
END $$;

-- Salva o pedido (cabeçalho + itens). Itens já recebidos não perdem o que entrou; sem permissão de custo, o custo não muda.
-- _p: {id?, supplier_id, local_id, previsao, observacao, itens:[{id?, variant_id, descricao, quantidade, custo_unit_cents, observacao, nfe_*}]}
CREATE OR REPLACE FUNCTION public.pedido_compra_salvar(_p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _id uuid := nullif(_p->>'id', '')::uuid; p public.pedidos_compra%rowtype; it jsonb; pos integer := 0; custo boolean; _iid uuid;
        manter uuid[] := '{}'; ant public.pedido_compra_itens%rowtype; q integer;
BEGIN
  PERFORM public.compras_exigir('operar');
  custo := public.has_capability(auth.uid(), 'stock.cost.view');
  IF jsonb_typeof(coalesce(_p->'itens', '[]'::jsonb)) <> 'array' THEN RAISE EXCEPTION 'Itens inválidos.' USING errcode = '22023'; END IF;
  IF jsonb_array_length(coalesce(_p->'itens', '[]'::jsonb)) > 2000 THEN RAISE EXCEPTION 'No máximo 2000 itens por pedido.' USING errcode = '22023'; END IF;
  IF nullif(_p->>'supplier_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = (_p->>'supplier_id')::uuid) THEN
    RAISE EXCEPTION 'Fornecedor não encontrado.' USING errcode = 'P0002';
  END IF;
  IF nullif(_p->>'local_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.locations WHERE id = (_p->>'local_id')::uuid AND is_active) THEN
    RAISE EXCEPTION 'Local de entrada inexistente ou inativo.' USING errcode = 'P0002';
  END IF;
  IF _id IS NULL THEN
    INSERT INTO public.pedidos_compra (supplier_id, local_id, previsao, observacao, criado_por)
    VALUES (nullif(_p->>'supplier_id', '')::uuid, coalesce(nullif(_p->>'local_id', '')::uuid, (SELECT id FROM public.locations WHERE is_active AND NOT is_blocked AND kind = 'deposito' ORDER BY code LIMIT 1)),
            nullif(_p->>'previsao', '')::date, nullif(btrim(coalesce(_p->>'observacao', '')), ''), auth.uid())
    RETURNING * INTO p;
  ELSE
    SELECT * INTO p FROM public.pedidos_compra WHERE id = _id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING errcode = 'P0002'; END IF;
    IF p.status IN ('concluido', 'cancelado') THEN RAISE EXCEPTION 'Pedido % já está %.', public.pedido_compra_codigo(p.numero), p.status USING errcode = '23514'; END IF;
    UPDATE public.pedidos_compra SET supplier_id = CASE WHEN _p ? 'supplier_id' THEN nullif(_p->>'supplier_id', '')::uuid ELSE supplier_id END,
           local_id = CASE WHEN _p ? 'local_id' THEN coalesce(nullif(_p->>'local_id', '')::uuid, local_id) ELSE local_id END,
           previsao = CASE WHEN _p ? 'previsao' THEN nullif(_p->>'previsao', '')::date ELSE previsao END,
           observacao = CASE WHEN _p ? 'observacao' THEN nullif(btrim(coalesce(_p->>'observacao', '')), '') ELSE observacao END, updated_at = now()
     WHERE id = p.id RETURNING * INTO p;
  END IF;

  IF _p ? 'itens' THEN
    FOR it IN SELECT * FROM jsonb_array_elements(_p->'itens') LOOP
      pos := pos + 1;
      q := nullif(it->>'quantidade', '')::integer;
      IF coalesce(q, 0) <= 0 THEN RAISE EXCEPTION 'Item %: informe a quantidade.', pos USING errcode = '23514'; END IF;
      IF nullif(btrim(coalesce(it->>'descricao', '')), '') IS NULL AND nullif(it->>'variant_id', '') IS NULL THEN
        RAISE EXCEPTION 'Item %: informe o nome ou vincule a um produto.', pos USING errcode = '23514';
      END IF;
      IF nullif(it->>'variant_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.product_variants WHERE id = (it->>'variant_id')::uuid AND is_active) THEN
        RAISE EXCEPTION 'Item %: produto inexistente ou inativo.', pos USING errcode = 'P0002';
      END IF;
      _iid := nullif(it->>'id', '')::uuid;
      IF _iid IS NOT NULL THEN
        SELECT * INTO ant FROM public.pedido_compra_itens WHERE id = _iid AND pedido_id = p.id AND ativo FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Item % não pertence a este pedido.', pos USING errcode = '23514'; END IF;
        IF ant.qtd_recebida > 0 AND nullif(it->>'variant_id', '')::uuid IS DISTINCT FROM ant.variant_id THEN
          RAISE EXCEPTION 'Item %: já entrou no estoque; o produto não pode mudar.', pos USING errcode = '23514';
        END IF;
        UPDATE public.pedido_compra_itens SET posicao = pos, variant_id = nullif(it->>'variant_id', '')::uuid,
               descricao = coalesce(nullif(btrim(coalesce(it->>'descricao', '')), ''), descricao),
               quantidade = greatest(q, 1),
               custo_unit_cents = CASE WHEN custo AND it ? 'custo_unit_cents' THEN nullif(it->>'custo_unit_cents', '')::integer ELSE custo_unit_cents END,
               observacao = nullif(btrim(coalesce(it->>'observacao', '')), ''), updated_at = now()
         WHERE id = _iid;
      ELSE
        INSERT INTO public.pedido_compra_itens (pedido_id, posicao, variant_id, descricao, quantidade, custo_unit_cents, observacao,
          nfe_item, nfe_codigo, nfe_descricao, nfe_ean, nfe_ncm, nfe_unidade, nfe_quantidade, nfe_valor_unit_cents)
        VALUES (p.id, pos, nullif(it->>'variant_id', '')::uuid,
          coalesce(nullif(btrim(coalesce(it->>'descricao', '')), ''), (SELECT pr.name FROM public.product_variants pv JOIN public.products pr ON pr.id = pv.product_id WHERE pv.id = (it->>'variant_id')::uuid)),
          q, CASE WHEN custo THEN nullif(it->>'custo_unit_cents', '')::integer END, nullif(btrim(coalesce(it->>'observacao', '')), ''),
          nullif(it->>'nfe_item', '')::int, nullif(it->>'nfe_codigo', ''), nullif(it->>'nfe_descricao', ''), nullif(it->>'nfe_ean', ''), nullif(it->>'nfe_ncm', ''),
          nullif(it->>'nfe_unidade', ''), nullif(it->>'nfe_quantidade', '')::numeric, nullif(it->>'nfe_valor_unit_cents', '')::int)
        RETURNING id INTO _iid;
      END IF;
      manter := manter || _iid;
    END LOOP;
    -- itens retirados da lista: desativados (nunca apagados); os que já entraram no estoque ficam
    IF EXISTS (SELECT 1 FROM public.pedido_compra_itens WHERE pedido_id = p.id AND ativo AND qtd_recebida > 0 AND NOT (id = ANY (manter))) THEN
      RAISE EXCEPTION 'Um item que já entrou no estoque não pode sair do pedido.' USING errcode = '23514';
    END IF;
    UPDATE public.pedido_compra_itens SET ativo = false, updated_at = now() WHERE pedido_id = p.id AND ativo AND NOT (id = ANY (manter));
  END IF;
  PERFORM public.pedido_compra_situacao_sync(p.id);
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), CASE WHEN _id IS NULL THEN 'compras.pedido.criar' ELSE 'compras.pedido.salvar' END, 'pedidos_compra', p.id::text,
          jsonb_build_object('codigo', public.pedido_compra_codigo(p.numero), 'itens', jsonb_array_length(coalesce(_p->'itens', '[]'::jsonb))));
  RETURN public.pedido_compra_detalhe(p.id);
END $$;

-- Cria o pedido a partir da nota: um item por item da nota, com a sugestão de produto. Fornecedor achado (ou criado) pelo CNPJ.
CREATE OR REPLACE FUNCTION public.pedido_compra_da_nota(_nfe uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n public.nfe_recebidas%rowtype; _sup uuid; _ped jsonb; itens jsonb; _pid uuid;
BEGIN
  PERFORM public.compras_exigir('operar');
  SELECT * INTO n FROM public.nfe_recebidas WHERE id = _nfe FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nota não encontrada.' USING errcode = 'P0002'; END IF;
  IF NOT n.completa THEN RAISE EXCEPTION 'O XML completo desta nota ainda não chegou: sincronize de novo em alguns minutos ou envie o XML.' USING errcode = '23514'; END IF;
  IF n.situacao = 'cancelada' THEN RAISE EXCEPTION 'Esta nota foi cancelada pelo fornecedor.' USING errcode = '23514'; END IF;
  IF n.pedido_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.pedidos_compra WHERE id = n.pedido_id AND status <> 'cancelado') THEN
    RETURN public.pedido_compra_detalhe(n.pedido_id);                         -- clique repetido: devolve o mesmo pedido
  END IF;
  _sup := n.supplier_id;
  IF _sup IS NULL AND n.emitente_cnpj IS NOT NULL THEN
    SELECT id INTO _sup FROM public.suppliers WHERE regexp_replace(coalesce(tax_id, ''), '\D', '', 'g') = n.emitente_cnpj ORDER BY is_active DESC, created_at LIMIT 1;
    IF _sup IS NULL THEN
      -- mesmo nome já cadastrado (sem CNPJ): usa esse cadastro e completa o CNPJ
      SELECT id INTO _sup FROM public.suppliers WHERE norm_name(name) = norm_name(coalesce(n.emitente_nome, '')) LIMIT 1;
      IF _sup IS NOT NULL THEN
        UPDATE public.suppliers SET tax_id = n.emitente_cnpj, updated_at = now() WHERE id = _sup AND nullif(regexp_replace(coalesce(tax_id, ''), '\D', '', 'g'), '') IS NULL;
      END IF;
    END IF;
    IF _sup IS NULL THEN
      INSERT INTO public.suppliers (name, trade_name, tax_id, city, uf, notes, created_by)
      VALUES (coalesce(n.emitente_nome, 'Fornecedor ' || n.emitente_cnpj), nullif(n.emitente->>'nome_fantasia', ''), n.emitente_cnpj,
              nullif(n.emitente->>'cidade', ''), nullif(upper(left(coalesce(n.emitente->>'uf', ''), 2)), ''),
              'Criado pela NF-e ' || coalesce(n.numero, '') || ' (pedido de compra).', auth.uid())
      RETURNING id INTO _sup;
    END IF;
    UPDATE public.nfe_recebidas SET supplier_id = _sup WHERE id = n.id;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'variant_id', sg->>'variant_id',
      'descricao', coalesce(sg->>'produto', it->>'descricao'),
      'quantidade', greatest(round(coalesce((it->>'quantidade')::numeric, 1))::int, 1),
      'custo_unit_cents', CASE WHEN sg IS NOT NULL THEN (SELECT pr.cost_price_cents FROM public.products pr WHERE pr.id = (sg->>'product_id')::uuid) END,
      'nfe_item', it->>'numero', 'nfe_codigo', it->>'codigo', 'nfe_descricao', it->>'descricao', 'nfe_ean', it->>'ean', 'nfe_ncm', it->>'ncm',
      'nfe_unidade', it->>'unidade', 'nfe_quantidade', it->>'quantidade', 'nfe_valor_unit_cents', round(coalesce((it->>'valor_unitario')::numeric, 0) * 100))
      ORDER BY (it->>'numero')::int), '[]'::jsonb)
    INTO itens
    FROM jsonb_array_elements(n.itens) it
    CROSS JOIN LATERAL (SELECT public.nfe_item_sugestao(n.emitente_cnpj, it->>'codigo', it->>'ean') sg) s;
  IF jsonb_array_length(itens) = 0 THEN RAISE EXCEPTION 'A nota não tem itens.' USING errcode = '23514'; END IF;
  _ped := public.pedido_compra_salvar(jsonb_build_object('supplier_id', _sup, 'observacao', 'Da NF-e ' || coalesce(n.numero, '') || ' de ' || coalesce(n.emitente_nome, ''), 'itens', itens));
  _pid := (_ped->>'id')::uuid;
  UPDATE public.pedidos_compra SET nfe_id = n.id WHERE id = _pid;
  UPDATE public.nfe_recebidas SET pedido_id = _pid, status = 'em_pedido', updated_at = now() WHERE id = n.id;
  RETURN public.pedido_compra_detalhe(_pid);
END $$;

-- Liga uma nota a um pedido já existente (pedido feito antes da mercadoria chegar).
CREATE OR REPLACE FUNCTION public.pedido_compra_ligar_nota(_pedido uuid, _nfe uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.pedidos_compra%rowtype; n public.nfe_recebidas%rowtype;
BEGIN
  PERFORM public.compras_exigir('operar');
  SELECT * INTO p FROM public.pedidos_compra WHERE id = _pedido FOR UPDATE;
  SELECT * INTO n FROM public.nfe_recebidas WHERE id = _nfe FOR UPDATE;
  IF p.id IS NULL OR n.id IS NULL THEN RAISE EXCEPTION 'Pedido ou nota não encontrado.' USING errcode = 'P0002'; END IF;
  IF p.status IN ('concluido', 'cancelado') THEN RAISE EXCEPTION 'Pedido já está %.', p.status USING errcode = '23514'; END IF;
  IF p.nfe_id IS NOT NULL AND p.nfe_id <> n.id THEN RAISE EXCEPTION 'Este pedido já tem outra nota.' USING errcode = '23514'; END IF;
  IF n.pedido_id IS NOT NULL AND n.pedido_id <> p.id AND EXISTS (SELECT 1 FROM public.pedidos_compra WHERE id = n.pedido_id AND status <> 'cancelado') THEN
    RAISE EXCEPTION 'Esta nota já está em outro pedido.' USING errcode = '23514';
  END IF;
  UPDATE public.pedidos_compra SET nfe_id = n.id, supplier_id = coalesce(supplier_id, n.supplier_id), updated_at = now() WHERE id = p.id;
  UPDATE public.nfe_recebidas SET pedido_id = p.id, status = 'em_pedido', updated_at = now() WHERE id = n.id;
  RETURN public.pedido_compra_detalhe(p.id);
END $$;

-- Rascunho → aguardando chegada.
CREATE OR REPLACE FUNCTION public.pedido_compra_confirmar(_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.pedidos_compra%rowtype;
BEGIN
  PERFORM public.compras_exigir('operar');
  SELECT * INTO p FROM public.pedidos_compra WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING errcode = 'P0002'; END IF;
  IF p.status <> 'rascunho' THEN RETURN public.pedido_compra_detalhe(_id); END IF;
  IF p.supplier_id IS NULL THEN RAISE EXCEPTION 'Escolha o fornecedor.' USING errcode = '23514'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedido_compra_itens WHERE pedido_id = _id AND ativo) THEN RAISE EXCEPTION 'O pedido não tem itens.' USING errcode = '23514'; END IF;
  UPDATE public.pedidos_compra SET status = 'aguardando', confirmado_em = now(), confirmado_por = auth.uid(), updated_at = now() WHERE id = _id;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'compras.pedido.confirmar', 'pedidos_compra', _id::text, '{}'::jsonb);
  RETURN public.pedido_compra_detalhe(_id);
END $$;

-- Cria um produto novo a partir de um item do pedido e já vincula (rascunho de catálogo, revisão pendente).
-- _p: {nome, categoria_id?, preco_cents?, referencia_fornecedor?}
CREATE OR REPLACE FUNCTION public.pedido_compra_item_novo_produto(_item uuid, _p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE i public.pedido_compra_itens%rowtype; p public.pedidos_compra%rowtype; _nome text := btrim(coalesce(_p->>'nome', '')); _prod uuid; _var uuid; _slug text;
BEGIN
  PERFORM public.compras_exigir('operar');
  PERFORM public.compras_exigir('produto');
  SELECT * INTO i FROM public.pedido_compra_itens WHERE id = _item AND ativo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item não encontrado.' USING errcode = 'P0002'; END IF;
  SELECT * INTO p FROM public.pedidos_compra WHERE id = i.pedido_id;
  IF p.status IN ('concluido', 'cancelado') THEN RAISE EXCEPTION 'Pedido já está %.', p.status USING errcode = '23514'; END IF;
  IF i.qtd_recebida > 0 THEN RAISE EXCEPTION 'Este item já entrou no estoque.' USING errcode = '23514'; END IF;
  IF length(_nome) < 3 THEN RAISE EXCEPTION 'Informe o nome do produto.' USING errcode = '23514'; END IF;
  IF nullif(_p->>'categoria_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories WHERE id = (_p->>'categoria_id')::uuid) THEN
    RAISE EXCEPTION 'Categoria não encontrada.' USING errcode = 'P0002';
  END IF;
  _slug := trim(both '-' from lower(regexp_replace(translate(_nome, 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç', 'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc'), '[^a-zA-Z0-9]+', '-', 'g')));
  _slug := left(coalesce(nullif(_slug, ''), 'produto'), 60) || '-' || left(replace(gen_random_uuid()::text, '-', ''), 6);
  INSERT INTO public.products (name, slug, status, category_id, price_cents, supplier_id, supplier_reference, requires_catalog_review, created_by)
  VALUES (_nome, _slug, 'rascunho', nullif(_p->>'categoria_id', '')::uuid, nullif(_p->>'preco_cents', '')::integer, p.supplier_id,
          nullif(upper(btrim(coalesce(_p->>'referencia_fornecedor', i.nfe_codigo, ''))), ''), true, auth.uid())
  RETURNING id INTO _prod;
  SELECT id INTO _var FROM public.product_variants WHERE product_id = _prod ORDER BY is_default DESC, position LIMIT 1;
  UPDATE public.pedido_compra_itens SET variant_id = _var, descricao = _nome, updated_at = now() WHERE id = _item;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'compras.pedido.produto_novo', 'products', _prod::text, jsonb_build_object('pedido', public.pedido_compra_codigo(p.numero), 'item', _item));
  RETURN public.pedido_compra_detalhe(p.id);
END $$;

-- Confere a chegada: dá entrada no estoque (entrada/compra) e grava o custo real (custo médio ponderado).
-- _itens: [{item_id, quantidade, custo_unit_cents?}] · _concluir: encerra o pedido mesmo com faltas.
CREATE OR REPLACE FUNCTION public.pedido_compra_receber(_pedido uuid, _local uuid, _itens jsonb, _chave uuid, _nota text DEFAULT NULL, _concluir boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.pedidos_compra%rowtype; it jsonb; i public.pedido_compra_itens%rowtype; pv record; q integer; c integer; cod text; mov uuid;
        comp uuid; log jsonb := '[]'::jsonb; pecas integer := 0; valor bigint := 0; _hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
        _nf text; situacao text; _emit text;
BEGIN
  PERFORM public.compras_exigir('receber');
  IF _chave IS NULL THEN RAISE EXCEPTION 'Chave do recebimento ausente.' USING errcode = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('pedido_compra:' || _pedido::text, 0));
  IF EXISTS (SELECT 1 FROM public.pedido_compra_recebimentos WHERE id = _chave) THEN
    RETURN public.pedido_compra_detalhe(_pedido);                              -- mesmo clique repetido: nada novo
  END IF;
  SELECT * INTO p FROM public.pedidos_compra WHERE id = _pedido FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING errcode = 'P0002'; END IF;
  IF p.status IN ('concluido', 'cancelado') THEN RAISE EXCEPTION 'Pedido % já está %.', public.pedido_compra_codigo(p.numero), p.status USING errcode = '23514'; END IF;
  IF p.supplier_id IS NULL THEN RAISE EXCEPTION 'Escolha o fornecedor antes de receber.' USING errcode = '23514'; END IF;
  _local := coalesce(_local, p.local_id);
  IF _local IS NULL OR NOT EXISTS (SELECT 1 FROM public.locations WHERE id = _local AND is_active) THEN
    RAISE EXCEPTION 'Escolha o local onde as peças entram.' USING errcode = '23514';
  END IF;
  cod := public.pedido_compra_codigo(p.numero);
  SELECT n.numero, n.emitente_cnpj INTO _nf, _emit FROM public.nfe_recebidas n WHERE n.id = p.nfe_id;
  _nf := coalesce(nullif(btrim(coalesce(_nota, '')), ''), CASE WHEN _nf IS NOT NULL THEN 'NF ' || _nf END);
  IF p.status = 'rascunho' THEN
    UPDATE public.pedidos_compra SET status = 'aguardando', confirmado_em = now(), confirmado_por = auth.uid() WHERE id = p.id;
  END IF;

  FOR it IN SELECT * FROM jsonb_array_elements(coalesce(_itens, '[]'::jsonb)) LOOP
    q := coalesce(nullif(it->>'quantidade', '')::integer, 0);
    IF q < 0 THEN RAISE EXCEPTION 'Quantidade não pode ser negativa.' USING errcode = '23514'; END IF;
    CONTINUE WHEN q = 0;
    SELECT * INTO i FROM public.pedido_compra_itens WHERE id = (it->>'item_id')::uuid AND pedido_id = p.id AND ativo FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Item não pertence a este pedido.' USING errcode = '23514'; END IF;
    IF i.variant_id IS NULL THEN RAISE EXCEPTION '"%": vincule a um produto do estoque ou crie um produto novo antes de receber.', i.descricao USING errcode = '23514'; END IF;
    c := coalesce(nullif(it->>'custo_unit_cents', '')::integer, i.custo_unit_cents);
    IF coalesce(c, 0) <= 0 THEN RAISE EXCEPTION '"%": informe o custo real unitário.', i.descricao USING errcode = '23514'; END IF;
    IF i.qtd_recebida + q > i.quantidade * 3 + 10 THEN RAISE EXCEPTION '"%": recebimento muito acima do pedido (% de %). Corrija a quantidade do pedido.', i.descricao, i.qtd_recebida + q, i.quantidade USING errcode = '23514'; END IF;
    SELECT pv2.product_id, pr.name INTO pv FROM public.product_variants pv2 JOIN public.products pr ON pr.id = pv2.product_id WHERE pv2.id = i.variant_id;

    -- custo primeiro: na 1ª compra o motor conta as peças que JÁ estavam no estoque pelo custo antigo (antes da entrada)
    comp := (md5(_chave::text || ':' || i.id::text))::uuid;
    PERFORM public.produto_compra_registrar(pv.product_id, p.supplier_id, _hoje, q, c, coalesce(_nf, cod), 'Pedido de compra ' || cod, comp);
    mov := public.register_stock_movement('entrada'::stock_move_kind, i.variant_id, q, NULL, _local, 'compra', c, cod,
             left('Pedido de compra ' || cod || coalesce(' · ' || _nf, ''), 500), 'pedido_compra:' || _chave::text || ':' || i.id::text);

    UPDATE public.pedido_compra_itens SET qtd_recebida = qtd_recebida + q, custo_unit_cents = c, updated_at = now() WHERE id = i.id;
    IF _emit IS NOT NULL AND nullif(btrim(coalesce(i.nfe_codigo, '')), '') IS NOT NULL THEN
      INSERT INTO public.nfe_item_vinculos (emitente_cnpj, codigo, variant_id, descricao, atualizado_por)
      VALUES (_emit, upper(btrim(i.nfe_codigo)), i.variant_id, i.nfe_descricao, auth.uid())
      ON CONFLICT (emitente_cnpj, codigo) DO UPDATE SET variant_id = excluded.variant_id, descricao = excluded.descricao,
        usos = nfe_item_vinculos.usos + 1, atualizado_por = excluded.atualizado_por, atualizado_em = now();
    END IF;
    pecas := pecas + q; valor := valor + q::bigint * c;
    log := log || jsonb_build_object('item_id', i.id, 'variant_id', i.variant_id, 'quantidade', q, 'custo_unit_cents', c, 'movimento_id', mov, 'compra_id', comp);
  END LOOP;

  IF pecas = 0 AND NOT _concluir THEN RAISE EXCEPTION 'Informe a quantidade que chegou em pelo menos um item.' USING errcode = '23514'; END IF;
  IF pecas > 0 THEN
    INSERT INTO public.pedido_compra_recebimentos (id, pedido_id, local_id, nota, itens, pecas, valor_cents, por)
    VALUES (_chave, p.id, _local, _nf, log, pecas, valor, auth.uid());
  END IF;
  situacao := public.pedido_compra_situacao_sync(p.id);
  IF _concluir AND situacao <> 'concluido' THEN
    IF NOT EXISTS (SELECT 1 FROM public.pedido_compra_itens WHERE pedido_id = p.id AND ativo AND qtd_recebida > 0) THEN
      RAISE EXCEPTION 'Nada chegou: para desistir do pedido, use Cancelar.' USING errcode = '23514';
    END IF;
    UPDATE public.pedidos_compra SET status = 'concluido', concluido_em = now(), concluido_por = auth.uid(), concluido_com_faltas = true, updated_at = now() WHERE id = p.id;
    UPDATE public.nfe_recebidas SET status = 'concluida', updated_at = now() WHERE pedido_id = p.id;
  END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'compras.pedido.receber', 'pedidos_compra', p.id::text,
          jsonb_build_object('codigo', cod, 'recebimento', _chave, 'pecas', pecas, 'valor_cents', valor, 'local', _local, 'concluir', _concluir));
  RETURN public.pedido_compra_detalhe(p.id);
END $$;

CREATE OR REPLACE FUNCTION public.pedido_compra_cancelar(_id uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.pedidos_compra%rowtype; m text := btrim(coalesce(_motivo, ''));
BEGIN
  PERFORM public.compras_exigir('operar');
  SELECT * INTO p FROM public.pedidos_compra WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING errcode = 'P0002'; END IF;
  IF p.status IN ('concluido', 'cancelado') THEN RAISE EXCEPTION 'Pedido já está %.', p.status USING errcode = '23514'; END IF;
  IF EXISTS (SELECT 1 FROM public.pedido_compra_itens WHERE pedido_id = _id AND ativo AND qtd_recebida > 0) THEN
    RAISE EXCEPTION 'Já entraram peças deste pedido: use "Concluir com faltas".' USING errcode = '23514';
  END IF;
  IF length(m) < 3 THEN RAISE EXCEPTION 'Escreva o motivo do cancelamento.' USING errcode = '23514'; END IF;
  UPDATE public.pedidos_compra SET status = 'cancelado', cancelado_em = now(), cancelado_por = auth.uid(), cancelado_motivo = m, updated_at = now() WHERE id = _id;
  UPDATE public.nfe_recebidas SET pedido_id = NULL, status = CASE WHEN completa THEN 'nova' ELSE 'aguardando_xml' END, updated_at = now() WHERE pedido_id = _id;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'compras.pedido.cancelar', 'pedidos_compra', _id::text, jsonb_build_object('motivo', m));
  RETURN public.pedido_compra_detalhe(_id);
END $$;

-- ─────────────── PRODUTOS EM ESTOQUE ───────────────
CREATE OR REPLACE FUNCTION public.estoque_produtos_lista(_busca text DEFAULT NULL, _categoria uuid DEFAULT NULL, _filtro text DEFAULT 'todos', _limite integer DEFAULT 300)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(coalesce(_busca, '')), ''); custo boolean; res jsonb; tot jsonb;
BEGIN
  PERFORM public.compras_exigir('ver');
  custo := public.has_capability(auth.uid(), 'stock.cost.view');
  WITH base AS (
    SELECT p.id, p.name, p.status::text status, p.reference_code, p.supplier_reference, p.price_cents, p.cost_price_cents, p.requires_catalog_review,
           c.name categoria, s.name fornecedor,
           coalesce((SELECT sum(b2.quantity) FROM public.product_variants v JOIN public.stock_balances b2 ON b2.variant_id = v.id WHERE v.product_id = p.id), 0)::int saldo,
           (SELECT max(pc.data_compra) FROM public.produto_compras pc WHERE pc.product_id = p.id AND pc.tipo = 'compra' AND pc.estornada_em IS NULL) ultima_compra,
           (SELECT coalesce(sum(i.quantidade - i.qtd_recebida), 0) FROM public.pedido_compra_itens i JOIN public.pedidos_compra pc ON pc.id = i.pedido_id
              JOIN public.product_variants v ON v.id = i.variant_id
             WHERE v.product_id = p.id AND i.ativo AND pc.status IN ('aguardando', 'parcial') AND i.quantidade > i.qtd_recebida)::int a_caminho,
           (SELECT v.id FROM public.product_variants v WHERE v.product_id = p.id ORDER BY v.is_default DESC, v.position LIMIT 1) variant_id
      FROM public.products p LEFT JOIN public.categories c ON c.id = p.category_id LEFT JOIN public.suppliers s ON s.id = p.supplier_id
     WHERE NOT ('demo-video' = ANY (coalesce(p.tags, '{}'::text[])))
       AND (_categoria IS NULL OR p.category_id = _categoria OR p.subcategory_id = _categoria)
       AND (b IS NULL OR p.name ILIKE '%' || b || '%' OR coalesce(p.reference_code, '') ILIKE '%' || b || '%' OR coalesce(p.supplier_reference, '') ILIKE '%' || b || '%'
            OR coalesce(p.internal_code, '') ILIKE '%' || b || '%' OR EXISTS (SELECT 1 FROM public.product_variants v WHERE v.product_id = p.id AND (v.barcode = b OR coalesce(v.reference_code, '') ILIKE '%' || b || '%'))))
  SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', name, 'status', status, 'referencia', reference_code, 'ref_fornecedor', supplier_reference,
             'categoria', categoria, 'fornecedor', fornecedor, 'saldo', saldo, 'a_caminho', a_caminho, 'preco_cents', price_cents,
             'custo_cents', CASE WHEN custo THEN cost_price_cents END, 'ultima_compra', ultima_compra, 'revisar', requires_catalog_review, 'variant_id', variant_id)
             ORDER BY name), '[]'::jsonb)
            FROM (SELECT * FROM base WHERE coalesce(_filtro, 'todos') = 'todos' OR (_filtro = 'com_saldo' AND saldo > 0) OR (_filtro = 'zerados' AND saldo <= 0)
                     OR (_filtro = 'a_caminho' AND a_caminho > 0) OR (_filtro = 'revisar' AND requires_catalog_review)
                   ORDER BY name LIMIT least(greatest(coalesce(_limite, 300), 1), 2000)) x),
         (SELECT jsonb_build_object('produtos', count(*), 'com_saldo', count(*) FILTER (WHERE saldo > 0), 'zerados', count(*) FILTER (WHERE saldo <= 0),
             'a_caminho', count(*) FILTER (WHERE a_caminho > 0), 'revisar', count(*) FILTER (WHERE requires_catalog_review), 'pecas', coalesce(sum(greatest(saldo, 0)), 0),
             'valor_custo_cents', CASE WHEN custo THEN coalesce(sum(greatest(saldo, 0)::bigint * coalesce(cost_price_cents, 0)), 0) END) FROM base)
    INTO res, tot;
  RETURN jsonb_build_object('linhas', res, 'totais', tot, 've_custo', custo);
END $$;

-- ─────────────── PERMISSÕES ───────────────
REVOKE ALL ON FUNCTION public.pedido_compra_codigo(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pedido_compra_codigo(integer) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.compras_exigir(text), public.nfe_item_sugestao(text, text, text), public.pedido_compra_situacao_sync(uuid),
  public.nfe_cnpj_lardan() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compras_exigir(text), public.nfe_item_sugestao(text, text, text), public.pedido_compra_situacao_sync(uuid),
  public.nfe_cnpj_lardan() TO service_role;

-- só o servidor (service_role) grava notas, manifestações e encerra a sincronização
REVOKE ALL ON FUNCTION public.nfe_recebida_gravar(jsonb), public.nfe_manifestacao_registrar(jsonb), public.nfe_sync_encerrar(jsonb),
  public.nfe_aguardando_xml(integer), public.nfe_chaves_completas(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nfe_recebida_gravar(jsonb), public.nfe_manifestacao_registrar(jsonb), public.nfe_sync_encerrar(jsonb),
  public.nfe_aguardando_xml(integer), public.nfe_chaves_completas(text[]) TO service_role;

REVOKE ALL ON FUNCTION public.nfe_pode_sincronizar(), public.nfe_sync_abrir(), public.nfe_recebidas_lista(date, date, text, text),
  public.nfe_recebida_detalhe(uuid), public.nfe_recebida_xml(uuid), public.nfe_recebida_ignorar(uuid, text), public.nfe_recebida_reativar(uuid),
  public.pedido_compra_detalhe(uuid), public.pedidos_compra_lista(text, text), public.pedido_compra_salvar(jsonb), public.pedido_compra_da_nota(uuid),
  public.pedido_compra_ligar_nota(uuid, uuid), public.pedido_compra_confirmar(uuid), public.pedido_compra_item_novo_produto(uuid, jsonb),
  public.pedido_compra_receber(uuid, uuid, jsonb, uuid, text, boolean), public.pedido_compra_cancelar(uuid, text),
  public.estoque_produtos_lista(text, uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nfe_pode_sincronizar(), public.nfe_sync_abrir(), public.nfe_recebidas_lista(date, date, text, text),
  public.nfe_recebida_detalhe(uuid), public.nfe_recebida_xml(uuid), public.nfe_recebida_ignorar(uuid, text), public.nfe_recebida_reativar(uuid),
  public.pedido_compra_detalhe(uuid), public.pedidos_compra_lista(text, text), public.pedido_compra_salvar(jsonb), public.pedido_compra_da_nota(uuid),
  public.pedido_compra_ligar_nota(uuid, uuid), public.pedido_compra_confirmar(uuid), public.pedido_compra_item_novo_produto(uuid, jsonb),
  public.pedido_compra_receber(uuid, uuid, jsonb, uuid, text, boolean), public.pedido_compra_cancelar(uuid, text),
  public.estoque_produtos_lista(text, uuid, text, integer) TO authenticated, service_role;