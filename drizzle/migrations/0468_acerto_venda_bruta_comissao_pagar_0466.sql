-- 0466 — Acerto contabilizado pelo TOTAL vendido (Diego e Daniel, 03/12/2026).
-- Regra: tudo o que a consultora vendeu entra em 3.1.1 (Revenda de Mercadorias) pelo valor total, e a comissão dela é uma
-- CONTA A PAGAR em 4.3.2 que já nasce paga (ela reteve a comissão ao pagar o líquido). Exemplo: vendeu R$ 4.000 com 40%
-- → receita R$ 4.000 e despesa de comissão R$ 1.600; ela paga à Lardan R$ 2.400.
--
-- Como fica cada acerto (por maleta, ou por grupo de maletas que fecham juntas — 0354):
--   V = vendido final · C = comissão final · A = pago pelas clientes no app (títulos 3.1.1 dos pedidos, já lançados)
--   adi = Pix que a consultora adiantou (títulos 3.1.1 da 0293, já lançados) · T = títulos do acerto (líquido + diferença)
--   1) o título do acerto e o da diferença ganham 3.1.1 (até hoje ficavam sem classificação);
--   2) "Venda retida como comissão" (a receber, 3.1.1) = V − A − adi − T  → a receita do acerto soma exatamente V;
--   3) "Comissão da consultora" (a pagar, 4.3.2) = C;
--   4) compensação SEM DINHEIRO entre (2) e (3) pela conta "Compensação de comissões" — a comissão nasce paga;
--   5) se o app/Pix pagaram mais que o líquido (ou a conferência gerou crédito), o que sobra da comissão fica EM ABERTO:
--      é dinheiro que a Lardan deve à consultora (antes esse caso não gerava conta a pagar nenhuma).
-- Tudo é recalculado quando o acerto muda (conferência, desfazer, grupo); nada é apagado: o que muda é estornado e cancelado
-- com motivo. Se a comissão já teve pagamento em dinheiro, o motor não mexe e registra a divergência para o financeiro.
-- Comissões lançadas à mão (Conta Azul, "COMISSÃO CONSULTORAS") desde o 1º acerto do Cloud saem do DRE e ficam guardadas.

-- ─────────────── 1. colunas e tabelas de apoio ───────────────
ALTER TABLE public.financial_titles ADD COLUMN IF NOT EXISTS fora_dre_motivo text;
ALTER TABLE public.financial_titles ADD COLUMN IF NOT EXISTS fora_dre_em timestamptz;
COMMENT ON COLUMN public.financial_titles.fora_dre_motivo IS '0466: título guardado fora do DRE (ex.: comissão manual substituída pela automática do acerto). Nada é apagado.';

-- Adaptação Lovable: no banco real já existem contas antigas do tipo 'compensacao' com histórico (CHEQUES, CARTÃO SANTANDER PLATINUM).
-- Para não tirar o histórico delas das telas de caixa, a conta do encontro de contas é marcada por uma coluna própria.
ALTER TABLE public.financial_accounts ADD COLUMN IF NOT EXISTS sem_caixa boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.financial_accounts.sem_caixa IS '0466: conta de encontro de contas (entra e sai o mesmo valor no mesmo dia). Fica fora de caixa, fluxo, DFC e recebido do painel.';

