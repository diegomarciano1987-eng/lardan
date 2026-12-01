-- 0441 — Diego, 01/12/2026: no site o teste (DISC) nunca impede; só o score segura a candidata para o Daniel.
-- A Lara pede a data de nascimento a quem se candidatou antes de o campo ser obrigatório.

-- 1. Regra por idade aplicada sobre a consulta já feita (sem nova consulta paga)
CREATE OR REPLACE FUNCTION public.candidatura_credito_reaplicar(_lead uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE l leads; c candidatura_credito_consultas; v_idade int; v_min int; v_res text; v_mot text;
BEGIN
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL OR l.data_nascimento IS NULL THEN RETURN jsonb_build_object('mudou', false); END IF;
  SELECT * INTO c FROM candidatura_credito_consultas
   WHERE lead_id = _lead AND consultado_em >= now() - interval '30 days' ORDER BY consultado_em DESC LIMIT 1 FOR UPDATE;
  IF c.id IS NULL OR c.situacao <> 'ok' OR c.score IS NULL OR c.idade IS NOT NULL THEN RETURN jsonb_build_object('mudou', false); END IF;
  v_idade := public.candidatura_idade(l.data_nascimento);
  SELECT score_min INTO v_min FROM candidatura_credito_regras WHERE v_idade BETWEEN idade_min AND idade_max ORDER BY idade_min LIMIT 1;
  IF v_idade < 18 THEN v_res := 'revisar'; v_mot := 'Candidata com ' || v_idade || ' anos: menor de idade.';
  ELSIF v_min IS NULL THEN v_res := 'revisar'; v_mot := 'Não há regra cadastrada para ' || v_idade || ' anos.';
  ELSIF c.score >= v_min THEN v_res := 'aprovada_regra'; v_mot := 'Score ' || c.score || ' ≥ ' || v_min || ' (mínimo para ' || v_idade || ' anos).';
  ELSE v_res := 'revisar'; v_mot := 'Score ' || c.score || ' abaixo de ' || v_min || ' (mínimo para ' || v_idade || ' anos).';
  END IF;
  UPDATE candidatura_credito_consultas SET idade = v_idade, score_minimo = v_min, resultado = v_res, motivo = v_mot WHERE id = c.id;
  PERFORM public.crm_log(_lead, 'credito', 'Regra de crédito aplicada com a data de nascimento: ' ||
    CASE v_res WHEN 'aprovada_regra' THEN 'dentro da regra' ELSE 'revisar' END, v_mot, '{}'::jsonb, NULL);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (NULL, 'candidatura.credito_regra_reaplicada', 'leads', _lead::text,
          jsonb_build_object('consulta', c.id, 'antes', jsonb_build_object('resultado', c.resultado, 'motivo', c.motivo),
                             'depois', jsonb_build_object('resultado', v_res, 'motivo', v_mot, 'idade', v_idade, 'score_minimo', v_min)));
  RETURN jsonb_build_object('mudou', true, 'resultado', v_res, 'motivo', v_mot);
END $function$;

-- 2. Decisão: no site só o crédito segura; o teste vira observação
CREATE OR REPLACE FUNCTION public.captacao_decidir(_lead uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  l leads; t candidatura_testes; c candidatura_credito_consultas; mot text[] := '{}'; obs text[] := '{}'; v_cor text; v_alertas text[];
  v_dec text; v_docs boolean; v_from uuid; v_para uuid; v_id uuid; v_nasc date; v_site boolean;
BEGIN
  SELECT * INTO l FROM leads WHERE id = _lead FOR UPDATE;
  IF l.id IS NULL THEN RAISE EXCEPTION 'Candidatura não encontrada.'; END IF;
  IF l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('decisao', 'ignorada', 'motivo', 'candidatura já encerrada');
  END IF;
  IF public.crm_lead_maleta(l) IS NOT NULL THEN
    RETURN jsonb_build_object('decisao', 'ignorada', 'motivo', 'candidata já tem maleta');
  END IF;
  SELECT * INTO t FROM candidatura_testes WHERE lead_id = _lead AND cancelado_em IS NULL AND concluido_em IS NOT NULL
   ORDER BY concluido_em DESC LIMIT 1;
  IF t.id IS NULL THEN RETURN jsonb_build_object('decisao', 'aguardando', 'motivo', 'teste não concluído'); END IF;
  -- 0441: a data de nascimento pode ter chegado depois da consulta; a regra por idade vale sobre o score já consultado
  PERFORM public.candidatura_credito_reaplicar(_lead);
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND consultado_em >= now() - interval '30 days'
   ORDER BY consultado_em DESC LIMIT 1;
  IF c.id IS NULL THEN RETURN jsonb_build_object('decisao', 'aguardando', 'motivo', 'sem consulta de crédito'); END IF;

  v_site := public.captacao_canal(l) = 'site';
  v_cor := coalesce(t.resultado->>'semaforo_final', t.resultado->>'semaforo_base');
  v_alertas := coalesce(ARRAY(SELECT jsonb_array_elements_text(coalesce(t.resultado->'alertas', '[]'::jsonb))), '{}');
  v_nasc := coalesce(l.data_nascimento, (SELECT birth_date FROM parties WHERE id = l.party_id));

  -- o que o teste mostrou: no site é só observação (0441); no representante segue como motivo de análise
  IF coalesce(v_cor, '') <> 'verde' THEN obs := array_append(obs, ('Semáforo do teste ' || coalesce(v_cor, 'sem cor'))::text); END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_alertas) a WHERE a LIKE 'critico_%') THEN obs := array_append(obs, 'Sinal crítico no teste (dinheiro e combinados)'::text); END IF;
  IF 'disc_rapido' = ANY (v_alertas) THEN obs := array_append(obs, 'Respostas rápidas demais no perfil'::text); END IF;
  IF 'cpf_declarado_nao' = ANY (v_alertas) AND (coalesce(c.protestos_qtd, 0) > 0 OR coalesce(c.debitos_qtd, 0) > 0) THEN
    obs := array_append(obs, 'Disse que não tem restrição, mas a consulta mostrou protesto ou débito'::text);
  END IF;

  IF c.resultado <> 'aprovada_regra' THEN mot := array_append(mot, ('Crédito: ' || c.motivo)::text); END IF;
  IF v_site THEN
    IF coalesce(l.cpf_digits, '') !~ '^[0-9]{11}$' OR v_nasc IS NULL THEN
      mot := array_append(mot, 'Dados incompletos na candidatura (CPF ou data de nascimento)'::text);
    END IF;
  ELSE
    mot := mot || obs;
    IF coalesce(l.cpf_digits, '') !~ '^[0-9]{11}$' OR v_nasc IS NULL OR coalesce(l.whatsapp_norm, '') = '' OR coalesce(btrim(l.city), '') = '' THEN
      mot := array_append(mot, 'Dados incompletos na candidatura'::text);
    END IF;
  END IF;

  v_dec := CASE WHEN cardinality(mot) = 0 THEN 'aprovada_automatica' ELSE 'revisao' END;
  v_docs := EXISTS (SELECT 1 FROM candidatura_documentos_link d WHERE d.lead_id = _lead AND d.finalizado_em IS NOT NULL);
  INSERT INTO captacao_decisoes (lead_id, decisao, motivos, semaforo, score, score_minimo, teste_id, credito_id)
  VALUES (_lead, v_dec, mot, v_cor, c.score, c.score_minimo, t.id, c.id) RETURNING id INTO v_id;

  IF v_dec = 'aprovada_automatica' AND v_docs THEN
    PERFORM public.captacao_aprovar_interno(_lead, NULL, 'Aprovada automaticamente na Captação (crédito dentro da regra + documentos)', true);
  ELSE
    v_from := l.stage_id;
    SELECT id INTO v_para FROM candidatura_stages WHERE key = CASE WHEN v_dec = 'aprovada_automatica' THEN 'documentacao' ELSE 'avaliacao' END AND is_active;
    UPDATE leads SET status = 'em_analise', stage_id = coalesce(v_para, stage_id),
           stage_entered_at = CASE WHEN v_para IS NOT NULL AND v_para IS DISTINCT FROM stage_id THEN now() ELSE stage_entered_at END,
           updated_at = now()
     WHERE id = _lead;
    IF v_para IS NOT NULL AND v_para IS DISTINCT FROM v_from THEN
      INSERT INTO candidatura_stage_history (lead_id, from_stage_id, to_stage_id, actor_id, note)
      VALUES (_lead, v_from, v_para, NULL, CASE WHEN v_dec = 'aprovada_automatica' THEN 'Pré-aprovada: aguardando documentos' ELSE 'Análise' END);
    END IF;
    IF v_dec = 'aprovada_automatica' THEN
      PERFORM public.crm_log(_lead, 'analise', 'Pré-aprovada: crédito dentro da regra; aprova sozinha quando os documentos chegarem',
        CASE WHEN v_site AND cardinality(obs) > 0 THEN 'Observações do teste (não seguram a candidata): ' || array_to_string(obs, ' · ') END,
        jsonb_build_object('decisao', v_id), NULL);
    ELSE
      PERFORM public.crm_log(_lead, 'analise', 'Foi para a análise (Daniel ou o representante dela)', array_to_string(mot, ' · '),
        jsonb_build_object('decisao', v_id), NULL);
    END IF;
    -- 0427: documentos só para quem passou na regra; na Análise uma pessoa decide se pede
    IF NOT v_docs AND v_dec = 'aprovada_automatica' THEN
      PERFORM public.candidatura_documentos_link_garantir(_lead);
      PERFORM public.lara_pre_aprovada(_lead);
    END IF;
  END IF;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (NULL, 'captacao.decisao', 'leads', _lead::text,
          jsonb_build_object('decisao', v_dec, 'motivos', mot, 'observacoes_teste', obs, 'id', v_id, 'documentos', v_docs));
  RETURN jsonb_build_object('decisao', v_dec, 'motivos', mot, 'observacoes_teste', obs, 'id', v_id, 'documentos', v_docs);
