-- 0428 — Candidatura que volta pelo site, Lara que não trava, busca certa e ordem da fila (Diego, 28/11/2026).
-- Caso real: a Cinthia preencheu o Seja Lardan com um CPF que já estava num lead de teste arquivado
-- ("TESTE SMALLDATA DO MÊS", 12/11). O sistema tratou como reenvio: manteve o nome antigo, deixou o lead
-- arquivado (sumiu do Kanban/Fila), não gerou o teste e não chamou a Lara.
--   1. captacao_reenvio: reenvio de quem não foi aprovada reabre o lead (arquivado/encerrado → Nova candidatura),
--      atualiza nome e contato com o envio novo e arquiva (cancela) testes antigos para ela fazer o teste dela.
--      Lead aberto só é atualizado quando o WhatsApp ou o e-mail batem (mesma pessoa); senão só registra.
--      Aprovada / com maleta: nada muda, só registra.
--   2. candidatura_teste_site: devolve o teste em aberto da própria candidata ou cria um novo quando os antigos foram cancelados.
--   3. lara_iniciar: recomeça a conversa de lead reaberto (sem mensagem enviada ou conversa encerrada);
--      lara_iniciar_registrado grava na ficha o motivo quando a Lara não começa; lara_iniciar_pendentes (rotina de 1 min)
--      começa quem ficou sem conversa nas últimas 24 h.
--   4. Busca: "ana" não traz mais todo mundo (WhatsApp vazio batia com tudo); sem acento; CPF; todas as palavras do nome.
--   5. Ordem: Fila, Kanban e Lista aceitam _f.ordem = prioridade | novos | antigos.
-- Nada é apagado. Roda duas vezes sem erro.

-- 1. Reenvio --------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.captacao_reenvio(_protocolo text, _payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  l leads;
  v_wa text := regexp_replace(coalesce(_payload->>'whatsapp', ''), '\D', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(_payload->>'email', ''))), '');
  v_first text := left(btrim(coalesce(_payload->>'first_name', '')), 80);
  v_last text := left(btrim(coalesce(_payload->>'last_name', '')), 120);
  v_reabrir boolean;
  v_mesma boolean;
  v_nova uuid;
  v_antes jsonb;
  v_teste_ok boolean;