CREATE TABLE IF NOT EXISTS public.acerto_contabil (
  chave text PRIMARY KEY,                     -- id da pré-baixa ou 'grupo:<grupo_id>'
  pre_baixas uuid[] NOT NULL,
  versao integer NOT NULL DEFAULT 0,
  vendido_cents bigint, comissao_cents bigint, app_cents bigint, adiantado_cents bigint, titulos_cents bigint,
  retida_cents bigint, compensado_cents bigint, a_pagar_cents bigint,
  comissao_title_id uuid, retida_title_id uuid, comp_rec_id uuid, comp_pag_id uuid,
  competencia date, situacao text NOT NULL DEFAULT 'ok', erro text,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.acerto_contabil ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.acerto_contabil FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.acerto_contabil TO service_role;
COMMENT ON TABLE public.acerto_contabil IS '0466: lançamento contábil de cada acerto (venda bruta 3.1.1 + comissão 4.3.2 compensada). situacao: ok · divergente (comissão já paga em dinheiro e o acerto mudou) · erro.';

-- ─────────────── 2. conta de compensação (sem dinheiro) ───────────────
CREATE OR REPLACE FUNCTION public.fin_conta_compensacao(_entidade uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v uuid;
BEGIN
  -- uma conta só, sem empresa (serve a qualquer empresa); _entidade fica por compatibilidade
  PERFORM pg_advisory_xact_lock(hashtextextended('fin_conta_compensacao', 0));
  SELECT id INTO v FROM financial_accounts WHERE sem_caixa AND excluida_em IS NULL AND is_active AND business_entity_id IS NULL
   ORDER BY created_at LIMIT 1;
  IF v IS NULL THEN
    -- a conta com esse nome (de uma versão anterior) é reaproveitada: o nome é único sem diferenciar maiúsculas
    SELECT id INTO v FROM financial_accounts WHERE lower(nome) = lower('Compensação de comissões (sem dinheiro)') AND excluida_em IS NULL;
    IF v IS NOT NULL THEN
      UPDATE financial_accounts SET kind = 'compensacao', sem_caixa = true, business_entity_id = NULL, is_active = true, updated_at = now() WHERE id = v;
    ELSE
      INSERT INTO financial_accounts (business_entity_id, nome, apelido, kind, notes, is_active, sem_caixa)
      VALUES (NULL, 'Compensação de comissões (sem dinheiro)', 'Compensação', 'compensacao',
              '0466: encontro de contas entre a venda retida pela consultora e a comissão dela. Entra e sai no mesmo dia; não é caixa.', true, true)
      RETURNING id INTO v;
    END IF;
  END IF;
  RETURN v;
END $$;

-- telas de caixa e saldos não contam a conta de compensação (entra e sai o mesmo valor no mesmo dia)
DO $patch$
DECLARE f text; def text; novo text;
BEGIN
  FOREACH f IN ARRAY ARRAY['fin_overview','fin_cashflow','fin_cashflow_detail','fin_dfc','fin_projecao_diaria','fin_accounts_overview'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = f LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION '0466: função % não encontrada', f; END IF;
    IF position('sem_caixa' IN def) > 0 THEN CONTINUE; END IF;
    novo := regexp_replace(def, 'not\s+(\w+\.)?is_homologacao', 'not \1is_homologacao and not \1sem_caixa', 'gi');
    IF novo = def THEN RAISE EXCEPTION '0466: âncora is_homologacao ausente em %', f; END IF;
    EXECUTE novo;
  END LOOP;
  SELECT pg_get_functiondef('public.rel_painel(date,date,date,date,uuid,uuid)'::regprocedure) INTO def;
  IF def IS NOT NULL AND position('sem_caixa' IN def) = 0 THEN
    novo := replace(def, 'FROM financial_settlements WHERE data', 'FROM financial_settlements WHERE financial_account_id NOT IN (SELECT id FROM financial_accounts WHERE sem_caixa) AND data');
    IF novo = def THEN RAISE EXCEPTION '0466: âncora de rel_painel ausente'; END IF;
    EXECUTE novo;
  END IF;
EXCEPTION WHEN undefined_function THEN RAISE NOTICE '0466: rel_painel com outra assinatura — pulado';
END $patch$;

-- DRE não conta títulos guardados fora dele
DO $patch$
DECLARE def text; novo text;
BEGIN
  def := pg_get_functiondef('public.fin_dre_base(date,date,text,uuid,uuid)'::regprocedure);
  IF position('fora_dre_motivo' IN def) > 0 THEN RETURN; END IF;
  novo := replace(def, 't.origem is distinct from ''cartao_fatura''', 't.origem is distinct from ''cartao_fatura'' and t.fora_dre_motivo is null');
  IF novo = def THEN RAISE EXCEPTION '0466: âncora de fin_dre_base ausente'; END IF;
  EXECUTE novo;
END $patch$;

-- Correção: depois da conferência, a comissão final é vendido − valor final − pago no app − Pix adiantado. A versão anterior
-- não tirava o adiantamento (o valor final já vem sem ele) e somava o Pix da consultora como se fosse comissão.
CREATE OR REPLACE FUNCTION public.pre_baixa_comissao_final(_p kit_pre_baixas)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN _p.vendido_final_cents IS NOT NULL AND _p.valor_final_cents IS NOT NULL
              THEN _p.vendido_final_cents - _p.valor_final_cents - coalesce(_p.recebido_lardan_cents, 0) - coalesce(_p.adiantado_cents, 0)
              ELSE _p.comissao_cents END
$$;

-- ─────────────── 3. o motor ───────────────
CREATE OR REPLACE FUNCTION public.acerto_contabilizar(_pb uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p kit_pre_baixas; cfg consultora_cobranca_config; v_ch text; pbs uuid[]; reg acerto_contabil;
        v bigint := 0; c bigint := 0; a bigint := 0; adi bigint := 0; t bigint := 0; r bigint := 0; k bigint := 0; s bigint;
        comp date; ch_rec uuid; ch_com uuid; cc uuid; conta uuid; party uuid; vendas text; maletas text; nome text; ver int;
        tid_c uuid; tid_r uuid; inst_c uuid; inst_r uuid; set_r uuid; set_p uuid; pago_dinheiro bigint; vivos int; sufixo text;
        anterior_uid text := current_setting('request.jwt.claims', true);
BEGIN
  SELECT * INTO p FROM kit_pre_baixas WHERE id = _pb;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'motivo', 'pré-baixa inexistente'); END IF;
  v_ch := CASE WHEN p.grupo_id IS NOT NULL THEN 'grupo:' || p.grupo_id ELSE p.id::text END;
  PERFORM pg_advisory_xact_lock(hashtextextended('acerto_contabil:' || v_ch, 0));
  SELECT array_agg(x.id ORDER BY x.fechada_em, x.id) INTO pbs FROM kit_pre_baixas x
   WHERE (CASE WHEN p.grupo_id IS NOT NULL THEN x.grupo_id = p.grupo_id ELSE x.id = p.id END) AND x.status NOT IN ('aberta', 'cancelada');
  SELECT * INTO reg FROM acerto_contabil WHERE acerto_contabil.chave = v_ch FOR UPDATE;

  SELECT * INTO cfg FROM consultora_cobranca_config WHERE id;
  SELECT id INTO ch_rec FROM chart_of_accounts WHERE codigo = '3.1.1' AND is_active AND aceita_lancamento
   ORDER BY (business_entity_id IS NOT DISTINCT FROM cfg.business_entity_id) DESC, id LIMIT 1;
  SELECT id INTO ch_com FROM chart_of_accounts WHERE codigo = '4.3.2' AND is_active AND aceita_lancamento
   ORDER BY (business_entity_id IS NOT DISTINCT FROM cfg.business_entity_id) DESC, id LIMIT 1;
  IF cfg.ator_user_id IS NULL OR ch_rec IS NULL OR ch_com IS NULL THEN
    INSERT INTO acerto_contabil AS ac (chave, pre_baixas, situacao, erro)
    VALUES (v_ch, coalesce(pbs, ARRAY[p.id]), 'erro', 'Falta configurar: ' || concat_ws(', ', CASE WHEN cfg.ator_user_id IS NULL THEN 'cobrança Lardan (ator)' END,
             CASE WHEN ch_rec IS NULL THEN 'conta 3.1.1' END, CASE WHEN ch_com IS NULL THEN 'conta 4.3.2' END))
    ON CONFLICT (chave) DO UPDATE SET situacao = 'erro', erro = EXCLUDED.erro, atualizado_em = now();
    RETURN jsonb_build_object('ok', false, 'motivo', 'configuração');
  END IF;
  PERFORM public.pdv_como(cfg.ator_user_id);

  -- valores finais do acerto (todas as maletas do grupo)
  IF pbs IS NOT NULL THEN
    SELECT sum(coalesce(x.vendido_final_cents, x.total_vendido_cents, 0)), sum(public.pre_baixa_comissao_final(x)),
           sum(coalesce(x.recebido_lardan_cents, 0)), sum(coalesce(x.adiantado_cents, 0)),
           min((x.fechada_em AT TIME ZONE 'America/Sao_Paulo')::date), min(x.consultora_party_id::text)::uuid
      INTO v, c, a, adi, comp, party FROM kit_pre_baixas x WHERE x.id = ANY (pbs);
    SELECT string_agg(public.venda_codigo(k2.code, c2.cycle_no), ' ' ORDER BY k2.code), string_agg(k2.code, ' ' ORDER BY k2.code)
      INTO vendas, maletas FROM kit_pre_baixas x JOIN kit_cycles c2 ON c2.id = x.cycle_id JOIN kits k2 ON k2.id = c2.kit_id WHERE x.id = ANY (pbs);
    -- 1) título do acerto e da diferença entram como venda (3.1.1)
    UPDATE financial_titles ft SET chart_account_id = ch_rec
     WHERE ft.chart_account_id IS NULL AND ft.direction = 'receivable' AND ft.status IN ('ativo', 'aprovado')
       AND ft.id IN (SELECT unnest(ARRAY[x.title_id, x.pendencia_title_id]) FROM kit_pre_baixas x WHERE x.id = ANY (pbs));
    SELECT coalesce(sum(ft.valor_cents), 0) INTO t FROM financial_titles ft
     WHERE ft.status IN ('ativo', 'aprovado', 'rascunho') AND ft.direction = 'receivable'
       AND ft.id IN (SELECT DISTINCT unnest(ARRAY[x.title_id, x.pendencia_title_id]) FROM kit_pre_baixas x WHERE x.id = ANY (pbs));
    s := v - a - adi;
    r := greatest(s - t, 0);
    k := least(c, r);
  END IF;

  -- já está certo? nada a fazer
  IF reg.chave IS NOT NULL AND reg.situacao = 'ok' AND coalesce(reg.comissao_cents, 0) = c AND coalesce(reg.retida_cents, 0) = r
     AND coalesce(reg.compensado_cents, 0) = k AND reg.competencia IS NOT DISTINCT FROM comp THEN
    PERFORM set_config('request.jwt.claims', coalesce(anterior_uid, ''), true);
    RETURN jsonb_build_object('ok', true, 'mudou', false);
  END IF;

  -- desfaz a versão anterior (estorno + cancelamento com motivo; nada é apagado)
  IF reg.comissao_title_id IS NOT NULL OR reg.retida_title_id IS NOT NULL THEN
    SELECT coalesce(sum(al.valor_cents), 0) INTO pago_dinheiro
      FROM financial_allocations al JOIN financial_installments i ON i.id = al.installment_id
      JOIN financial_settlements st ON st.id = al.settlement_id JOIN financial_accounts fa ON fa.id = st.financial_account_id
     WHERE i.title_id = reg.comissao_title_id AND NOT fa.sem_caixa AND NOT st.is_reversal
       AND NOT EXISTS (SELECT 1 FROM financial_settlements rv WHERE rv.reversed_of = st.id);
    IF pago_dinheiro > 0 THEN
      UPDATE acerto_contabil SET situacao = 'divergente', atualizado_em = now(),
             erro = 'O acerto mudou depois que a comissão foi paga em dinheiro (R$ ' || replace(to_char(pago_dinheiro / 100.0, 'FM999999990.00'), '.', ',')
                    || '). Nova comissão: R$ ' || replace(to_char(c / 100.0, 'FM999999990.00'), '.', ',') || '. Ajuste no financeiro.'
       WHERE acerto_contabil.chave = v_ch;
      INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
      VALUES (cfg.ator_user_id, 'acerto.comissao.divergente', 'acerto_contabil', v_ch, jsonb_build_object('pago_dinheiro', pago_dinheiro, 'comissao_nova', c));
      PERFORM set_config('request.jwt.claims', coalesce(anterior_uid, ''), true);
      RETURN jsonb_build_object('ok', false, 'motivo', 'divergente');
    END IF;
    IF reg.comp_rec_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM financial_settlements WHERE reversed_of = reg.comp_rec_id) THEN
      PERFORM public.fin_settlement_reverse(reg.comp_rec_id, 'Acerto recalculado (0466)');
    END IF;
    IF reg.comp_pag_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM financial_settlements WHERE reversed_of = reg.comp_pag_id) THEN
      PERFORM public.fin_settlement_reverse(reg.comp_pag_id, 'Acerto recalculado (0466)');
    END IF;
    UPDATE financial_titles SET status = 'cancelado', cancel_reason = 'Acerto recalculado (0466): substituído pela nova versão', updated_at = now()
     WHERE id IN (reg.comissao_title_id, reg.retida_title_id) AND status <> 'cancelado';
  END IF;

  ver := coalesce(reg.versao, 0) + 1;
  sufixo := CASE WHEN ver > 1 THEN ':v' || ver ELSE '' END;
  tid_c := NULL; tid_r := NULL; set_r := NULL; set_p := NULL;
  IF c > 0 AND pbs IS NOT NULL THEN
    SELECT display_name INTO nome FROM parties WHERE id = party;
    SELECT id INTO cc FROM cost_centers WHERE codigo = 'comercial' AND is_active LIMIT 1;
    conta := public.fin_conta_compensacao(cfg.business_entity_id);
    tid_c := public.fin_title_create(jsonb_build_object('direction', 'payable', 'business_entity_id', cfg.business_entity_id,
      'party_id', party, 'descricao', 'Comissão da consultora — ' || coalesce(vendas, maletas, '') || ' — ' || coalesce(nome, 'consultora'),
      'documento', left('COMISSAO-' || replace(coalesce(vendas, ''), ' ', ','), 60), 'emissao', comp, 'competencia', comp,
      'valor_cents', c, 'chart_account_id', ch_com, 'cost_center_id', cc,
      'origem', 'pre_baixa', 'sistema_origem', 'pre_baixa_comissao', 'id_externo', 'comissao:' || v_ch || sufixo, 'status', 'ativo',
      'observacao', 'Comissão do acerto (' || coalesce(maletas, '') || '). Vendeu R$ ' || replace(to_char(v / 100.0, 'FM999999990.00'), '.', ',')
                    || '; comissão R$ ' || replace(to_char(c / 100.0, 'FM999999990.00'), '.', ',') || '. Lançada sozinha pelo acerto (0466).',
      'parcelas', jsonb_build_array(jsonb_build_object('valor_cents', c, 'vencimento', comp))));
    -- comissão é calculada pela faixa: não passa pela alçada de aprovação de contas a pagar
    UPDATE financial_titles SET status = 'ativo', approval_status = 'nao_exigida' WHERE id = tid_c AND status = 'rascunho';
    SELECT id INTO inst_c FROM financial_installments WHERE title_id = tid_c ORDER BY numero LIMIT 1;
    IF r > 0 THEN
      tid_r := public.fin_title_create(jsonb_build_object('direction', 'receivable', 'business_entity_id', cfg.business_entity_id,
        'party_id', party, 'descricao', 'Venda retida como comissão — ' || coalesce(vendas, maletas, '') || ' — ' || coalesce(nome, 'consultora'),
        'documento', left('VENDA-RETIDA-' || replace(coalesce(vendas, ''), ' ', ','), 60), 'emissao', comp, 'competencia', comp,
        'valor_cents', r, 'chart_account_id', ch_rec, 'cost_center_id', cc,
        'origem', 'pre_baixa', 'sistema_origem', 'pre_baixa_comissao_retida', 'id_externo', 'comissao-retida:' || v_ch || sufixo, 'status', 'ativo',
        'observacao', 'Parte da venda que a consultora ficou como comissão: entra na receita (3.1.1) e é compensada com a comissão, sem dinheiro.',
        'parcelas', jsonb_build_array(jsonb_build_object('valor_cents', r, 'vencimento', comp))));
      UPDATE financial_titles SET status = 'ativo', approval_status = 'nao_exigida' WHERE id = tid_r AND status = 'rascunho';
      SELECT id INTO inst_r FROM financial_installments WHERE title_id = tid_r ORDER BY numero LIMIT 1;
    END IF;
    IF k > 0 THEN
      PERFORM set_config('lardan.baixa_asaas', 'on', true);
      set_r := (public.fin_settlement_create(jsonb_build_object('direction', 'receivable', 'financial_account_id', conta, 'data', comp,
        'valor_cents', k, 'referencia', left('COMPENSACAO-' || replace(coalesce(vendas, ''), ' ', ','), 80),
        'observacao', 'Compensação: venda retida × comissão da consultora (sem dinheiro).',
        'idempotency_key', 'comp-comissao:' || v_ch || sufixo || ':rec',
        'alocacoes', jsonb_build_array(jsonb_build_object('installment_id', inst_r, 'valor_cents', k))))->>'id')::uuid;
      set_p := (public.fin_settlement_create(jsonb_build_object('direction', 'payable', 'financial_account_id', conta, 'data', comp,
        'valor_cents', k, 'referencia', left('COMPENSACAO-' || replace(coalesce(vendas, ''), ' ', ','), 80),
        'observacao', 'Compensação: comissão retida pela consultora no acerto (sem dinheiro).',
        'idempotency_key', 'comp-comissao:' || v_ch || sufixo || ':pag',
        'alocacoes', jsonb_build_array(jsonb_build_object('installment_id', inst_c, 'valor_cents', k))))->>'id')::uuid;
      PERFORM set_config('lardan.baixa_asaas', 'off', true);
    END IF;
  END IF;

  INSERT INTO acerto_contabil AS ac (chave, pre_baixas, versao, vendido_cents, comissao_cents, app_cents, adiantado_cents, titulos_cents,
         retida_cents, compensado_cents, a_pagar_cents, comissao_title_id, retida_title_id, comp_rec_id, comp_pag_id, competencia, situacao, erro, atualizado_em)
  VALUES (v_ch, coalesce(pbs, ARRAY[p.id]), ver, v, c, a, adi, t, r, k, c - k, tid_c, tid_r, set_r, set_p, comp, 'ok', NULL, now())
  ON CONFLICT (chave) DO UPDATE SET pre_baixas = EXCLUDED.pre_baixas, versao = EXCLUDED.versao, vendido_cents = EXCLUDED.vendido_cents,
         comissao_cents = EXCLUDED.comissao_cents, app_cents = EXCLUDED.app_cents, adiantado_cents = EXCLUDED.adiantado_cents,
         titulos_cents = EXCLUDED.titulos_cents, retida_cents = EXCLUDED.retida_cents, compensado_cents = EXCLUDED.compensado_cents,
         a_pagar_cents = EXCLUDED.a_pagar_cents, comissao_title_id = EXCLUDED.comissao_title_id, retida_title_id = EXCLUDED.retida_title_id,
         comp_rec_id = EXCLUDED.comp_rec_id, comp_pag_id = EXCLUDED.comp_pag_id, competencia = EXCLUDED.competencia,
         situacao = 'ok', erro = NULL, atualizado_em = now();
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (cfg.ator_user_id, 'acerto.contabilizado', 'acerto_contabil', v_ch,
          jsonb_build_object('versao', ver, 'vendido', v, 'comissao', c, 'app', a, 'adiantado', adi, 'titulos', t, 'retida', r, 'compensado', k, 'a_pagar', c - k));
  PERFORM set_config('request.jwt.claims', coalesce(anterior_uid, ''), true);
  RETURN jsonb_build_object('ok', true, 'mudou', true, 'versao', ver, 'vendido_cents', v, 'comissao_cents', c, 'retida_cents', r,
                            'compensado_cents', k, 'a_pagar_consultora_cents', c - k);
