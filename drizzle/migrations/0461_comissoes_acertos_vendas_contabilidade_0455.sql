-- 0455 — Central de Comissões (Comissões · Acertos · Vendas) e Contabilidade (Diego, 03/12/2026).
--
-- O CORAÇÃO: todo acerto de maleta é uma VENDA da Lardan. A venda tem o código da maleta: MAL-00738 → VEN-00738
-- (se a mesma maleta voltar a rodar, o 2º ciclo vira VEN-00738-2). Nada novo é gravado: a venda É o acerto
-- (kit_pre_baixas) — vendido, comissão, o que as clientes já pagaram no Asaas, Pix adiantado, o título e as notas.
--
--   • Comissões: a comissão de cada consultora sai do acerto (fica com ela no acerto: ela paga o líquido).
--     "Paga" = acerto quitado; "a liberar" = acerto fechado com saldo em aberto. A conta "COMISSÃO CONSULTORAS"
--     do Conta Azul deixa de ser fonte: a comissão vem daqui, por consultora, por remessa e por mês.
--   • Acertos: o resultado de cada acerto — quanto em dinheiro, cheque (em custódia e compensado), Pix, cartão,
--     boleto, app (clientes que pagaram à Lardan) e Pix adiantado — quem bipou, quem fechou, quem recebeu.
--   • Vendas: VEN-xxxxx com itens, NF de venda (1/3 do varejo, regra fiscal 0118) e situação do pagamento.
--     O histórico do SmallData aparece junto (fonte "SmallData", sem comissão, que lá não existia).
--   • Contabilidade: todas as notas (remessa 5917/6917, devolução 1918/2918, venda 5114/6114, perda 5927/6949)
--     do Cloud e as do SmallData, com XML/DANFE, totais por operação, CFOP e mês, e o pacote do contador.
-- Só leitura. Exige o Financeiro (finance.view ou finance.dashboard.view). Roda duas vezes sem erro.

-- ─────────────── código da venda ───────────────
CREATE OR REPLACE FUNCTION public.venda_codigo(_kit_code text, _cycle_no integer)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _kit_code IS NULL THEN NULL
              ELSE regexp_replace(_kit_code, '^MAL-', 'VEN-') || CASE WHEN coalesce(_cycle_no, 1) > 1 THEN '-' || _cycle_no ELSE '' END END
$$;

-- Forma de cada recebimento de uma parcela de acerto (dinheiro, cheque, pix, cartao, boleto, asaas, outro).
-- Cheque = baixa na conta onde o cheque foi depositado, com o valor do cheque (a liberação do depósito conciliada).
CREATE OR REPLACE FUNCTION public.acerto_forma_recebimento(_settlement uuid, _installment uuid, _valor bigint)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN s.idempotency_key LIKE 'acerto-dinheiro:%' OR s.referencia = 'ACERTO-DINHEIRO' OR EXISTS (SELECT 1 FROM rep_recibos r WHERE r.settlement_id = s.id) THEN 'dinheiro'
    WHEN s.idempotency_key LIKE 'asaas:%' THEN coalesce((
      SELECT CASE ch.billing_type WHEN 'PIX' THEN 'pix' WHEN 'CREDIT_CARD' THEN 'cartao' WHEN 'BOLETO' THEN 'boleto' ELSE 'asaas' END
        FROM asaas_charges ch WHERE ch.installment_id = _installment AND position(ch.external_id IN s.idempotency_key) > 0 LIMIT 1), 'asaas')
    WHEN EXISTS (SELECT 1 FROM fin_cheques q WHERE q.installment_id = _installment AND q.status IN ('compensado', 'depositado')
                  AND q.valor_cents = abs(_valor) AND q.deposito_account_id = s.financial_account_id) THEN 'cheque'
    ELSE 'outro' END
  FROM financial_settlements s WHERE s.id = _settlement