END $function$;

-- 3. Lara pede a data de nascimento
ALTER TABLE public.lara_conversas DROP CONSTRAINT lara_conversas_estado_check;
ALTER TABLE public.lara_conversas ADD CONSTRAINT lara_conversas_estado_check
  CHECK (estado = ANY (ARRAY['nova'::text, 'msg1'::text, 'msg2'::text, 'teste'::text, 'lembrete'::text, 'teste_feito'::text, 'pensando'::text,
                             'desistiu'::text, 'expirada'::text, 'aprovada'::text, 'recusada'::text, 'revisao_pedida'::text, 'cpf'::text, 'nascimento'::text]));

CREATE TABLE IF NOT EXISTS public.lara_nascimento_pedidos (
  lead_id uuid PRIMARY KEY REFERENCES public.leads(id) ON DELETE CASCADE,
  pedido_em timestamptz NOT NULL DEFAULT now(),
  via text NOT NULL CHECK (via IN ('texto', 'template')),
  tentativas integer NOT NULL DEFAULT 0,
  resultado text NOT NULL DEFAULT 'aguardando'
    CHECK (resultado IN ('aguardando', 'informada', 'invalida', 'menor', 'sem_resposta', 'pessoa')),
  respondido_em timestamptz
);
GRANT ALL ON public.lara_nascimento_pedidos TO service_role;
ALTER TABLE public.lara_nascimento_pedidos ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.lara_nascimento_pedidos IS '0441: um pedido de data de nascimento da Lara por candidata; só rotinas do servidor (sem políticas).';