END $$;

-- Gatilho no fim da transação: enxerga o acerto já completo (título criado, conferência gravada). Falha não derruba o acerto:
-- fica registrada em acerto_contabil (situacao 'erro') e aparece no Financeiro › Comissões para reprocessar.
CREATE OR REPLACE FUNCTION public.acerto_contabilizar_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ch text := CASE WHEN NEW.grupo_id IS NOT NULL THEN 'grupo:' || NEW.grupo_id ELSE NEW.id::text END;
BEGIN
  BEGIN
    PERFORM public.acerto_contabilizar(NEW.id);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO acerto_contabil AS ac (chave, pre_baixas, situacao, erro)
    VALUES (ch, ARRAY[NEW.id], 'erro', left(SQLERRM, 500))
    ON CONFLICT (chave) DO UPDATE SET situacao = 'erro', erro = EXCLUDED.erro, atualizado_em = now();
  END;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS zz_acerto_contabilizar ON public.kit_pre_baixas;
CREATE CONSTRAINT TRIGGER zz_acerto_contabilizar AFTER UPDATE ON public.kit_pre_baixas
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.title_id IS DISTINCT FROM NEW.title_id
        OR OLD.pendencia_title_id IS DISTINCT FROM NEW.pendencia_title_id OR OLD.vendido_final_cents IS DISTINCT FROM NEW.vendido_final_cents
        OR OLD.total_vendido_cents IS DISTINCT FROM NEW.total_vendido_cents OR OLD.comissao_cents IS DISTINCT FROM NEW.comissao_cents
        OR OLD.recebido_lardan_cents IS DISTINCT FROM NEW.recebido_lardan_cents OR OLD.adiantado_cents IS DISTINCT FROM NEW.adiantado_cents
        OR OLD.grupo_id IS DISTINCT FROM NEW.grupo_id)
  EXECUTE FUNCTION public.acerto_contabilizar_trg();