$$;
REVOKE ALL ON FUNCTION public.acerto_forma_recebimento(uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;

-- ─────────────── base: uma linha por venda (maleta acertada) ───────────────
CREATE OR REPLACE FUNCTION public.vendas_base(_de date, _ate date)
RETURNS TABLE(pre_baixa_id uuid, cycle_id uuid, venda text, maleta text, data date, status text, situacao text,
              party_id uuid, consultora text, codigo text, praca text, representante text, remessa integer, remessa_id uuid,
              pecas_vendidas integer, vendido_cents bigint, comissao_pct numeric, comissao_cents bigint, liquido_cents bigint,
              app_asaas_cents bigint, adiantado_cents bigint, a_pagar_cents bigint, installment_id uuid, grupo_id uuid,
              origem text, bipado_por text, fechado_por text, conferido_por text, fechada_em timestamptz, conferida_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id, c.id, public.venda_codigo(k.code, c.cycle_no), k.code,
         (p.fechada_em AT TIME ZONE 'America/Sao_Paulo')::date, p.status, public.pre_baixa_situacao(p),
         c.consultora_party_id, pa.display_name, pa.code, pr.nome, rp.display_name, rm.numero, rm.id,
         coalesce((SELECT sum(i.qtd_vendida) FROM kit_pre_baixa_itens i WHERE i.pre_baixa_id = p.id), 0)::int,
         coalesce(p.vendido_final_cents, p.total_vendido_cents, 0)::bigint, p.comissao_pct,
         coalesce(public.pre_baixa_comissao_final(p), 0)::bigint,
         (coalesce(p.vendido_final_cents, p.total_vendido_cents, 0) - coalesce(public.pre_baixa_comissao_final(p), 0))::bigint,
         coalesce(p.recebido_lardan_cents, 0)::bigint, coalesce(p.adiantado_cents, 0)::bigint,
         coalesce(p.valor_final_cents, p.valor_pagar_cents, 0)::bigint, p.installment_id, p.grupo_id, p.origem,
         (SELECT display_name FROM parties WHERE id = (SELECT party_id FROM profiles WHERE id = p.campo_por)),
         (SELECT display_name FROM parties WHERE id = (SELECT party_id FROM profiles WHERE id = p.fechada_por)),
         (SELECT display_name FROM parties WHERE id = (SELECT party_id FROM profiles WHERE id = p.conferida_por)),
         p.fechada_em, p.conferida_em
    FROM kit_pre_baixas p JOIN kit_cycles c ON c.id = p.cycle_id JOIN kits k ON k.id = c.kit_id
    JOIN parties pa ON pa.id = c.consultora_party_id
    LEFT JOIN remessas rm ON rm.id = c.remessa_id
    LEFT JOIN consultant_profiles cp ON cp.party_id = c.consultora_party_id
    LEFT JOIN cob_pracas pr ON pr.id = coalesce(rm.praca_id, cp.praca_id)
    LEFT JOIN parties rp ON rp.id = coalesce(rm.representante_party_id, cp.representative_party_id)
   WHERE p.status NOT IN ('aberta', 'cancelada') AND p.fechada_em IS NOT NULL
     AND (p.fechada_em AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN _de AND _ate
$$;
REVOKE ALL ON FUNCTION public.vendas_base(date, date) FROM PUBLIC, anon, authenticated;

-- ─────────────── VENDAS ───────────────
CREATE OR REPLACE FUNCTION public.vendas_lista(_de date, _ate date, _remessa integer DEFAULT NULL, _busca text DEFAULT NULL,
  _fonte text DEFAULT 'todas', _situacao text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(_busca), ''); res jsonb; tot jsonb;
BEGIN
  PERFORM public.rel_exigir();
  IF _de IS NULL OR _ate IS NULL OR _de > _ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  WITH cloud AS (
    SELECT 'cloud'::text fonte, v.venda, v.maleta, v.cycle_id::text cycle_id, v.pre_baixa_id::text pre_baixa_id, v.data, v.situacao,
           v.consultora, v.codigo, v.praca, v.representante, v.remessa, v.pecas_vendidas, v.vendido_cents, v.comissao_pct,
           v.comissao_cents, v.liquido_cents, v.app_asaas_cents, v.adiantado_cents, v.a_pagar_cents,
           CASE WHEN v.installment_id IS NULL THEN 0 ELSE public.fin_installment_saldo(v.installment_id) END saldo_cents,
           -- valor fiscal = 1/3 do varejo de cada peça vendida, arredondado por peça (igual à NF: nfe.ts valorFiscalUnitario)
           (SELECT coalesce(sum(i.qtd_vendida * round(i.preco_cents / 3.0)), 0) FROM kit_pre_baixa_itens i WHERE i.pre_baixa_id = v.pre_baixa_id)::bigint valor_fiscal_cents,
           (SELECT jsonb_build_object('numero', f.numero, 'serie', f.serie, 'status', f.status, 'ambiente', f.ambiente, 'ref', f.ref, 'chave', f.chave_nfe)
              FROM fiscal_focus_envios f WHERE f.cycle_id = v.cycle_id AND f.operacao = 'venda' AND NOT f.teste
             ORDER BY (f.status = 'autorizado') DESC, f.created_at DESC LIMIT 1) nf
      FROM public.vendas_base(_de, _ate) v
     WHERE (_remessa IS NULL OR v.remessa = _remessa)
       AND (b IS NULL OR v.consultora ILIKE '%' || b || '%' OR coalesce(v.codigo, '') ILIKE b || '%' OR v.venda ILIKE '%' || b || '%' OR v.maleta ILIKE '%' || b || '%')),
  sd AS (
    SELECT 'smalldata'::text, 'SD-' || m.remessa || '-' || m.codcli || '-' || m.kit, NULL::text, NULL::text, NULL::text, m.fechamento,
           'encerrada'::text, coalesce(pp.display_name, lc.nome), coalesce(pp.code, m.codcli::text), lp.nome, lr.nome, m.remessa,
           coalesce(m.pecas_vendidas, 0), coalesce(m.valor_venda_cents, 0)::bigint, NULL::numeric, NULL::bigint, NULL::bigint,
           NULL::bigint, NULL::bigint, coalesce(m.valor_venda_cents, 0)::bigint, NULL::bigint,
           (SELECT coalesce(sum(n.valor_cents), 0) FROM legado_notas n WHERE n.remessa = m.remessa AND n.codcli = m.codcli AND n.kit = m.kit AND n.operacao = 'venda')::bigint,
           (SELECT jsonb_build_object('numero', n.numero, 'serie', n.serie, 'status', coalesce(n.situacao, 'autorizado'), 'ambiente', 'smalldata', 'chave', n.chave)
              FROM legado_notas n WHERE n.remessa = m.remessa AND n.codcli = m.codcli AND n.kit = m.kit AND n.operacao = 'venda' ORDER BY n.emitida_em DESC LIMIT 1)
      FROM legado_maletas m JOIN legado_remessas r ON r.numero = m.remessa
      LEFT JOIN legado_consultoras lc ON lc.codcli = m.codcli
      LEFT JOIN parties pp ON pp.id = lc.party_id
      LEFT JOIN legado_pracas lp ON lp.codigo = r.praca
      LEFT JOIN legado_representantes lr ON lr.codigo = r.representante
     WHERE _fonte IN ('todas', 'smalldata') AND m.tipo = 'remessa' AND m.fechamento BETWEEN _de AND _ate AND m.pecas_enviadas > 0
       AND NOT coalesce(lc.interna, false)
       AND NOT EXISTS (SELECT 1 FROM remessas rr JOIN kit_cycles k ON k.remessa_id = rr.id AND k.status <> 'cancelada' WHERE rr.numero = m.remessa)
       AND (_remessa IS NULL OR m.remessa = _remessa)
       AND (b IS NULL OR coalesce(pp.display_name, lc.nome, '') ILIKE '%' || b || '%' OR m.codcli::text = b OR coalesce(pp.code, '') ILIKE b || '%')),
  todas AS (SELECT * FROM cloud WHERE _fonte IN ('todas', 'cloud') UNION ALL SELECT * FROM sd),
  f AS (SELECT * FROM todas WHERE _situacao IS NULL OR _situacao = '' OR situacao = _situacao
          OR (_situacao = 'a_receber' AND saldo_cents > 0) OR (_situacao = 'quitada' AND coalesce(saldo_cents, 0) <= 0))
  SELECT (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.data DESC, x.venda), '[]'::jsonb) FROM (SELECT * FROM f ORDER BY data DESC LIMIT 2000) x),
         (SELECT jsonb_build_object('vendas', count(*), 'vendido_cents', coalesce(sum(vendido_cents), 0),
                   'comissao_cents', coalesce(sum(comissao_cents), 0), 'liquido_cents', coalesce(sum(liquido_cents), 0),
                   'app_asaas_cents', coalesce(sum(app_asaas_cents), 0), 'a_pagar_cents', coalesce(sum(a_pagar_cents), 0),
                   'saldo_cents', coalesce(sum(saldo_cents), 0), 'valor_fiscal_cents', coalesce(sum(valor_fiscal_cents), 0),
                   'pecas', coalesce(sum(pecas_vendidas), 0),
                   'cloud', count(*) FILTER (WHERE fonte = 'cloud'), 'smalldata', count(*) FILTER (WHERE fonte = 'smalldata'),
                   'sem_nf', count(*) FILTER (WHERE fonte = 'cloud' AND (nf IS NULL OR nf->>'status' <> 'autorizado'))) FROM f)
    INTO res, tot;
  RETURN jsonb_build_object('linhas', res, 'totais', tot);
END $$;
REVOKE ALL ON FUNCTION public.vendas_lista(date, date, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendas_lista(date, date, integer, text, text, text) TO authenticated;

-- Detalhe de uma venda VEN: itens, valores, recebimentos, notas e quem fez o quê
CREATE OR REPLACE FUNCTION public.venda_detalhe(_pre_baixa uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p kit_pre_baixas; v record; res jsonb;
BEGIN
  PERFORM public.rel_exigir();
  SELECT * INTO p FROM kit_pre_baixas WHERE id = _pre_baixa;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Venda não encontrada.'; END IF;
  SELECT * INTO v FROM public.vendas_base('1900-01-01', '2999-12-31') vb WHERE vb.pre_baixa_id = _pre_baixa;
  RETURN jsonb_build_object(
    'venda', to_jsonb(v),
    'itens', coalesce((SELECT jsonb_agg(jsonb_build_object('produto', pr.name, 'variante', pv.label, 'referencia', coalesce(pr.reference_code, pv.sku),
               'qtd', i.qtd_vendida, 'enviada', i.qtd_enviada, 'app', i.qtd_app, 'preco_cents', i.preco_cents,
               'total_cents', i.qtd_vendida::bigint * i.preco_cents, 'fiscal_unit_cents', round(i.preco_cents / 3.0)::bigint,
               'fiscal_total_cents', (i.qtd_vendida * round(i.preco_cents / 3.0))::bigint) ORDER BY pr.name)
             FROM kit_pre_baixa_itens i JOIN product_variants pv ON pv.id = i.variant_id JOIN products pr ON pr.id = pv.product_id
            WHERE i.pre_baixa_id = p.id AND i.qtd_vendida > 0), '[]'::jsonb),
    'recebimentos', CASE WHEN p.installment_id IS NULL THEN '[]'::jsonb ELSE coalesce((
             SELECT jsonb_agg(jsonb_build_object('data', s.data, 'valor_cents', CASE WHEN s.is_reversal THEN -abs(al.valor_cents) ELSE al.valor_cents END,
                      'forma', public.acerto_forma_recebimento(s.id, p.installment_id, al.valor_cents), 'conta', fa.nome,
                      'por', (SELECT display_name FROM parties WHERE id = (SELECT party_id FROM profiles WHERE id = coalesce((SELECT r.recebido_por FROM rep_recibos r WHERE r.settlement_id = s.id LIMIT 1), s.created_by)))) ORDER BY s.data)
               FROM financial_allocations al JOIN financial_settlements s ON s.id = al.settlement_id LEFT JOIN financial_accounts fa ON fa.id = s.financial_account_id
              WHERE al.installment_id = p.installment_id), '[]'::jsonb) END,
    'cheques', CASE WHEN p.installment_id IS NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('numero', q.numero, 'valor_cents', q.valor_cents,
               'bom_para', q.bom_para, 'situacao', q.status, 'emitente', q.emitente_nome) ORDER BY q.created_at) FROM fin_cheques q WHERE q.installment_id = p.installment_id), '[]'::jsonb) END,
    'notas', coalesce((SELECT jsonb_agg(jsonb_build_object('operacao', f.operacao, 'numero', f.numero, 'serie', f.serie, 'status', f.status, 'ambiente', f.ambiente,
               'ref', f.ref, 'chave', f.chave_nfe, 'data', f.created_at,
               'valor_cents', (SELECT coalesce(round(sum((it->>'valor_bruto')::numeric) * 100), 0) FROM jsonb_array_elements(coalesce(f.payload->'items', '[]'::jsonb)) it)::bigint)
               ORDER BY f.created_at) FROM fiscal_focus_envios f WHERE f.cycle_id = p.cycle_id AND NOT f.teste), '[]'::jsonb),
    'saldo_cents', CASE WHEN p.installment_id IS NULL THEN 0 ELSE public.fin_installment_saldo(p.installment_id) END);