CREATE OR REPLACE FUNCTION public.lara_nascimento_situacao(_lead uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE l leads; c lara_conversas; u candidatura_credito_consultas;
BEGIN
  IF NOT public.lara_ativa() THEN RETURN jsonb_build_object('pode', false, 'motivo', 'lara_desligada'); END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL OR l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN RETURN jsonb_build_object('pode', false, 'motivo', 'encerrada'); END IF;
  IF public.captacao_canal(l) <> 'site' THEN RETURN jsonb_build_object('pode', false, 'motivo', 'representante'); END IF;
  IF l.data_nascimento IS NOT NULL THEN RETURN jsonb_build_object('pode', false, 'motivo', 'ja_tem'); END IF;
  SELECT * INTO c FROM lara_conversas WHERE lead_id = _lead;
  IF c.lead_id IS NULL THEN RETURN jsonb_build_object('pode', false, 'motivo', 'sem_conversa'); END IF;
  IF c.opt_out THEN RETURN jsonb_build_object('pode', false, 'motivo', 'opt_out'); END IF;
  IF c.humano THEN RETURN jsonb_build_object('pode', false, 'motivo', 'pessoa'); END IF;
  IF c.estado = 'cpf' THEN RETURN jsonb_build_object('pode', false, 'motivo', 'confirmando_cpf'); END IF;
  IF EXISTS (SELECT 1 FROM lara_nascimento_pedidos p WHERE p.lead_id = _lead) THEN RETURN jsonb_build_object('pode', false, 'motivo', 'ja_pedido'); END IF;
  -- só incomoda a candidata quando a data é o que falta: consulta feita, com score
  SELECT * INTO u FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  IF u.id IS NULL OR u.situacao <> 'ok' OR u.consultado_em < now() - interval '30 days' THEN
    RETURN jsonb_build_object('pode', false, 'motivo', 'sem_motivo');
  END IF;
  RETURN jsonb_build_object('pode', true, 'nome', public.lara_primeiro_nome(l), 'wa', c.wa_id,
    'janela_aberta', coalesce(c.ultima_entrada_em > now() - interval '23 hours 30 minutes', false));
END $function$;

CREATE OR REPLACE FUNCTION public.lara_nascimento_pendentes(_n integer DEFAULT 10)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object('lead', x.lead_id, 'nome', x.s->>'nome', 'wa', x.s->>'wa',
                                               'janela_aberta', (x.s->>'janela_aberta')::boolean)), '[]'::jsonb)
    FROM (
      SELECT y.lead_id, y.s FROM (
        SELECT c.lead_id, public.lara_nascimento_situacao(c.lead_id) s
          FROM lara_conversas c JOIN leads l ON l.id = c.lead_id
         WHERE NOT c.humano AND NOT c.opt_out AND c.estado <> 'cpf'
           AND l.data_nascimento IS NULL AND l.outcome = 'aberta' AND l.archived_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM lara_nascimento_pedidos p WHERE p.lead_id = c.lead_id)
           AND EXISTS (SELECT 1 FROM candidatura_credito_consultas q
                        WHERE q.lead_id = c.lead_id AND q.situacao = 'ok' AND q.consultado_em >= now() - interval '30 days')
         ORDER BY c.atualizado_em DESC
         LIMIT 50
      ) y WHERE (y.s->>'pode')::boolean
      LIMIT greatest(1, least(coalesce(_n, 10), 50))
    ) x