-- Reprocessar à mão (Financeiro): um acerto ou todos os que estão com erro/divergência
CREATE OR REPLACE FUNCTION public.acerto_contabil_reprocessar(_chave text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE x record; n int := 0; falhas int := 0;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'finance.settings.manage') THEN RAISE EXCEPTION 'Só o financeiro (configurações) reprocessa.' USING errcode = '42501'; END IF;
  FOR x IN SELECT ac.chave, ac.pre_baixas[1] pb FROM acerto_contabil ac WHERE (_chave IS NULL AND ac.situacao <> 'ok') OR ac.chave = _chave LOOP
    BEGIN
      PERFORM public.acerto_contabilizar(x.pb); n := n + 1;
    EXCEPTION WHEN OTHERS THEN
      falhas := falhas + 1;
      UPDATE acerto_contabil SET situacao = 'erro', erro = left(SQLERRM, 500), atualizado_em = now() WHERE chave = x.chave;
    END;
  END LOOP;
  RETURN jsonb_build_object('reprocessados', n, 'falhas', falhas);
END $$;

-- ─────────────── 4. comissões manuais antigas saem do DRE (guardadas) ───────────────
CREATE OR REPLACE FUNCTION public.comissoes_manuais_guardar()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE corte date; n int;
BEGIN
  SELECT min((fechada_em AT TIME ZONE 'America/Sao_Paulo')::date) INTO corte FROM kit_pre_baixas WHERE status NOT IN ('aberta', 'cancelada') AND fechada_em IS NOT NULL;
  IF corte IS NULL THEN RETURN jsonb_build_object('corte', NULL, 'guardadas', 0); END IF;
  UPDATE financial_titles t SET fora_dre_motivo = 'Comissão lançada à mão (Conta Azul "COMISSÃO CONSULTORAS"): substituída pela comissão automática dos acertos do Cloud desde '
                                  || to_char(corte, 'DD/MM/YYYY') || ' (0466).', fora_dre_em = now()
   WHERE t.fora_dre_motivo IS NULL AND t.direction = 'payable' AND t.status <> 'cancelado'
     AND coalesce(t.sistema_origem, '') NOT LIKE 'pre_baixa%'
     AND coalesce(t.competencia, t.emissao) >= corte
     AND EXISTS (SELECT 1 FROM chart_of_accounts ca WHERE ca.id = t.chart_account_id AND (ca.codigo = '4.3.2' OR ca.nome ILIKE '%comiss%consultor%'))
     AND NOT EXISTS (SELECT 1 FROM party_roles pr WHERE pr.party_id = t.party_id AND pr.role::text = 'representante' AND pr.ended_at IS NULL);
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'financeiro.comissoes_manuais_guardadas', 'financial_titles', NULL, jsonb_build_object('corte', corte, 'guardadas', n));
  RETURN jsonb_build_object('corte', corte, 'guardadas', n);