END $$;
REVOKE ALL ON FUNCTION public.venda_detalhe(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.venda_detalhe(uuid) TO authenticated;

-- ─────────────── COMISSÕES (por consultora) ───────────────
CREATE OR REPLACE FUNCTION public.comissoes_consultoras(_de date, _ate date, _remessa integer DEFAULT NULL, _busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(_busca), ''); res jsonb; tot jsonb; mes jsonb;
BEGIN
  PERFORM public.rel_exigir();
  IF _de IS NULL OR _ate IS NULL OR _de > _ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  WITH v AS (
    SELECT vb.*, CASE WHEN vb.installment_id IS NULL THEN 0 ELSE public.fin_installment_saldo(vb.installment_id) END saldo
      FROM public.vendas_base(_de, _ate) vb
     WHERE (_remessa IS NULL OR vb.remessa = _remessa)
       AND (b IS NULL OR vb.consultora ILIKE '%' || b || '%' OR coalesce(vb.codigo, '') ILIKE b || '%')),
  c AS (
    SELECT party_id, max(consultora) consultora, max(codigo) codigo, max(praca) praca, max(representante) representante,
           count(*) vendas, string_agg(DISTINCT remessa::text, ', ') remessas, sum(vendido_cents) vendido, sum(comissao_cents) comissao,
           sum(comissao_cents) FILTER (WHERE saldo <= 0) comissao_paga, sum(comissao_cents) FILTER (WHERE saldo > 0) comissao_a_liberar,
           max(comissao_pct) faixa_max, max(data) ultimo, sum(saldo) saldo
      FROM v GROUP BY party_id)
  SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('party_id', party_id, 'consultora', consultora, 'codigo', codigo, 'praca', praca,
             'representante', representante, 'vendas', vendas, 'remessas', remessas, 'vendido_cents', vendido, 'comissao_cents', comissao,
             'comissao_paga_cents', coalesce(comissao_paga, 0), 'comissao_a_liberar_cents', coalesce(comissao_a_liberar, 0),
             'pct_medio', CASE WHEN vendido > 0 THEN round(100.0 * comissao / vendido, 1) END, 'faixa_max', faixa_max,
             'ultimo_acerto', ultimo, 'saldo_cents', saldo) ORDER BY comissao DESC), '[]'::jsonb) FROM c),
         (SELECT jsonb_build_object('consultoras', count(*), 'vendido_cents', coalesce(sum(vendido), 0), 'comissao_cents', coalesce(sum(comissao), 0),
             'comissao_paga_cents', coalesce(sum(comissao_paga), 0), 'comissao_a_liberar_cents', coalesce(sum(comissao_a_liberar), 0),
             'pct_medio', CASE WHEN sum(vendido) > 0 THEN round(100.0 * sum(comissao) / sum(vendido), 1) END) FROM c),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('mes', m, 'vendido_cents', vd, 'comissao_cents', cm) ORDER BY m), '[]'::jsonb)
            FROM (SELECT to_char(data, 'YYYY-MM') m, sum(vendido_cents) vd, sum(comissao_cents) cm FROM v GROUP BY 1) x)
    INTO res, tot, mes;
  RETURN jsonb_build_object('linhas', res, 'totais', tot, 'por_mes', mes,
    'faixas', coalesce((SELECT jsonb_agg(jsonb_build_object('min_cents', min_vendido_cents, 'percentual', percentual) ORDER BY min_vendido_cents) FROM consultora_comissao_faixas), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.comissoes_consultoras(date, date, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.comissoes_consultoras(date, date, integer, text) TO authenticated;

-- ─────────────── ACERTOS (resultado e formas de pagamento) ───────────────
-- Um item por acerto (as maletas que fecham juntas viram um item, com as vendas VEN de cada uma).
CREATE OR REPLACE FUNCTION public.acertos_resultado(_de date, _ate date, _remessa integer DEFAULT NULL, _busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(_busca), ''); res jsonb; tot jsonb;
BEGIN
  PERFORM public.rel_exigir();
  IF _de IS NULL OR _ate IS NULL OR _de > _ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  WITH v AS (
    SELECT * FROM public.vendas_base(_de, _ate) vb
     WHERE (_remessa IS NULL OR vb.remessa = _remessa)
       AND (b IS NULL OR vb.consultora ILIKE '%' || b || '%' OR coalesce(vb.codigo, '') ILIKE b || '%' OR vb.venda ILIKE '%' || b || '%' OR vb.maleta ILIKE '%' || b || '%')),
  a AS (
    SELECT coalesce(grupo_id::text, installment_id::text, pre_baixa_id::text) chave, max(installment_id::text)::uuid inst,
           max(consultora) consultora, max(codigo) codigo, max(praca) praca, max(representante) representante, max(remessa) remessa,
           min(data) data, string_agg(venda, ' + ' ORDER BY venda) vendas, jsonb_agg(jsonb_build_object('venda', venda, 'pre_baixa_id', pre_baixa_id)) itens,
           sum(vendido_cents) vendido, sum(comissao_cents) comissao, sum(app_asaas_cents) app, sum(adiantado_cents) adiantado,
           sum(a_pagar_cents) a_pagar, string_agg(DISTINCT origem, ',') origem, max(bipado_por) bipado_por, max(fechado_por) fechado_por,
           max(conferido_por) conferido_por, max(situacao) situacao
      FROM v GROUP BY 1),
  pg AS (
    SELECT a.chave,
           coalesce(sum(r.v) FILTER (WHERE r.forma = 'dinheiro'), 0) dinheiro,
           coalesce(sum(r.v) FILTER (WHERE r.forma = 'cheque'), 0) cheque_compensado,
           coalesce(sum(r.v) FILTER (WHERE r.forma = 'pix'), 0) pix,
           coalesce(sum(r.v) FILTER (WHERE r.forma = 'cartao'), 0) cartao,
           coalesce(sum(r.v) FILTER (WHERE r.forma IN ('boleto', 'asaas')), 0) boleto,
           coalesce(sum(r.v) FILTER (WHERE r.forma = 'outro'), 0) outro,
           string_agg(DISTINCT r.por, ', ') recebido_por
      FROM a LEFT JOIN LATERAL (
        SELECT CASE WHEN s.is_reversal THEN -abs(al.valor_cents) ELSE al.valor_cents END v,
               public.acerto_forma_recebimento(s.id, a.inst, al.valor_cents) forma,
               (SELECT display_name FROM parties WHERE id = (SELECT party_id FROM profiles WHERE id = coalesce((SELECT rr.recebido_por FROM rep_recibos rr WHERE rr.settlement_id = s.id LIMIT 1), s.created_by))) por
          FROM financial_allocations al JOIN financial_settlements s ON s.id = al.settlement_id
         WHERE al.installment_id = a.inst) r ON true
     GROUP BY a.chave),
  l AS (
    SELECT a.*, pg.*, CASE WHEN a.inst IS NULL THEN 0 ELSE public.fin_installment_saldo(a.inst) END saldo,
           coalesce((SELECT sum(q.valor_cents) FROM fin_cheques q WHERE q.installment_id = a.inst AND q.status IN ('em_maos', 'depositado')), 0) cheque_custodia,
           coalesce((SELECT sum(q.valor_cents) FROM fin_cheques q WHERE q.installment_id = a.inst AND q.status = 'devolvido'), 0) cheque_devolvido
      FROM a JOIN pg USING (chave))
  SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('data', data, 'consultora', consultora, 'codigo', codigo, 'praca', praca, 'representante', representante,
             'remessa', remessa, 'vendas', vendas, 'itens', itens, 'vendido_cents', vendido, 'comissao_cents', comissao, 'app_asaas_cents', app,
             'adiantado_cents', adiantado, 'a_pagar_cents', a_pagar, 'dinheiro_cents', dinheiro, 'cheque_compensado_cents', cheque_compensado,
             'cheque_custodia_cents', cheque_custodia, 'cheque_devolvido_cents', cheque_devolvido, 'pix_cents', pix, 'cartao_cents', cartao,
             'boleto_cents', boleto, 'outro_cents', outro, 'saldo_cents', saldo, 'situacao', CASE WHEN a_pagar <= 0 THEN 'nada_a_pagar' WHEN saldo <= 0 THEN 'quitado'
                 WHEN saldo - cheque_custodia <= 0 THEN 'cheque_a_compensar' ELSE 'em_aberto' END,
             'origem', origem, 'bipado_por', bipado_por, 'fechado_por', fechado_por, 'conferido_por', conferido_por, 'recebido_por', recebido_por)
             ORDER BY data DESC, consultora), '[]'::jsonb) FROM l),
         (SELECT jsonb_build_object('acertos', count(*), 'vendido_cents', coalesce(sum(vendido), 0), 'comissao_cents', coalesce(sum(comissao), 0),
             'app_asaas_cents', coalesce(sum(app), 0), 'adiantado_cents', coalesce(sum(adiantado), 0), 'a_pagar_cents', coalesce(sum(a_pagar), 0),
             'dinheiro_cents', coalesce(sum(dinheiro), 0), 'cheque_compensado_cents', coalesce(sum(cheque_compensado), 0),
             'cheque_custodia_cents', coalesce(sum(cheque_custodia), 0), 'cheque_devolvido_cents', coalesce(sum(cheque_devolvido), 0),
             'pix_cents', coalesce(sum(pix), 0), 'cartao_cents', coalesce(sum(cartao), 0), 'boleto_cents', coalesce(sum(boleto), 0),
             'outro_cents', coalesce(sum(outro), 0), 'saldo_cents', coalesce(sum(saldo), 0),
             'feitos_em_campo', count(*) FILTER (WHERE origem LIKE '%campo%'), 'feitos_na_lardan', count(*) FILTER (WHERE origem LIKE '%balcao%'),
             'feitos_pela_consultora', count(*) FILTER (WHERE origem IS NULL OR origem NOT SIMILAR TO '%(campo|balcao)%')) FROM l)
    INTO res, tot;
  RETURN jsonb_build_object('linhas', res, 'totais', tot);