BEGIN
  SELECT * INTO l FROM leads WHERE protocol = _protocolo FOR UPDATE;
  IF l.id IS NULL THEN RETURN jsonb_build_object('aberta', false, 'reaberta', false, 'motivo', 'sem_candidatura'); END IF;

  IF l.outcome = 'ganha' OR public.crm_lead_maleta(l) IS NOT NULL THEN
    PERFORM public.crm_log(l.id, 'submissao', 'Reenvio de quem já foi aprovada',
      'A candidatura não foi alterada. Confira com a equipe se ela precisa de algo.', jsonb_build_object('reenvio', true), NULL);
    RETURN jsonb_build_object('aberta', false, 'reaberta', false, 'motivo', 'ja_aprovada');
  END IF;

  v_reabrir := l.archived_at IS NOT NULL OR l.outcome <> 'aberta';
  v_mesma := (length(v_wa) >= 10 AND l.whatsapp_norm = v_wa) OR (v_email IS NOT NULL AND l.email_norm = v_email);

  IF NOT v_reabrir AND NOT v_mesma THEN
    -- Candidatura em andamento com o mesmo CPF e outro contato: não troca os dados de quem cadastrou primeiro.
    PERFORM public.crm_log(l.id, 'submissao', 'Reenvio com o mesmo CPF e outro contato',
      'Os dados não foram trocados porque o WhatsApp e o e-mail não batem com o cadastro. Confira com a candidata.',
      jsonb_build_object('reenvio', true), NULL);
    RETURN jsonb_build_object('aberta', true, 'reaberta', false, 'mesmo_contato', false, 'motivo', 'contato_diferente');
  END IF;

  v_antes := jsonb_build_object('nome', l.full_name, 'whatsapp', l.whatsapp, 'email', l.email, 'cidade', l.city, 'uf', l.uf,
                                'arquivada_em', l.archived_at, 'desfecho', l.outcome);

  UPDATE leads SET
    first_name = CASE WHEN length(v_first) >= 2 THEN v_first ELSE first_name END,
    last_name = CASE WHEN length(v_last) >= 2 THEN v_last ELSE last_name END,
    full_name = CASE WHEN length(v_first) >= 2 AND length(v_last) >= 2 THEN left(btrim(v_first || ' ' || v_last), 160) ELSE full_name END,
    whatsapp = CASE WHEN length(v_wa) >= 10 THEN left(btrim(_payload->>'whatsapp'), 32) ELSE whatsapp END,
    email = coalesce(v_email, email),
    street = coalesce(nullif(left(btrim(_payload->>'street'), 200), ''), street),
    street_number = CASE WHEN (_payload->>'no_number')::boolean IS TRUE THEN NULL
                         ELSE coalesce(nullif(left(btrim(_payload->>'street_number'), 20), ''), street_number) END,
    no_number = coalesce((_payload->>'no_number')::boolean, no_number),
    city = coalesce(nullif(left(btrim(_payload->>'city'), 120), ''), city),
    uf = coalesce(nullif(upper(_payload->>'uf'), ''), uf),
    postal_code = coalesce(nullif(left(btrim(_payload->>'postal_code'), 20), ''), postal_code),
    availability = coalesce(nullif(btrim(_payload->>'availability'), ''), availability),
    experience = coalesce(nullif(btrim(_payload->>'experience'), ''), experience),
    dream = coalesce(nullif(left(btrim(_payload->>'dream'), 300), ''), dream),
    dream_value_cents = coalesce(CASE WHEN coalesce(_payload->>'dream_value_cents', '') ~ '^[0-9]{1,12}$'
                                      THEN (_payload->>'dream_value_cents')::bigint END, dream_value_cents),
    marketing_consent = coalesce((_payload->>'marketing_consent')::boolean, marketing_consent),
    updated_at = now()
  WHERE id = l.id;

  IF v_reabrir THEN
    SELECT id INTO v_nova FROM candidatura_stages WHERE key = 'nova' AND is_active LIMIT 1;
    UPDATE leads SET archived_at = NULL, outcome = 'aberta', lost_at = NULL, lost_reason_id = NULL, lost_notes = NULL,
            first_response_at = NULL, next_followup_at = NULL,
           stage_id = coalesce(v_nova, stage_id), stage_entered_at = now(), updated_at = now()
     WHERE id = l.id;
    IF v_nova IS NOT NULL AND v_nova IS DISTINCT FROM l.stage_id THEN
      INSERT INTO candidatura_stage_history (lead_id, from_stage_id, to_stage_id, actor_id, note)
      VALUES (l.id, l.stage_id, v_nova, NULL, 'Reaberta: a candidata enviou o formulário de novo');
    END IF;
    -- Testes antigos ficam guardados, mas não valem para a candidatura nova.
    UPDATE candidatura_testes SET cancelado_em = now(), atualizado_em = now() WHERE lead_id = l.id AND cancelado_em IS NULL;
    UPDATE candidatura_assessments SET status = 'nao_realizado', completed_at = NULL, result_reference = NULL,
           metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('reaberta_em', now()), updated_at = now()
     WHERE lead_id = l.id AND assessment_type = 'disc';
    PERFORM public.crm_log(l.id, 'submissao', 'Candidatura reaberta: enviou o formulário de novo',
      'Estava ' || CASE WHEN l.archived_at IS NOT NULL THEN 'arquivada' ELSE 'encerrada (' || l.outcome || ')' END
        || '. Nome e contato atualizados com o envio novo; testes antigos arquivados.',
      jsonb_build_object('antes', v_antes, 'reenvio', true), NULL);
  ELSE
    PERFORM public.crm_log(l.id, 'submissao', 'Dados atualizados pelo reenvio do site',
      'Mesma pessoa (WhatsApp ou e-mail igual). Os dados novos substituíram os anteriores.',
      jsonb_build_object('antes', v_antes, 'reenvio', true), NULL);
  END IF;

  SELECT EXISTS (SELECT 1 FROM candidatura_testes WHERE lead_id = l.id AND concluido_em IS NOT NULL AND cancelado_em IS NULL)
    INTO v_teste_ok;
  RETURN jsonb_build_object('aberta', true, 'reaberta', v_reabrir, 'mesmo_contato', true, 'teste_concluido', v_teste_ok);