END $$;

-- Desfazer uma (volta ao DRE)
CREATE OR REPLACE FUNCTION public.comissao_manual_reincluir(_title uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_capability(auth.uid(), 'finance.settings.manage') THEN RAISE EXCEPTION 'Só o financeiro (configurações) altera.' USING errcode = '42501'; END IF;
  UPDATE financial_titles SET fora_dre_motivo = NULL, fora_dre_em = NULL WHERE id = _title AND fora_dre_motivo IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Título não está fora do DRE.'; END IF;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'financeiro.comissao_manual_reincluida', 'financial_titles', _title::text, '{}'::jsonb);
END $$;

-- SmallData: a comissão é o valor do acerto menos o que ela pagou (dinheiro + cheque + a prazo + boleto + cartão). Só vale quando
-- o pagamento foi registrado e dá uma porcentagem de comissão possível (até 50%); senão a tela mostra "pagamento não registrado".
CREATE OR REPLACE FUNCTION public.legado_comissao_confiavel(l legado_acertos_consultora)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT l.valor_cents > 0
     AND (coalesce(l.dinheiro_cents,0)+coalesce(l.cheque_cents,0)+coalesce(l.prazo_cents,0)+coalesce(l.boleto_cents,0)+coalesce(l.cartao_cents,0)) > 0
     AND (coalesce(l.dinheiro_cents,0)+coalesce(l.cheque_cents,0)+coalesce(l.prazo_cents,0)+coalesce(l.boleto_cents,0)+coalesce(l.cartao_cents,0)) <= l.valor_cents
     AND (l.valor_cents - (coalesce(l.dinheiro_cents,0)+coalesce(l.cheque_cents,0)+coalesce(l.prazo_cents,0)+coalesce(l.boleto_cents,0)+coalesce(l.cartao_cents,0))) * 2 <= l.valor_cents
$$;

-- ─────────────── 5. leitura para a tela Financeiro › Comissões ───────────────
-- Conferência mês a mês: comissão automática (Cloud), manuais guardadas, manuais que ainda contam e o histórico do SmallData.
CREATE OR REPLACE FUNCTION public.comissoes_dre_conferencia(_de date, _ate date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.rel_exigir();
  RETURN jsonb_build_object(
    'meses', (SELECT coalesce(jsonb_agg(x ORDER BY x.mes), '[]'::jsonb) FROM (
      SELECT m.mes,
        (SELECT coalesce(sum(t.valor_cents), 0) FROM financial_titles t WHERE t.sistema_origem = 'pre_baixa_comissao' AND t.status <> 'cancelado'
           AND to_char(coalesce(t.competencia, t.emissao), 'YYYY-MM') = m.mes) automatica_cents,
        (SELECT coalesce(sum(t.valor_cents), 0) FROM financial_titles t JOIN chart_of_accounts ca ON ca.id = t.chart_account_id
          WHERE t.direction = 'payable' AND t.status <> 'cancelado' AND coalesce(t.sistema_origem, '') NOT LIKE 'pre_baixa%' AND t.fora_dre_motivo IS NULL
            AND (ca.codigo = '4.3.2' OR ca.nome ILIKE '%comiss%consultor%') AND to_char(coalesce(t.competencia, t.emissao), 'YYYY-MM') = m.mes) manual_no_dre_cents,
        (SELECT coalesce(sum(t.valor_cents), 0) FROM financial_titles t WHERE t.fora_dre_motivo IS NOT NULL AND t.status <> 'cancelado'
           AND to_char(coalesce(t.competencia, t.emissao), 'YYYY-MM') = m.mes) manual_guardada_cents,
        (SELECT coalesce(sum(greatest(l.valor_cents - (coalesce(l.dinheiro_cents,0)+coalesce(l.cheque_cents,0)+coalesce(l.prazo_cents,0)+coalesce(l.boleto_cents,0)+coalesce(l.cartao_cents,0)), 0))
                  FILTER (WHERE public.legado_comissao_confiavel(l)), 0)
           FROM legado_acertos_consultora l WHERE l.tipo = 'remessa' AND to_char(l.data, 'YYYY-MM') = m.mes) smalldata_cents,
        (SELECT coalesce(sum(ac.vendido_cents), 0) FROM acerto_contabil ac WHERE ac.situacao = 'ok' AND to_char(ac.competencia, 'YYYY-MM') = m.mes) venda_cloud_cents
      FROM (SELECT to_char(g, 'YYYY-MM') mes FROM generate_series(date_trunc('month', _de)::date, _ate, interval '1 month') g) m) x),
    'pendentes', (SELECT coalesce(jsonb_agg(jsonb_build_object('chave', chave, 'situacao', situacao, 'erro', erro, 'competencia', competencia,
                    'comissao_cents', comissao_cents, 'atualizado_em', atualizado_em) ORDER BY atualizado_em DESC), '[]'::jsonb)
                    FROM acerto_contabil WHERE situacao <> 'ok'),
    'pode_reprocessar', public.has_capability(auth.uid(), 'finance.settings.manage'));
END $$;

-- Acertos e comissões do SmallData, cada um na data do acerto (sem a remessa que já foi para o Cloud e sem consultora interna)
CREATE OR REPLACE FUNCTION public.smalldata_acertos(_de date, _ate date, _remessa integer DEFAULT NULL, _busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(coalesce(_busca, '')), ''); res jsonb; tot jsonb; por jsonb;
BEGIN
  PERFORM public.rel_exigir();
  IF _de IS NULL OR _ate IS NULL OR _de > _ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  WITH a AS (
    SELECT l.*, coalesce(pp.display_name, lc.nome, 'Cód. ' || l.codcli) consultora, coalesce(pp.code, l.codcli::text) codigo, lc.party_id,
           lpr.nome praca, lre.nome representante,
           (coalesce(l.dinheiro_cents,0)+coalesce(l.cheque_cents,0)+coalesce(l.prazo_cents,0)+coalesce(l.boleto_cents,0)+coalesce(l.cartao_cents,0)) pago,
           public.legado_comissao_confiavel(l) confiavel,
           (SELECT string_agg('SD-' || m.remessa || '-' || m.codcli || '-' || m.kit, ' ' ORDER BY m.kit) FROM legado_maletas m
             WHERE m.remessa = l.remessa AND m.codcli = l.codcli AND m.tipo = 'remessa') vendas
      FROM legado_acertos_consultora l
      LEFT JOIN legado_consultoras lc ON lc.codcli = l.codcli LEFT JOIN parties pp ON pp.id = lc.party_id
      LEFT JOIN legado_remessas r ON r.numero = l.remessa LEFT JOIN legado_pracas lpr ON lpr.codigo = r.praca LEFT JOIN legado_representantes lre ON lre.codigo = r.representante
     WHERE l.tipo = 'remessa' AND l.data BETWEEN _de AND _ate AND l.valor_cents > 0 AND NOT coalesce(lc.interna, false)
       AND (_remessa IS NULL OR l.remessa = _remessa)
       AND NOT EXISTS (SELECT 1 FROM remessas rr JOIN kit_cycles k ON k.remessa_id = rr.id AND k.status <> 'cancelada' WHERE rr.numero = l.remessa)
       AND (b IS NULL OR coalesce(pp.display_name, lc.nome, '') ILIKE '%' || b || '%' OR l.codcli::text = b OR coalesce(pp.code, '') ILIKE b || '%'
            OR upper(b) LIKE 'SD-' || l.remessa || '-' || l.codcli || '%'))
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object('fonte', 'smalldata', 'data', data, 'remessa', remessa, 'codcli', codcli, 'consultora', consultora,
        'codigo', codigo, 'party_id', party_id, 'praca', praca, 'representante', representante, 'vendas', vendas, 'vendido_cents', valor_cents,
        'comissao_cents', CASE WHEN confiavel THEN valor_cents - pago END, 'pago_cents', pago, 'dinheiro_cents', coalesce(dinheiro_cents, 0),
        'cheque_cents', coalesce(cheque_cents, 0), 'prazo_cents', coalesce(prazo_cents, 0), 'boleto_cents', coalesce(boleto_cents, 0),
        'cartao_cents', coalesce(cartao_cents, 0), 'pagamento_registrado', pago > 0, 'confiavel', confiavel)
        ORDER BY data DESC, remessa DESC), '[]'::jsonb) FROM (SELECT * FROM a ORDER BY data DESC LIMIT 5000) z),
    (SELECT jsonb_build_object('acertos', count(*), 'vendido_cents', coalesce(sum(valor_cents), 0), 'pago_cents', coalesce(sum(pago), 0),
        'comissao_cents', coalesce(sum(valor_cents - pago) FILTER (WHERE confiavel), 0), 'sem_registro', count(*) FILTER (WHERE NOT confiavel),
        'dinheiro_cents', coalesce(sum(dinheiro_cents), 0), 'cheque_cents', coalesce(sum(cheque_cents), 0), 'prazo_cents', coalesce(sum(prazo_cents), 0),
        'boleto_cents', coalesce(sum(boleto_cents), 0), 'cartao_cents', coalesce(sum(cartao_cents), 0)) FROM a),
    (SELECT coalesce(jsonb_agg(jsonb_build_object('party_id', party_id, 'codcli', codcli, 'consultora', consultora, 'codigo', codigo, 'praca', praca,
        'representante', representante, 'acertos', n, 'remessas', remessas, 'vendido_cents', vend, 'comissao_cents', com, 'pct_medio',
        CASE WHEN vend_conf > 0 THEN round(100.0 * com / vend_conf, 1) END, 'sem_registro', sem, 'ultimo_acerto', ult) ORDER BY com DESC NULLS LAST), '[]'::jsonb)
       FROM (SELECT codcli, max(party_id::text)::uuid party_id, max(consultora) consultora, max(codigo) codigo, max(praca) praca, max(representante) representante,
                    count(*) n, string_agg(DISTINCT remessa::text, ', ') remessas, sum(valor_cents) vend,
                    sum(valor_cents - pago) FILTER (WHERE confiavel) com, sum(valor_cents) FILTER (WHERE confiavel) vend_conf,
                    count(*) FILTER (WHERE NOT confiavel) sem, max(data) ult
               FROM a GROUP BY codcli) y)
  INTO res, tot, por;
  RETURN jsonb_build_object('linhas', res, 'totais', tot, 'por_consultora', por);