END $$;
REVOKE ALL ON FUNCTION public.acertos_resultado(date, date, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acertos_resultado(date, date, integer, text) TO authenticated;

-- ─────────────── CONTABILIDADE (notas fiscais e arquivos do contador) ───────────────
CREATE OR REPLACE FUNCTION public.contab_notas(_de date, _ate date, _operacao text DEFAULT NULL, _busca text DEFAULT NULL, _fonte text DEFAULT 'todas')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(_busca), ''); res jsonb; tot jsonb;
BEGIN
  PERFORM public.rel_exigir();
  IF _de IS NULL OR _ate IS NULL OR _de > _ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  WITH cloud AS (
    SELECT 'cloud'::text fonte, f.ref, f.operacao, f.numero::text numero, f.serie::text serie, f.chave_nfe chave, f.status, f.ambiente,
           (f.created_at AT TIME ZONE 'America/Sao_Paulo')::date data, coalesce(pa.display_name, f.payload->>'nome_destinatario') destinatario,
           f.payload->'items'->0->>'cfop' cfop, k.code maleta, public.venda_codigo(k.code, c.cycle_no) venda, rm.numero remessa,
           (SELECT coalesce(round(sum((it->>'valor_bruto')::numeric) * 100), 0) FROM jsonb_array_elements(coalesce(f.payload->'items', '[]'::jsonb)) it)::bigint valor_cents,
           (SELECT coalesce(sum((it->>'quantidade_comercial')::numeric), 0) FROM jsonb_array_elements(coalesce(f.payload->'items', '[]'::jsonb)) it)::int pecas,
           f.caminho_xml IS NOT NULL tem_xml, f.caminho_danfe IS NOT NULL tem_danfe, f.anulada_em IS NOT NULL anulada
      FROM fiscal_focus_envios f
      LEFT JOIN kit_cycles c ON c.id = f.cycle_id LEFT JOIN kits k ON k.id = c.kit_id LEFT JOIN remessas rm ON rm.id = c.remessa_id
      LEFT JOIN parties pa ON pa.id = f.party_id
     WHERE NOT f.teste AND _fonte IN ('todas', 'cloud') AND (f.created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN _de AND _ate),
  sd AS (
    SELECT 'smalldata'::text, NULL::text, coalesce(n.operacao, n.tipo), n.numero::text, n.serie::text, n.chave, coalesce(n.situacao, 'autorizado'), 'producao'::text,
           n.emitida_em::date, coalesce(pp.display_name, lc.nome), n.cfop::text, NULL::text, 'SD-' || n.remessa || '-' || n.codcli || '-' || n.kit, n.remessa,
           coalesce(n.valor_cents, 0)::bigint, coalesce(n.pecas, 0)::int, false, false, false
      FROM legado_notas n LEFT JOIN legado_consultoras lc ON lc.codcli = n.codcli LEFT JOIN parties pp ON pp.id = lc.party_id
     WHERE _fonte IN ('todas', 'smalldata') AND n.emitida_em::date BETWEEN _de AND _ate),
  t AS (SELECT * FROM cloud UNION ALL SELECT * FROM sd),
  f AS (SELECT * FROM t WHERE (_operacao IS NULL OR _operacao = '' OR operacao = _operacao)
          AND (b IS NULL OR coalesce(destinatario, '') ILIKE '%' || b || '%' OR coalesce(numero, '') = b OR coalesce(chave, '') ILIKE '%' || b || '%'
               OR coalesce(maleta, '') ILIKE '%' || b || '%' OR coalesce(venda, '') ILIKE '%' || b || '%' OR coalesce(remessa::text, '') = b))
  SELECT (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.data DESC, x.numero DESC), '[]'::jsonb) FROM (SELECT * FROM f ORDER BY data DESC LIMIT 3000) x),
         (SELECT jsonb_build_object('notas', count(*),
             'autorizadas', count(*) FILTER (WHERE status = 'autorizado'), 'canceladas', count(*) FILTER (WHERE status = 'cancelado'),
             'com_problema', count(*) FILTER (WHERE status NOT IN ('autorizado', 'cancelado')),
             'homologacao', count(*) FILTER (WHERE ambiente = 'homologacao'),
             'por_operacao', (SELECT coalesce(jsonb_agg(jsonb_build_object('operacao', o, 'notas', n, 'valor_cents', vv, 'pecas', pc) ORDER BY vv DESC), '[]'::jsonb)
                                FROM (SELECT operacao o, count(*) n, sum(valor_cents) vv, sum(pecas) pc FROM f WHERE status = 'autorizado' AND ambiente <> 'homologacao' GROUP BY 1) y),
             'por_cfop', (SELECT coalesce(jsonb_agg(jsonb_build_object('cfop', cf, 'notas', n, 'valor_cents', vv) ORDER BY cf), '[]'::jsonb)
                            FROM (SELECT coalesce(cfop, '—') cf, count(*) n, sum(valor_cents) vv FROM f WHERE status = 'autorizado' AND ambiente <> 'homologacao' GROUP BY 1) z),
             'por_mes', (SELECT coalesce(jsonb_agg(jsonb_build_object('mes', m, 'remessa', r, 'devolucao', d, 'venda', vd, 'perda', pe) ORDER BY m), '[]'::jsonb)
                           FROM (SELECT to_char(data, 'YYYY-MM') m,
                                        sum(valor_cents) FILTER (WHERE operacao = 'remessa') r, sum(valor_cents) FILTER (WHERE operacao = 'devolucao') d,
                                        sum(valor_cents) FILTER (WHERE operacao = 'venda') vd, sum(valor_cents) FILTER (WHERE operacao = 'perda') pe
                                   FROM f WHERE status = 'autorizado' AND ambiente <> 'homologacao' GROUP BY 1) w)) FROM f)
    INTO res, tot;
  RETURN jsonb_build_object('linhas', res, 'totais', tot);