END $$;
REVOKE ALL ON FUNCTION public.captacao_reenvio(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captacao_reenvio(text, jsonb) TO service_role;

-- 2. Teste do site: o da própria candidata ou um novo quando os antigos foram cancelados -------------------
CREATE OR REPLACE FUNCTION public.candidatura_teste_site(_protocolo text, _site jsonb, _aceite text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_lead uuid; v_token text; v_dias int; v_t candidatura_testes;
BEGIN
  SELECT id INTO v_lead FROM public.leads WHERE protocol = _protocolo;
  IF v_lead IS NULL THEN RAISE EXCEPTION 'candidatura_inexistente'; END IF;
  -- Já fez o teste (e ele vale): nada a responder.
  IF EXISTS (SELECT 1 FROM public.candidatura_testes WHERE lead_id = v_lead AND concluido_em IS NOT NULL AND cancelado_em IS NULL) THEN
    RETURN NULL;
  END IF;
  -- Teste em aberto e no prazo: continua o mesmo (só chega aqui quem é a própria candidata; ver captacao_reenvio).
  SELECT * INTO v_t FROM public.candidatura_testes
   WHERE lead_id = v_lead AND concluido_em IS NULL AND cancelado_em IS NULL AND expira_em > now()
   ORDER BY criado_em DESC LIMIT 1;
  IF v_t.id IS NOT NULL THEN
    UPDATE public.candidatura_testes SET aceite_em = coalesce(aceite_em, now()), aceite_texto = coalesce(aceite_texto, left(_aceite, 400)),
           atualizado_em = now() WHERE id = v_t.id;
    RETURN v_t.token;
  END IF;
  SELECT coalesce((params->>'validade_dias')::int, 15) INTO v_dias FROM public.candidatura_teste_config ORDER BY criado_em DESC LIMIT 1;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.candidatura_testes (lead_id, token, origem, expira_em, aceite_em, aceite_texto, respostas)
  VALUES (v_lead, v_token, 'site', now() + make_interval(days => coalesce(v_dias, 15)), now(), left(_aceite, 400),
          jsonb_strip_nulls(jsonb_build_object('experiencia_venda', _site->>'experiencia_venda', 'horas_semana', _site->>'horas_semana')));
  RETURN v_token;
END $$;
REVOKE ALL ON FUNCTION public.candidatura_teste_site(text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.candidatura_teste_site(text, jsonb, text) TO service_role;

-- 3. Lara -----------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lara_iniciar(_lead uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE l leads; c lara_conversas; v_wa text; v_nome text; v_sonho text; v_chave text;
BEGIN
  IF NOT public.lara_ativa() THEN RETURN jsonb_build_object('iniciada', false, 'motivo', 'lara_desligada'); END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL THEN RETURN jsonb_build_object('iniciada', false, 'motivo', 'sem_candidatura'); END IF;
  IF public.captacao_canal(l) <> 'site' OR l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('iniciada', false, 'motivo', 'fora_do_site_ou_encerrada');
  END IF;
  SELECT * INTO c FROM lara_conversas WHERE lead_id = _lead FOR UPDATE;
  IF c.lead_id IS NOT NULL THEN
    IF c.opt_out THEN RETURN jsonb_build_object('iniciada', false, 'motivo', 'pediu_para_nao_receber'); END IF;
    -- 0428: só recomeça a conversa de uma candidatura reaberta depois dela (lead voltou para Nova candidatura
    -- depois da última mudança da conversa) e sem mensagem enviada desde então. Chamar duas vezes continua idempotente.
    IF NOT (c.atualizado_em < coalesce(l.stage_entered_at, l.created_at)
            AND NOT EXISTS (SELECT 1 FROM lara_mensagens m WHERE m.lead_id = _lead AND m.direcao = 'saida' AND m.status <> 'falhou'
                              AND m.criado_em > coalesce(l.stage_entered_at, l.created_at))) THEN
      RETURN jsonb_build_object('iniciada', false, 'motivo', 'ja_existe');
    END IF;
  END IF;
  v_wa := public.lara_wa(l.whatsapp_norm);
  IF v_wa IS NULL THEN RETURN jsonb_build_object('iniciada', false, 'motivo', 'whatsapp_invalido'); END IF;
  IF EXISTS (SELECT 1 FROM lara_conversas oc JOIN leads o ON o.id = oc.lead_id
              WHERE public.lara_tel_chave(oc.wa_id) = public.lara_tel_chave(v_wa) AND o.outcome = 'aberta' AND o.archived_at IS NULL
                AND oc.lead_id <> _lead) THEN
    RETURN jsonb_build_object('iniciada', false, 'motivo', 'numero_com_conversa');
  END IF;
  v_nome := public.lara_primeiro_nome(l);
  v_sonho := left(coalesce(nullif(btrim(l.dream), ''), 'crescer com a Lardan'), 120);
  IF c.lead_id IS NULL THEN
    INSERT INTO lara_conversas (lead_id, wa_id, estado) VALUES (_lead, v_wa, 'msg1');
    v_chave := 'msg1:' || _lead::text;
  ELSE
    UPDATE lara_conversas SET wa_id = v_wa, estado = 'msg1', humano = false, humano_motivo = NULL, humano_desde = NULL,
           proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = _lead;
    v_chave := 'msg1:' || _lead::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS');
  END IF;
  PERFORM public.lara_enfileirar(_lead, v_wa, 'template',
    jsonb_build_object('template', 'lara_candidatura_recebida', 'params', jsonb_build_array(v_nome, v_sonho)),
    'Mensagem 1 (modelo): candidatura recebida, como conheceu e interesse no consignado', v_chave);
  IF EXISTS (SELECT 1 FROM leads x JOIN candidatura_stages s ON s.id = x.stage_id WHERE x.id = _lead AND s.key = 'nova') THEN
    PERFORM public.captacao_mover_etapa(_lead, 'conversa', 'Lara iniciou a conversa no WhatsApp');
  END IF;
  PERFORM public.crm_log(_lead, 'whatsapp', 'Lara iniciou a conversa no WhatsApp', NULL, '{}'::jsonb, NULL);
  RETURN jsonb_build_object('iniciada', true);
END $$;
REVOKE ALL ON FUNCTION public.lara_iniciar(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lara_iniciar(uuid) TO service_role;

-- Chama a Lara e, quando ela não começa, deixa o motivo escrito na ficha (no máximo uma vez a cada 6 h por motivo).
CREATE OR REPLACE FUNCTION public.lara_iniciar_registrado(_lead uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb; v_motivo text; v_texto text;
BEGIN
  r := public.lara_iniciar(_lead);
  IF coalesce((r->>'iniciada')::boolean, false) THEN RETURN r; END IF;
  v_motivo := coalesce(r->>'motivo', 'desconhecido');
  IF v_motivo IN ('sem_candidatura', 'ja_existe') THEN RETURN r; END IF;
  v_texto := CASE v_motivo
    WHEN 'lara_desligada' THEN 'A Lara está desligada no painel (Captação → Conversas → Configuração).'
    WHEN 'fora_do_site_ou_encerrada' THEN 'A candidatura é do canal de representantes ou está encerrada/arquivada.'
    WHEN 'whatsapp_invalido' THEN 'O WhatsApp informado não é um celular brasileiro válido.'
    WHEN 'numero_com_conversa' THEN 'Esse WhatsApp já tem conversa aberta com a Lara em outra candidatura.'
    WHEN 'pediu_para_nao_receber' THEN 'A candidata pediu para não receber mensagens da Lara.'
    ELSE v_motivo END;
  IF NOT EXISTS (SELECT 1 FROM lead_events e WHERE e.lead_id = _lead AND e.event_type = 'whatsapp'
                   AND e.title = 'Lara não iniciou a conversa' AND e.metadata->>'motivo' = v_motivo
                   AND e.created_at > now() - interval '6 hours') THEN
    PERFORM public.crm_log(_lead, 'whatsapp', 'Lara não iniciou a conversa', v_texto, jsonb_build_object('motivo', v_motivo), NULL);
  END IF;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.lara_iniciar_registrado(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lara_iniciar_registrado(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.lara_iniciar_protocolo(_protocolo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v uuid;
BEGIN
  SELECT id INTO v FROM leads WHERE protocol = _protocolo;
  IF v IS NULL THEN RETURN jsonb_build_object('iniciada', false, 'motivo', 'sem_candidatura'); END IF;
  RETURN public.lara_iniciar_registrado(v);
END $$;
REVOKE ALL ON FUNCTION public.lara_iniciar_protocolo(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lara_iniciar_protocolo(text) TO service_role;

-- Rotina de 1 minuto: começa quem enviou o formulário (com a autorização de contato) nas últimas 24 h e ficou sem conversa.
CREATE OR REPLACE FUNCTION public.lara_iniciar_pendentes(_n integer DEFAULT 20)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; n integer := 0;
BEGIN
  IF NOT public.lara_ativa() THEN RETURN 0; END IF;
  FOR r IN
    SELECT l.id FROM leads l
     WHERE l.outcome = 'aberta' AND l.archived_at IS NULL AND public.captacao_canal(l) = 'site'
       AND greatest(l.created_at, coalesce(l.stage_entered_at, l.created_at)) > now() - interval '24 hours'
       AND NOT EXISTS (SELECT 1 FROM lara_conversas c WHERE c.lead_id = l.id)
       AND EXISTS (SELECT 1 FROM candidatura_testes t WHERE t.lead_id = l.id AND t.aceite_em IS NOT NULL AND t.cancelado_em IS NULL)
       AND NOT EXISTS (SELECT 1 FROM lead_events e WHERE e.lead_id = l.id AND e.title = 'Lara não iniciou a conversa'
                          AND e.created_at > now() - interval '6 hours')
     ORDER BY l.created_at
     LIMIT least(greatest(coalesce(_n, 20), 1), 50)
  LOOP
    IF coalesce((public.lara_iniciar_registrado(r.id)->>'iniciada')::boolean, false) THEN n := n + 1; END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.lara_iniciar_pendentes(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lara_iniciar_pendentes(integer) TO service_role;

-- 4. Busca do CRM ---------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_busca_bate(_l public.leads, _q text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  q text := btrim(coalesce(_q, ''));
  qn text;
  dig text;
  nome text;
  palavra text;
BEGIN
  IF q = '' THEN RETURN true; END IF;
  qn := public.fin_unaccent_lower(q);
  dig := regexp_replace(q, '\D', '', 'g');
  IF position(qn IN public.fin_unaccent_lower(coalesce(_l.protocol, ''))) > 0 THEN RETURN true; END IF;
  IF position(lower(q) IN coalesce(_l.email_norm, '')) > 0 THEN RETURN true; END IF;
  -- Números só contam com 3 dígitos ou mais (antes, busca só com letras virava "contém vazio" e trazia todo mundo).
  IF length(dig) >= 3 THEN
    IF position(dig IN coalesce(_l.whatsapp_norm, '')) > 0 THEN RETURN true; END IF;
    IF length(dig) = 11 AND _l.cpf_digits = dig THEN RETURN true; END IF;
    IF length(dig) >= 5 AND position(dig IN coalesce(_l.cpf_digits, '')) > 0
       AND public.has_capability(auth.uid(), 'candidaturas.pii.view') THEN RETURN true; END IF;
  END IF;
  IF qn !~ '[a-z]' THEN RETURN false; END IF;
  IF position(qn IN public.fin_unaccent_lower(coalesce(_l.city, ''))) > 0 THEN RETURN true; END IF;
  -- Nome: todas as palavras digitadas precisam estar no nome ("cinthia fiamengo" acha "Cinthia S. Fiamengo").
  nome := public.fin_unaccent_lower(coalesce(_l.full_name, ''));
  FOREACH palavra IN ARRAY regexp_split_to_array(qn, '\s+') LOOP
    IF palavra <> '' AND position(palavra IN nome) = 0 THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.crm_busca_bate(public.leads, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_busca_bate(public.leads, text) TO authenticated, service_role;

DO $do$ DECLARE def text; antes text; ini int; fim int; marca_fim text := $m$l.protocol ILIKE '%'||(_f->>'q')||'%'))$m$;
BEGIN
  def := pg_get_functiondef('public.crm_filtrar(jsonb)'::regprocedure); antes := def;
  IF position('crm_busca_bate' IN def) = 0 THEN
    ini := position($m$(coalesce(_f->>'q','') = '' OR ($m$ IN def);
    fim := position(marca_fim IN def);
    IF ini = 0 OR fim = 0 OR fim < ini THEN RAISE EXCEPTION '0428: trecho da busca não encontrado em crm_filtrar'; END IF;
    def := substr(def, 1, ini - 1) || $b$(coalesce(_f->>'q','') = '' OR public.crm_busca_bate(l, _f->>'q'))$b$
           || substr(def, fim + length(marca_fim));
    IF def = antes OR position('crm_busca_bate' IN def) = 0 THEN RAISE EXCEPTION '0428: busca não trocada em crm_filtrar'; END IF;
    EXECUTE def;
  END IF;
END $do$;

-- 5. Ordem: prioridade (padrão da Fila) | novos (padrão do Kanban e da Lista) | antigos ---------------------
CREATE OR REPLACE FUNCTION public.crm_ultimo_envio(_lead uuid, _criado timestamptz)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce((SELECT max(cs.created_at) FROM public.candidatura_submissions cs WHERE cs.lead_id = _lead), _criado)
$$;
REVOKE ALL ON FUNCTION public.crm_ultimo_envio(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_ultimo_envio(uuid, timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.crm_board(_f jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_antigos boolean := coalesce(_f->>'ordem', '') = 'antigos';
BEGIN
  PERFORM public.crm_require('candidaturas.view');
  RETURN jsonb_build_object(
    'etapas', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'chave', s.key, 'nome', s.name, 'ordem', s.sort_order,
        'cor', s.color, 'inicial', s.is_initial, 'ativa', s.is_active) ORDER BY s.sort_order)
      FROM public.candidatura_stages s WHERE s.is_active), '[]'::jsonb),
    'cards', coalesce((SELECT jsonb_agg(c ORDER BY CASE WHEN v_antigos THEN ord END ASC, CASE WHEN NOT v_antigos THEN ord END DESC)
       FROM (SELECT public.crm_card(l) c, public.crm_ultimo_envio(l.id, l.created_at) ord
               FROM public.leads l WHERE l.id IN (SELECT id FROM public.crm_filtrar(_f))) t), '[]'::jsonb),
    'radar', public.crm_radar()
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.crm_list(_f jsonb DEFAULT '{}'::jsonb, _limit integer DEFAULT 50, _offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_total bigint; v_antigos boolean := coalesce(_f->>'ordem', '') = 'antigos';
BEGIN
  PERFORM public.crm_require('candidaturas.view');
  SELECT count(*) INTO v_total FROM public.crm_filtrar(_f);
  RETURN jsonb_build_object(
    'total', v_total,
    'itens', coalesce((SELECT jsonb_agg(c ORDER BY CASE WHEN v_antigos THEN ord END ASC, CASE WHEN NOT v_antigos THEN ord END DESC)
       FROM (SELECT public.crm_card(l) c, public.crm_ultimo_envio(l.id, l.created_at) ord
               FROM public.leads l
              WHERE l.id IN (SELECT id FROM public.crm_filtrar(_f))
              ORDER BY CASE WHEN v_antigos THEN public.crm_ultimo_envio(l.id, l.created_at) END ASC,
                       CASE WHEN NOT v_antigos THEN public.crm_ultimo_envio(l.id, l.created_at) END DESC
              LIMIT greatest(1, least(_limit, 300)) OFFSET greatest(0, _offset)) t), '[]'::jsonb)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.crm_fila_atendimento(_f jsonb DEFAULT '{}'::jsonb, _limite integer DEFAULT 200)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_lim int := least(greatest(coalesce(_limite, 200), 1), 500);
  v_ordem text := CASE WHEN coalesce(_f->>'ordem', '') IN ('novos', 'antigos') THEN _f->>'ordem' ELSE 'prioridade' END;
BEGIN
  PERFORM public.crm_require('candidaturas.view');
  RETURN (
    WITH base AS (
      SELECT l.*, public.crm_teste_resumo(l.id) AS teste, public.crm_ultimo_envio(l.id, l.created_at) AS ult
        FROM leads l
       WHERE l.id IN (SELECT id FROM public.crm_filtrar(coalesce(_f, '{}'::jsonb) - 'followup' - 'desfecho' - 'ordem'))
         AND l.outcome = 'aberta' AND l.archived_at IS NULL AND l.first_response_at IS NULL
    ), ordenada AS (
      SELECT b.*,
             CASE b.teste->>'semaforo' WHEN 'verde' THEN 1 WHEN 'amarelo' THEN 2 WHEN 'vermelho' THEN 4 ELSE 3 END AS cor_ordem
        FROM base b
    )
    SELECT jsonb_build_object(
      'ordem', v_ordem,
      'resumo', jsonb_build_object(
        'total', (SELECT count(*) FROM ordenada),
        'verde', (SELECT count(*) FROM ordenada WHERE teste->>'semaforo' = 'verde'),
        'amarelo', (SELECT count(*) FROM ordenada WHERE teste->>'semaforo' = 'amarelo'),
        'vermelho', (SELECT count(*) FROM ordenada WHERE teste->>'semaforo' = 'vermelho'),
        'sem_teste', (SELECT count(*) FROM ordenada WHERE teste->>'situacao' <> 'concluido'),
        'com_representante', (SELECT count(*) FROM ordenada WHERE representante_party_id IS NOT NULL),
        'sem_representante', (SELECT count(*) FROM ordenada WHERE representante_party_id IS NULL),
        'espera_media_horas', (SELECT round(avg(extract(epoch FROM now() - created_at)) / 3600)::int FROM ordenada)),
      'itens', coalesce((
        SELECT jsonb_agg(public.crm_card(l2) || jsonb_build_object(
                 'teste', o.teste, 'posicao', o.pos,
                 'espera_horas', floor(extract(epoch FROM now() - o.ult) / 3600)::int)
               ORDER BY o.pos)
          FROM (SELECT ordenada.*, row_number() OVER (ORDER BY
                  CASE WHEN v_ordem = 'prioridade' THEN cor_ordem END,
                  CASE WHEN v_ordem = 'prioridade' THEN (teste->>'ipl')::numeric END DESC NULLS LAST,
                  CASE WHEN v_ordem = 'novos' THEN ult END DESC,
                  CASE WHEN v_ordem IN ('antigos', 'prioridade') THEN ult END ASC) AS pos
                  FROM ordenada) o
          JOIN leads l2 ON l2.id = o.id
         WHERE o.pos <= v_lim), '[]'::jsonb)
    ));
END $$;
REVOKE ALL ON FUNCTION public.crm_fila_atendimento(jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_fila_atendimento(jsonb, integer) TO authenticated;