END $$;

-- ─────────────── 6. permissões ───────────────
REVOKE ALL ON FUNCTION public.fin_conta_compensacao(uuid), public.acerto_contabilizar(uuid), public.acerto_contabilizar_trg(),
  public.comissoes_manuais_guardar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fin_conta_compensacao(uuid), public.acerto_contabilizar(uuid), public.comissoes_manuais_guardar() TO service_role;
REVOKE ALL ON FUNCTION public.acerto_contabil_reprocessar(text), public.comissao_manual_reincluir(uuid), public.comissoes_dre_conferencia(date, date),
  public.smalldata_acertos(date, date, integer, text), public.legado_comissao_confiavel(legado_acertos_consultora) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_contabil_reprocessar(text), public.comissao_manual_reincluir(uuid), public.comissoes_dre_conferencia(date, date),
  public.smalldata_acertos(date, date, integer, text), public.legado_comissao_confiavel(legado_acertos_consultora) TO authenticated, service_role;

-- ─────────────── 7. retroativo: todos os acertos do Cloud (decisão do Diego, 03/12/2026) ───────────────
DO $retro$
DECLARE x record; ok int := 0; erro int := 0;
BEGIN
  FOR x IN SELECT DISTINCT ON (coalesce('grupo:' || grupo_id, id::text)) id, coalesce('grupo:' || grupo_id, id::text) ch
             FROM kit_pre_baixas WHERE status NOT IN ('aberta', 'cancelada') ORDER BY coalesce('grupo:' || grupo_id, id::text), fechada_em LOOP
    BEGIN
      PERFORM public.acerto_contabilizar(x.id); ok := ok + 1;
    EXCEPTION WHEN OTHERS THEN
      erro := erro + 1;
      INSERT INTO acerto_contabil AS ac (chave, pre_baixas, situacao, erro) VALUES (x.ch, ARRAY[x.id], 'erro', left(SQLERRM, 500))
      ON CONFLICT (chave) DO UPDATE SET situacao = 'erro', erro = EXCLUDED.erro, atualizado_em = now();
    END;
  END LOOP;
  PERFORM public.comissoes_manuais_guardar();
  RAISE NOTICE '0466: % acerto(s) contabilizado(s), % com erro (ver acerto_contabil).', ok, erro;