END $$;
REVOKE ALL ON FUNCTION public.contab_notas(date, date, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contab_notas(date, date, text, text, text) TO authenticated;

-- Pacote do contador: recebimentos e pagamentos (baixas) do período, com conta contábil, pessoa e documento
CREATE OR REPLACE FUNCTION public.contab_movimentos(_de date, _ate date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.rel_exigir();
  IF _de IS NULL OR _ate IS NULL OR _de > _ate OR _ate - _de > 400 THEN RAISE EXCEPTION 'Período inválido (até 13 meses).'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('data', s.data, 'tipo', CASE WHEN s.direction = 'receivable' THEN 'recebimento' ELSE 'pagamento' END,
           'valor_cents', CASE WHEN s.is_reversal THEN -abs(al.valor_cents) ELSE al.valor_cents END, 'estorno', s.is_reversal,
           'conta_bancaria', fa.nome, 'titulo', t.numero, 'documento', t.documento, 'descricao', t.descricao,
           'pessoa', coalesce(pp.display_name, pp.legal_name), 'conta_contabil', ca.codigo, 'conta_contabil_nome', ca.nome,
           'competencia', coalesce(i.competencia, t.competencia), 'referencia', s.referencia) ORDER BY s.data, s.created_at)
     FROM financial_settlements s JOIN financial_allocations al ON al.settlement_id = s.id
     JOIN financial_installments i ON i.id = al.installment_id JOIN financial_titles t ON t.id = i.title_id
     LEFT JOIN financial_accounts fa ON fa.id = s.financial_account_id
     LEFT JOIN parties pp ON pp.id = coalesce(t.pagador_party_id, t.party_id)
     LEFT JOIN chart_of_accounts ca ON ca.id = t.chart_account_id
    WHERE s.data BETWEEN _de AND _ate), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.contab_movimentos(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contab_movimentos(date, date) TO authenticated;

-- ─────────────── ajuste da 0449: cheque compensa pela SUA baixa ───────────────
-- Antes: o cheque depositado virava Compensado na baixa que quitava a parcela — com pagamento misto (dinheiro + cheque + Pix)
-- isso podia ser a baixa do Pix. Agora: compensa na baixa da conta do depósito com o valor do cheque; se a parcela for
-- quitada por outra baixa e o cheque continuar sem a sua, ele fica Depositado (o alerta de 3 dias úteis avisa).
CREATE OR REPLACE FUNCTION public.fin_cheque_compensa_pela_baixa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s financial_settlements; q record;
BEGIN
  SELECT * INTO s FROM financial_settlements WHERE id = NEW.settlement_id;
  IF s.id IS NULL OR coalesce(s.is_reversal, false) OR s.direction <> 'receivable' THEN RETURN NEW; END IF;
  FOR q IN SELECT * FROM fin_cheques WHERE installment_id = NEW.installment_id AND status = 'depositado'
              AND valor_cents = NEW.valor_cents AND (deposito_account_id IS NULL OR deposito_account_id = s.financial_account_id)
            ORDER BY bom_para, created_at LIMIT 1 FOR UPDATE LOOP
    UPDATE fin_cheques SET status = 'compensado', updated_at = now(),
           deposito_account_id = coalesce(deposito_account_id, s.financial_account_id) WHERE id = q.id;
    INSERT INTO fin_cheque_eventos (cheque_id, de, para, motivo, detalhe, created_by)
    VALUES (q.id, 'depositado', 'compensado', 'Compensado pela conciliação (baixa do título)',
            jsonb_build_object('automatico', true, 'settlement_id', s.id, 'data', s.data, 'account_id', s.financial_account_id, 'sem_lancamento', true),
            auth.uid());
    INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (auth.uid(), 'cheque.compensado', 'fin_cheques', q.id::text,
            jsonb_build_object('de', 'depositado', 'para', 'compensado', 'automatico', true, 'settlement_id', s.id));
  END LOOP;
  RETURN NEW;
END $$;

-- ─────────────── Cockpit da consultora: código da venda (VEN) em cada fechamento Lardan ───────────────
DO $patch$
DECLARE def text; ancora text := $a$'acerto_divergente', pb.status = 'pendencia'$a$;
BEGIN
  def := pg_get_functiondef('public.consultora_notas_e_fechamentos(uuid)'::regprocedure);
  IF position('venda_codigo' IN def) > 0 THEN RETURN; END IF;
  IF position(ancora IN def) = 0 THEN RAISE EXCEPTION '0455: âncora do cockpit (consultora_notas_e_fechamentos) não encontrada.'; END IF;
  def := replace(def, ancora,
    $n$'venda', CASE WHEN pb.id IS NOT NULL AND pb.status NOT IN ('aberta', 'cancelada') THEN public.venda_codigo(k.code, kc.cycle_no) END, $n$ || ancora);
  EXECUTE def;
END $patch$;