$function$;

CREATE OR REPLACE FUNCTION public.lara_nascimento_pedir(_lead uuid, _via text, _conteudo jsonb, _registro text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE s jsonb; v_ok integer;
BEGIN
  IF _via NOT IN ('texto', 'template') THEN RAISE EXCEPTION 'via_invalida'; END IF;
  PERFORM 1 FROM lara_conversas WHERE lead_id = _lead FOR UPDATE;
  s := public.lara_nascimento_situacao(_lead);
  IF NOT coalesce((s->>'pode')::boolean, false) THEN RETURN false; END IF;
  IF _via = 'texto' AND NOT coalesce((s->>'janela_aberta')::boolean, false) THEN RETURN false; END IF;
  INSERT INTO lara_nascimento_pedidos (lead_id, via) VALUES (_lead, _via) ON CONFLICT (lead_id) DO NOTHING;
  GET DIAGNOSTICS v_ok = ROW_COUNT;
  IF v_ok = 0 THEN RETURN false; END IF;
  PERFORM public.lara_enfileirar(_lead, s->>'wa', _via, _conteudo, _registro, 'nascimento:' || _lead::text);
  UPDATE lara_conversas SET estado = 'nascimento', proxima_acao_em = now() + interval '24 hours', atualizado_em = now() WHERE lead_id = _lead;
  PERFORM public.crm_log(_lead, 'whatsapp', 'Lara pediu a data de nascimento da candidata',
    'O cadastro veio sem a data e a regra de crédito depende da idade. Sem resposta em 24 h, a conversa vai para uma pessoa.', '{}'::jsonb, NULL);
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.lara_nascimento_resposta(_lead uuid, _data text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE p lara_nascimento_pedidos; v_d date; v_idade int;
BEGIN
  SELECT * INTO p FROM lara_nascimento_pedidos WHERE lead_id = _lead FOR UPDATE;
  IF p.lead_id IS NULL OR p.resultado <> 'aguardando' THEN RETURN jsonb_build_object('resultado', 'fora'); END IF;
  IF coalesce(_data, '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    BEGIN v_d := _data::date; EXCEPTION WHEN others THEN v_d := NULL; END;
  END IF;
  v_idade := public.candidatura_idade(v_d);

  IF v_d IS NULL OR v_d > current_date OR v_idade > 100 THEN
    IF p.tentativas >= 1 THEN
      UPDATE lara_nascimento_pedidos SET tentativas = tentativas + 1, resultado = 'invalida', respondido_em = now() WHERE lead_id = _lead;
      PERFORM public.lara_transicao(_lead, 'teste_feito', NULL, true, 'Não conseguiu informar a data de nascimento pelo WhatsApp');
      RETURN jsonb_build_object('resultado', 'invalida_final');
    END IF;
    UPDATE lara_nascimento_pedidos SET tentativas = tentativas + 1 WHERE lead_id = _lead;
    UPDATE lara_conversas SET proxima_acao_em = now() + interval '24 hours', atualizado_em = now() WHERE lead_id = _lead;
    RETURN jsonb_build_object('resultado', 'invalida');
  END IF;

  IF v_idade < 18 THEN
    UPDATE lara_nascimento_pedidos SET resultado = 'menor', respondido_em = now() WHERE lead_id = _lead;
    PERFORM public.lara_transicao(_lead, 'teste_feito', NULL, true, 'Informou data de nascimento de menor de 18 anos');
    RETURN jsonb_build_object('resultado', 'menor');
  END IF;

  UPDATE leads SET data_nascimento = v_d WHERE id = _lead AND data_nascimento IS NULL;
  UPDATE lara_nascimento_pedidos SET resultado = 'informada', respondido_em = now() WHERE lead_id = _lead;
  UPDATE lara_conversas SET estado = 'teste_feito', proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = _lead;
  PERFORM public.crm_log(_lead, 'whatsapp', 'Candidata informou a data de nascimento pelo WhatsApp',
    v_idade || ' anos. A regra de crédito por idade foi aplicada e a decisão voltou para a fila.', '{}'::jsonb, NULL);
  PERFORM public.candidatura_credito_reaplicar(_lead);
  INSERT INTO captacao_fila (lead_id, proxima_em, tentativas) VALUES (_lead, now(), 0)
  ON CONFLICT (lead_id) DO UPDATE SET feito_em = NULL, tentativas = 0, proxima_em = now(), erro = NULL;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (NULL, 'candidatura.nascimento_informado_lara', 'leads', _lead::text, jsonb_build_object('idade', v_idade, 'origem', 'whatsapp'));
  RETURN jsonb_build_object('resultado', 'informada');
END $function$;

CREATE OR REPLACE FUNCTION public.lara_nascimento_prazos()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT c.lead_id, c.humano FROM lara_conversas c
            WHERE c.estado = 'nascimento' AND c.proxima_acao_em <= now()
            ORDER BY c.proxima_acao_em LIMIT 100 FOR UPDATE SKIP LOCKED LOOP
    UPDATE lara_nascimento_pedidos SET resultado = CASE WHEN r.humano THEN 'pessoa' ELSE 'sem_resposta' END, respondido_em = now()
     WHERE lead_id = r.lead_id AND resultado = 'aguardando';
    PERFORM public.lara_transicao(r.lead_id, 'teste_feito', NULL, true,
      CASE WHEN r.humano THEN NULL ELSE 'Não respondeu o pedido da data de nascimento em 24 h' END);
    n := n + 1;
  END LOOP;
  RETURN n;
END $function$;

-- 4. Só o servidor executa
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.candidatura_credito_reaplicar(uuid)', 'public.captacao_decidir(uuid)', 'public.lara_nascimento_situacao(uuid)',
    'public.lara_nascimento_pendentes(integer)', 'public.lara_nascimento_pedir(uuid, text, jsonb, text)',
    'public.lara_nascimento_resposta(uuid, text)', 'public.lara_nascimento_prazos()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;