END $retro$;

-- ─────────────── 8. Comissões por consultora: "paga" e "a pagar" vêm da conta a pagar da comissão (0466) ───────────────
-- paga = retida no acerto (compensação) ou paga pelo financeiro · a pagar = conta a pagar em aberto (a Lardan deve a ela)
CREATE OR REPLACE FUNCTION public.comissoes_consultoras(_de date, _ate date, _remessa integer DEFAULT NULL, _busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b text := nullif(btrim(_busca), ''); res jsonb; tot jsonb; mes jsonb;
BEGIN
  PERFORM public.rel_exigir();
  IF _de IS NULL OR _ate IS NULL OR _de > _ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  WITH v AS (
    SELECT vb.* FROM public.vendas_base(_de, _ate) vb
     WHERE (_remessa IS NULL OR vb.remessa = _remessa)
       AND (b IS NULL OR vb.consultora ILIKE '%' || b || '%' OR coalesce(vb.codigo, '') ILIKE b || '%' OR vb.venda ILIKE '%' || b || '%' OR vb.maleta ILIKE '%' || b || '%')),
  acs AS (
    SELECT DISTINCT ON (ac.chave) ac.chave, v.party_id, ac.situacao, ac.comissao_title_id,
           CASE WHEN ac.comissao_title_id IS NULL THEN 0 ELSE
             (SELECT public.fin_installment_saldo(i.id) FROM financial_installments i WHERE i.title_id = ac.comissao_title_id ORDER BY i.numero LIMIT 1) END a_pagar
      FROM v JOIN public.acerto_contabil ac ON v.pre_baixa_id = ANY (ac.pre_baixas)),
  ap AS (SELECT party_id, sum(a_pagar) FILTER (WHERE situacao <> 'erro') a_pagar, count(*) FILTER (WHERE situacao <> 'ok') pendentes FROM acs GROUP BY party_id),
  c AS (
    SELECT v.party_id, max(consultora) consultora, max(codigo) codigo, max(praca) praca, max(representante) representante,
           count(*) vendas, string_agg(DISTINCT remessa::text, ', ') remessas, sum(vendido_cents) vendido, sum(comissao_cents) comissao,
           max(comissao_pct) faixa_max, max(data) ultimo, max(coalesce(ap.a_pagar, 0)) a_pagar, max(coalesce(ap.pendentes, 0)) pendentes,
           count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM acs WHERE acs.party_id = v.party_id)) sem_lancamento
      FROM v LEFT JOIN ap ON ap.party_id = v.party_id GROUP BY v.party_id)
  SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('party_id', party_id, 'consultora', consultora, 'codigo', codigo, 'praca', praca,
             'representante', representante, 'vendas', vendas, 'remessas', remessas, 'vendido_cents', vendido, 'comissao_cents', comissao,
             'comissao_paga_cents', comissao - a_pagar, 'comissao_a_pagar_cents', a_pagar, 'comissao_a_liberar_cents', a_pagar,
             'pendentes', pendentes, 'pct_medio', CASE WHEN vendido > 0 THEN round(100.0 * comissao / vendido, 1) END, 'faixa_max', faixa_max,
             'ultimo_acerto', ultimo, 'fonte', 'cloud') ORDER BY comissao DESC), '[]'::jsonb) FROM c),
         (SELECT jsonb_build_object('consultoras', count(*), 'vendido_cents', coalesce(sum(vendido), 0), 'comissao_cents', coalesce(sum(comissao), 0),
             'comissao_paga_cents', coalesce(sum(comissao - a_pagar), 0), 'comissao_a_pagar_cents', coalesce(sum(a_pagar), 0),
             'comissao_a_liberar_cents', coalesce(sum(a_pagar), 0), 'pendentes', coalesce(sum(pendentes), 0),
             'pct_medio', CASE WHEN sum(vendido) > 0 THEN round(100.0 * sum(comissao) / sum(vendido), 1) END) FROM c),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('mes', m, 'vendido_cents', vd, 'comissao_cents', cm) ORDER BY m), '[]'::jsonb)
            FROM (SELECT to_char(data, 'YYYY-MM') m, sum(vendido_cents) vd, sum(comissao_cents) cm FROM v GROUP BY 1) x)
    INTO res, tot, mes;
  RETURN jsonb_build_object('linhas', res, 'totais', tot, 'por_mes', mes,
    'faixas', coalesce((SELECT jsonb_agg(jsonb_build_object('min_cents', min_vendido_cents, 'percentual', percentual) ORDER BY min_vendido_cents) FROM consultora_comissao_faixas), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.comissoes_consultoras(date, date, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.comissoes_consultoras(date, date, integer, text) TO authenticated;