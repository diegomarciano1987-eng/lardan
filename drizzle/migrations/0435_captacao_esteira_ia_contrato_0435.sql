-- 0435 — Captação: conferência automática dos documentos (IA), contrato automático (ZapSign + Lara) e liberação para montagem.

ALTER TABLE public.captacao_envios DROP CONSTRAINT captacao_envios_modo_check;
ALTER TABLE public.captacao_envios ADD CONSTRAINT captacao_envios_modo_check CHECK (modo IN ('correios', 'representante', 'interno'));

CREATE TABLE public.captacao_esteira (
  lead_id uuid PRIMARY KEY REFERENCES public.leads(id) ON DELETE CASCADE,
  etapa text NOT NULL DEFAULT 'conferir' CHECK (etapa IN ('conferir', 'revisao', 'contrato', 'aguardando_assinatura', 'assinado', 'parada')),
  ia jsonb,
  ia_resultado text CHECK (ia_resultado IN ('aprovado', 'revisao')),
  ia_modelo text,
  ia_em timestamptz,
  assinatura_id uuid REFERENCES public.assinaturas_digitais(id),
  contrato_enviado_em timestamptz,
  contrato_assinado_em timestamptz,
  lara_em timestamptz,
  lara_tentar_em timestamptz,
  tentativas integer NOT NULL DEFAULT 0,
  proxima_em timestamptz NOT NULL DEFAULT now(),
  erro text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX captacao_esteira_fila_idx ON public.captacao_esteira (proxima_em) WHERE etapa IN ('conferir', 'contrato');
CREATE INDEX captacao_esteira_assinatura_idx ON public.captacao_esteira (assinatura_id);
GRANT ALL ON public.captacao_esteira TO service_role;
ALTER TABLE public.captacao_esteira ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.captacao_esteira IS 'Somente servidor: sem políticas de propósito. A equipe lê por captacao_aprovadas / captacao_esteira_ver.';

-- ---------------------------------------------------------------- gatilhos
CREATE OR REPLACE FUNCTION public.captacao_esteira_gatilho_link() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  INSERT INTO captacao_esteira (lead_id, etapa) VALUES (NEW.lead_id, 'conferir')
  ON CONFLICT (lead_id) DO UPDATE SET etapa = 'conferir', tentativas = 0, proxima_em = now(), erro = NULL, atualizado_em = now()
    WHERE captacao_esteira.etapa IN ('conferir', 'revisao', 'parada');
  RETURN NULL;
END $f$;
CREATE TRIGGER zz_captacao_esteira_link AFTER UPDATE OF finalizado_em ON public.candidatura_documentos_link
  FOR EACH ROW WHEN (NEW.finalizado_em IS NOT NULL AND OLD.finalizado_em IS NULL)
  EXECUTE FUNCTION public.captacao_esteira_gatilho_link();

CREATE OR REPLACE FUNCTION public.captacao_esteira_gatilho_doc() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT tipo) INTO n FROM candidatura_documentos
   WHERE lead_id = NEW.lead_id AND substituido_em IS NULL AND situacao = 'conferido';
  IF n < 4 OR NOT EXISTS (SELECT 1 FROM candidatura_documentos_link k WHERE k.lead_id = NEW.lead_id AND k.finalizado_em IS NOT NULL) THEN RETURN NULL; END IF;
  INSERT INTO captacao_esteira (lead_id, etapa) VALUES (NEW.lead_id, 'contrato')
  ON CONFLICT (lead_id) DO UPDATE SET etapa = 'contrato', tentativas = 0, proxima_em = now(), erro = NULL, atualizado_em = now()
    WHERE captacao_esteira.etapa IN ('conferir', 'revisao');
  RETURN NULL;
END $f$;
CREATE TRIGGER zz_captacao_esteira_doc AFTER UPDATE OF situacao ON public.candidatura_documentos
  FOR EACH ROW WHEN (NEW.situacao = 'conferido' AND OLD.situacao IS DISTINCT FROM 'conferido')
  EXECUTE FUNCTION public.captacao_esteira_gatilho_doc();

CREATE OR REPLACE FUNCTION public.captacao_esteira_gatilho_assinatura() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE r record;
BEGIN
  FOR r IN
    UPDATE captacao_esteira e SET etapa = 'assinado', assinatura_id = NEW.id, contrato_assinado_em = coalesce(NEW.assinado_em, now()),
           contrato_enviado_em = coalesce(e.contrato_enviado_em, NEW.criado_em), erro = NULL, atualizado_em = now()
      FROM leads l
     WHERE l.id = e.lead_id AND l.party_id = NEW.party_id AND e.etapa IN ('contrato', 'aguardando_assinatura', 'parada')
    RETURNING e.lead_id
  LOOP
    PERFORM public.crm_log(r.lead_id, 'contrato', 'Contrato assinado pela candidata (ZapSign)', NULL, jsonb_build_object('assinatura', NEW.id), NULL);
  END LOOP;
  RETURN NULL;
END $f$;
CREATE TRIGGER zz_captacao_esteira_assinatura AFTER UPDATE OF status ON public.assinaturas_digitais
  FOR EACH ROW WHEN (NEW.status = 'assinado' AND OLD.status IS DISTINCT FROM 'assinado' AND NEW.tipo = 'contrato')
  EXECUTE FUNCTION public.captacao_esteira_gatilho_assinatura();

REVOKE ALL ON FUNCTION public.captacao_esteira_gatilho_link(), public.captacao_esteira_gatilho_doc(), public.captacao_esteira_gatilho_assinatura() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------- servidor
CREATE OR REPLACE FUNCTION public.captacao_esteira_pegar(_n integer DEFAULT 2) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v jsonb;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  UPDATE captacao_esteira SET etapa = 'parada', erro = left(coalesce(erro, 'Sem resposta') || ' (parou depois de 8 tentativas)', 400), atualizado_em = now()
   WHERE etapa IN ('conferir', 'contrato') AND tentativas >= 8;
  WITH alvo AS (
    SELECT e.lead_id FROM captacao_esteira e JOIN leads l ON l.id = e.lead_id
     WHERE e.proxima_em <= now() AND l.archived_at IS NULL AND l.outcome <> 'perdida'
       AND (e.etapa = 'conferir' OR (e.etapa = 'contrato' AND l.outcome = 'ganha'))
     ORDER BY e.proxima_em LIMIT greatest(1, least(coalesce(_n, 2), 10)) FOR UPDATE OF e SKIP LOCKED),
  upd AS (
    UPDATE captacao_esteira e SET tentativas = e.tentativas + 1, proxima_em = now() + interval '5 minutes', atualizado_em = now()
      FROM alvo WHERE e.lead_id = alvo.lead_id RETURNING e.lead_id, e.etapa)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'lead', u.lead_id, 'etapa', u.etapa, 'nome', l.full_name, 'cpf', l.cpf_digits, 'cidade', l.city, 'uf', l.uf,
      'docs', coalesce((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'tipo', d.tipo, 'path', d.arquivo_path, 'mime', d.mime))
                 FROM candidatura_documentos d WHERE d.lead_id = u.lead_id AND d.substituido_em IS NULL AND d.situacao IN ('enviado', 'conferido')), '[]'::jsonb))), '[]'::jsonb)
    INTO v FROM upd u JOIN leads l ON l.id = u.lead_id;
  RETURN v;
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_ia_registrar(_lead uuid, _resultado text, _ia jsonb, _modelo text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v_etapa text;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  IF _resultado NOT IN ('aprovado', 'revisao') THEN RAISE EXCEPTION 'Resultado inválido.'; END IF;
  UPDATE captacao_esteira SET ia = _ia, ia_resultado = _resultado, ia_modelo = left(_modelo, 80), ia_em = now(), erro = NULL, atualizado_em = now(),
         etapa = CASE WHEN etapa = 'conferir' AND _resultado = 'revisao' THEN 'revisao' ELSE etapa END
   WHERE lead_id = _lead;
  IF NOT FOUND THEN RAISE EXCEPTION 'Candidata fora da fila de conferência.'; END IF;
  IF _resultado = 'aprovado' THEN
    UPDATE candidatura_documentos SET situacao = 'conferido', motivo = NULL, conferido_em = now()
     WHERE lead_id = _lead AND substituido_em IS NULL AND situacao = 'enviado';
    UPDATE captacao_esteira SET etapa = 'contrato', tentativas = 0, proxima_em = now(), atualizado_em = now()
     WHERE lead_id = _lead AND etapa = 'conferir';
    PERFORM public.crm_log(_lead, 'documentos', 'Documentos conferidos automaticamente', 'Nome e CPF do documento batem com o cadastro; comprovante, selfie e fachada ok.',
      jsonb_build_object('automatica', true), NULL);
  ELSE
    PERFORM public.crm_log(_lead, 'documentos', 'Conferência automática pediu o olhar de uma pessoa',
      left(coalesce((SELECT string_agg(m, ' · ') FROM jsonb_array_elements_text(coalesce(_ia->'motivos', '[]'::jsonb)) m), ''), 600),
      jsonb_build_object('automatica', true), NULL);
  END IF;
  SELECT etapa INTO v_etapa FROM captacao_esteira WHERE lead_id = _lead;
  RETURN v_etapa;
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_converter(_lead uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE le leads; pid uuid; ids uuid[]; v_novo boolean := false; v_ass uuid; v_status text;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  SELECT * INTO le FROM leads WHERE id = _lead FOR UPDATE;
  IF le.id IS NULL THEN RAISE EXCEPTION 'Candidatura não encontrada.'; END IF;
  IF le.outcome <> 'ganha' THEN RETURN jsonb_build_object('aguardar', true); END IF;
  IF length(coalesce(le.cpf_digits, '')) <> 11 THEN RAISE EXCEPTION 'Candidata sem CPF válido no cadastro.'; END IF;
  pid := le.party_id;
  IF pid IS NULL THEN
    SELECT array_agg(p.id) INTO ids FROM parties p
     WHERE p.doc_digits = le.cpf_digits AND NOT EXISTS (SELECT 1 FROM party_unificacoes u WHERE u.duplicada_id = p.id);
    IF coalesce(cardinality(ids), 0) > 1 THEN RAISE EXCEPTION 'Há mais de um cadastro com este CPF: uma pessoa precisa escolher qual usar.'; END IF;
    IF cardinality(ids) = 1 THEN pid := ids[1]; END IF;
  END IF;
  IF pid IS NULL THEN
    -- Site: nasce escondida da montagem (rascunho) até a equipe escolher o destino. Representante: como na conversão manual.
    v_status := CASE WHEN public.captacao_canal(le) = 'representante' OR EXISTS (SELECT 1 FROM captacao_envios e WHERE e.lead_id = _lead)
                     THEN 'em_analise' ELSE 'rascunho' END;
    INSERT INTO parties (kind, display_name, legal_name, doc, doc_digits, birth_date, status)
    VALUES ('pessoa', le.full_name, le.full_name, le.cpf, le.cpf_digits, le.data_nascimento, v_status::party_status)
    RETURNING id INTO pid;
    INSERT INTO contact_points (party_id, kind, value, is_primary) VALUES (pid, 'whatsapp', le.whatsapp, true);
    IF nullif(btrim(coalesce(le.email, '')), '') IS NOT NULL THEN
      INSERT INTO contact_points (party_id, kind, value, is_primary) VALUES (pid, 'email', btrim(le.email), true);
    END IF;
    INSERT INTO party_addresses (party_id, label, postal_code, street, street_number, no_number, city, uf, is_primary)
    VALUES (pid, 'Principal', le.postal_code, le.street, le.street_number, le.no_number, le.city, le.uf, true);
    v_novo := true;
  END IF;
  INSERT INTO party_roles (party_id, role, status, started_at) VALUES (pid, 'candidata', 'aprovado', current_date) ON CONFLICT DO NOTHING;
  INSERT INTO party_roles (party_id, role, status, started_at) VALUES (pid, 'consultora', 'ativo', current_date) ON CONFLICT DO NOTHING;
  INSERT INTO consultant_profiles (party_id, origin, joined_at, experience, audience, availability)
  VALUES (pid, coalesce(le.source, 'Seja Lardan'), current_date, le.experience, le.audience, le.availability)
  ON CONFLICT (party_id) DO NOTHING;
  IF le.party_id IS NULL THEN
    UPDATE leads SET party_id = pid, updated_at = now() WHERE id = _lead;
    INSERT INTO party_links (party_id, entity_type, entity_id) VALUES (pid, 'lead', _lead) ON CONFLICT DO NOTHING;
    PERFORM public.crm_log(_lead, 'conversao', CASE WHEN v_novo THEN 'Cadastro de consultora criado automaticamente' ELSE 'Ligada ao cadastro que já existia com o mesmo CPF' END,
      NULL, jsonb_build_object('party_id', pid, 'automatica', true), NULL);
    INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (NULL, 'captacao.convertida_automatica', 'parties', pid::text, jsonb_build_object('lead_id', _lead, 'protocol', le.protocol, 'novo', v_novo));
  END IF;
  SELECT a.id INTO v_ass FROM assinaturas_digitais a
   WHERE a.party_id = pid AND a.tipo = 'contrato' AND a.status = 'assinado' AND a.invalidada_em IS NULL ORDER BY a.assinado_em DESC NULLS LAST LIMIT 1;
  RETURN jsonb_build_object('party_id', pid, 'novo', v_novo, 'contrato_assinado', v_ass,
    'ja_tem_maleta', public.crm_lead_maleta(le) IS NOT NULL);
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_contrato_registrar(_lead uuid, _assinatura uuid, _ja_existia boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE a assinaturas_digitais;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  SELECT * INTO a FROM assinaturas_digitais WHERE id = _assinatura;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Contrato não encontrado.'; END IF;
  UPDATE captacao_esteira SET etapa = CASE WHEN a.status = 'assinado' THEN 'assinado' ELSE 'aguardando_assinatura' END,
         assinatura_id = a.id, contrato_enviado_em = coalesce(contrato_enviado_em, a.criado_em),
         contrato_assinado_em = CASE WHEN a.status = 'assinado' THEN coalesce(a.assinado_em, now()) END,
         lara_tentar_em = coalesce(lara_tentar_em, now()), erro = NULL, atualizado_em = now()
   WHERE lead_id = _lead AND etapa IN ('contrato', 'aguardando_assinatura', 'parada');
  IF a.status = 'assinado' THEN
    PERFORM public.crm_log(_lead, 'contrato', 'Contrato já estava assinado: segue para a montagem', NULL, jsonb_build_object('assinatura', a.id), NULL);
  ELSIF NOT coalesce(_ja_existia, false) THEN
    PERFORM public.crm_log(_lead, 'contrato', 'Contrato enviado para assinatura (ZapSign)', NULL, jsonb_build_object('assinatura', a.id, 'automatica', true), NULL);
  END IF;
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_falha(_lead uuid, _erro text, _parar boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  UPDATE captacao_esteira SET erro = left(_erro, 400), atualizado_em = now(),
         etapa = CASE WHEN _parar THEN 'parada' ELSE etapa END,
         proxima_em = now() + make_interval(mins => least(greatest(tentativas, 1) * 2, 30))
   WHERE lead_id = _lead;
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_lara_pendentes(_n integer DEFAULT 5) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  IF NOT public.lara_ativa() THEN RETURN '[]'::jsonb; END IF;
  RETURN coalesce((SELECT jsonb_agg(x) FROM (
    SELECT jsonb_build_object('lead', e.lead_id, 'assinatura', a.id, 'wa', c.wa_id, 'nome', public.lara_primeiro_nome(l), 'link', a.sign_url,
             'janela', coalesce(c.ultima_entrada_em > now() - interval '23 hours', false)) x
      FROM captacao_esteira e JOIN leads l ON l.id = e.lead_id JOIN lara_conversas c ON c.lead_id = e.lead_id
      JOIN assinaturas_digitais a ON a.id = e.assinatura_id
     WHERE e.etapa = 'aguardando_assinatura' AND e.lara_em IS NULL AND coalesce(e.lara_tentar_em, now()) <= now()
       AND e.contrato_enviado_em > now() - interval '3 days' AND NOT c.opt_out AND a.status = 'pendente' AND a.sign_url IS NOT NULL
     ORDER BY e.contrato_enviado_em LIMIT greatest(1, least(coalesce(_n, 5), 20))) s), '[]'::jsonb);
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_lara_marcar(_lead uuid, _enviada boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  UPDATE captacao_esteira SET lara_em = CASE WHEN _enviada THEN now() ELSE lara_em END,
         lara_tentar_em = CASE WHEN _enviada THEN lara_tentar_em ELSE now() + interval '30 minutes' END, atualizado_em = now()
   WHERE lead_id = _lead;
  IF _enviada THEN
    PERFORM public.crm_log(_lead, 'contrato', 'A Lara mandou o link do contrato no WhatsApp', NULL, '{}'::jsonb, NULL);
  END IF;
END $f$;

REVOKE ALL ON FUNCTION public.captacao_esteira_pegar(integer), public.captacao_esteira_ia_registrar(uuid, text, jsonb, text),
  public.captacao_esteira_converter(uuid), public.captacao_esteira_contrato_registrar(uuid, uuid, boolean),
  public.captacao_esteira_falha(uuid, text, boolean), public.captacao_esteira_lara_pendentes(integer),
  public.captacao_esteira_lara_marcar(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captacao_esteira_pegar(integer), public.captacao_esteira_ia_registrar(uuid, text, jsonb, text),
  public.captacao_esteira_converter(uuid), public.captacao_esteira_contrato_registrar(uuid, uuid, boolean),
  public.captacao_esteira_falha(uuid, text, boolean), public.captacao_esteira_lara_pendentes(integer),
  public.captacao_esteira_lara_marcar(uuid, boolean) TO service_role;

-- ---------------------------------------------------------------- contrato sem pessoa logada (mesmo texto e mesmos campos)
CREATE OR REPLACE FUNCTION public.assinatura_dados_interno(_tipo text, _party uuid, _cycle uuid, _rep uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p record; a record; m record; kc record; r record; cp record; valor bigint; venc date; pend jsonb; zap text; mail text;
  v_maleta text := ''; v_remessa text := '';
BEGIN
  IF _tipo NOT IN ('contrato', 'promissoria') THEN RAISE EXCEPTION 'Tipo inválido.'; END IF;
  SELECT * INTO m FROM assinatura_modelos WHERE tipo = _tipo;
  SELECT * INTO p FROM parties WHERE id = _party;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consultora não encontrada.'; END IF;
  SELECT * INTO a FROM party_addresses WHERE party_id = _party ORDER BY is_primary DESC, created_at LIMIT 1;
  SELECT * INTO cp FROM consultant_profiles WHERE party_id = _party;
  SELECT regexp_replace(value, '\D', '', 'g') INTO zap FROM contact_points WHERE party_id = _party AND kind = 'whatsapp' ORDER BY is_primary DESC, created_at LIMIT 1;
  SELECT value INTO mail FROM contact_points WHERE party_id = _party AND kind = 'email' ORDER BY is_primary DESC, created_at LIMIT 1;

  IF _tipo = 'promissoria' THEN
    IF _cycle IS NULL THEN RAISE EXCEPTION 'Escolha a maleta da promissória.'; END IF;
    SELECT * INTO kc FROM kit_cycles WHERE id = _cycle;
    IF NOT FOUND OR kc.consultora_party_id IS DISTINCT FROM _party THEN RAISE EXCEPTION 'Esta maleta não é desta consultora.'; END IF;
    SELECT * INTO r FROM remessas WHERE id = kc.remessa_id;
    SELECT coalesce(sum(i.quantity::bigint * public.kit_preco(_cycle, i.variant_id)), 0) INTO valor
      FROM kit_composition_items i WHERE i.composition_id = (SELECT id FROM kit_compositions WHERE cycle_id = _cycle ORDER BY version DESC LIMIT 1);
    venc := coalesce(r.data_acerto, (kc.due_at AT TIME ZONE 'America/Sao_Paulo')::date);
    IF valor <= 0 THEN RAISE EXCEPTION 'Maleta sem peças.'; END IF;
    v_maleta := coalesce((SELECT code FROM kits WHERE id = kc.kit_id), '');
    v_remessa := coalesce(r.numero::text, '');
  END IF;

  pend := '[]'::jsonb;
  IF zap IS NULL OR length(zap) < 10 THEN pend := pend || '["WhatsApp da consultora"]'::jsonb; END IF;
  IF p.doc_digits IS NULL OR length(p.doc_digits) <> 11 THEN pend := pend || '["CPF da consultora"]'::jsonb; END IF;

  RETURN jsonb_build_object(
    'modelo', jsonb_build_object('titulo', m.titulo, 'texto', m.texto, 'revisado', m.revisado),
    'pendencias', pend,
    'signer', jsonb_build_object('nome', p.display_name, 'cpf', p.doc_digits, 'whatsapp', zap, 'email', mail),
    'campos', jsonb_build_object(
      'nome', p.display_name,
      'cpf', CASE WHEN length(p.doc_digits) = 11 THEN regexp_replace(p.doc_digits, '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4') ELSE coalesce(p.doc_digits, '') END,
      'codigo', p.code,
      'email', coalesce(mail, ''),
      'rg', coalesce(btrim(concat_ws(' ', p.rg, p.rg_issuer)), ''),
      'estado_civil', coalesce(p.marital_status, ''),
      'data_nascimento', coalesce(p.birth_date::text, ''),
      'endereco', btrim(concat_ws(', ', a.street, a.street_number)), 'bairro', coalesce(a.district, ''),
      'cidade', coalesce(a.city || '/' || a.uf, ''), 'cep', coalesce(regexp_replace(a.postal_code, '^(\d{5})(\d{3})$', '\1-\2'), ''),
      'whatsapp', coalesce(zap, ''),
      'representante', coalesce((SELECT display_name FROM parties WHERE id = coalesce(cp.representative_party_id, _rep)), ''),
      'praca', coalesce((SELECT nome FROM cob_pracas WHERE id = cp.praca_id), ''),
      'maleta', v_maleta, 'remessa', v_remessa, 'valor_cents', valor, 'vencimento', venc));
END $function$;
REVOKE ALL ON FUNCTION public.assinatura_dados_interno(text, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assinatura_dados_interno(text, uuid, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.assinatura_dados(_tipo text, _party uuid, _cycle uuid, _rep uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.assinatura_pode(_party, _rep) THEN RAISE EXCEPTION 'Sem permissão para esta consultora.' USING errcode = '42501'; END IF;
  RETURN public.assinatura_dados_interno(_tipo, _party, _cycle, _rep);
END $function$;

-- Só o servidor: contrato da captação (o lead precisa estar aprovado e ser o dono do cadastro).
CREATE OR REPLACE FUNCTION public.captacao_contrato_dados(_lead uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE le leads;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  SELECT * INTO le FROM leads WHERE id = _lead;
  IF le.id IS NULL OR le.party_id IS NULL OR le.outcome <> 'ganha' THEN RAISE EXCEPTION 'Candidata sem cadastro aprovado.'; END IF;
  RETURN public.assinatura_dados_interno('contrato', le.party_id, NULL, le.representante_party_id)
         || jsonb_build_object('party_id', le.party_id, 'rep', le.representante_party_id);
END $f$;
REVOKE ALL ON FUNCTION public.captacao_contrato_dados(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captacao_contrato_dados(uuid) TO service_role;

-- ---------------------------------------------------------------- equipe
CREATE OR REPLACE FUNCTION public.captacao_esteira_iniciar(_lead uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE n int; v text;
BEGIN
  PERFORM public.crm_require('candidaturas.edit');
  IF NOT EXISTS (SELECT 1 FROM candidatura_documentos_link k WHERE k.lead_id = _lead AND k.finalizado_em IS NOT NULL) THEN
    RAISE EXCEPTION 'Ela ainda não terminou de enviar os 4 documentos.';
  END IF;
  SELECT count(DISTINCT tipo) INTO n FROM candidatura_documentos WHERE lead_id = _lead AND substituido_em IS NULL AND situacao = 'conferido';
  v := CASE WHEN n >= 4 THEN 'contrato' ELSE 'conferir' END;
  INSERT INTO captacao_esteira (lead_id, etapa) VALUES (_lead, v)
  ON CONFLICT (lead_id) DO UPDATE SET etapa = v, tentativas = 0, proxima_em = now(), erro = NULL, atualizado_em = now()
    WHERE captacao_esteira.etapa IN ('conferir', 'revisao', 'parada', 'contrato');
  PERFORM public.crm_log(_lead, 'documentos', CASE WHEN v = 'contrato' THEN 'Contrato pedido pela equipe' ELSE 'Conferência automática pedida pela equipe' END, NULL, '{}'::jsonb, NULL);
  SELECT etapa INTO v FROM captacao_esteira WHERE lead_id = _lead;
  RETURN v;
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_ver(_lead uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  PERFORM public.crm_require('candidaturas.view');
  RETURN (SELECT jsonb_build_object('etapa', e.etapa, 'resultado', e.ia_resultado, 'em', e.ia_em, 'ia', e.ia, 'erro', e.erro,
            'contrato', (SELECT jsonb_build_object('status', a.status, 'enviado_em', a.criado_em, 'assinado_em', a.assinado_em,
                                                   'link', CASE WHEN a.status = 'pendente' THEN a.sign_url END)
                           FROM assinaturas_digitais a WHERE a.id = e.assinatura_id),
            'lara_em', e.lara_em)
            FROM captacao_esteira e WHERE e.lead_id = _lead);
END $f$;
REVOKE ALL ON FUNCTION public.captacao_esteira_iniciar(uuid), public.captacao_esteira_ver(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.captacao_esteira_iniciar(uuid), public.captacao_esteira_ver(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.captacao_aprovadas(_canal text DEFAULT 'site'::text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.crm_require('candidaturas.view');
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x->>'aprovada_em' DESC) FROM (
    SELECT jsonb_build_object(
      'id', l.id, 'nome', l.full_name, 'cidade', l.city, 'uf', l.uf, 'whatsapp', l.whatsapp, 'protocolo', l.protocol,
      'canal', public.captacao_canal(l), 'aprovada_em', coalesce(l.won_at, l.updated_at),
      'automatica', l.won_by IS NULL AND EXISTS (SELECT 1 FROM captacao_decisoes d WHERE d.lead_id = l.id AND d.decisao = 'aprovada_automatica'),
      'representante', (SELECT jsonb_build_object('id', p.id, 'nome', p.display_name) FROM parties p WHERE p.id = l.representante_party_id),
      'representante_origem', l.representante_origem,
      'party_id', l.party_id,
      'fase', CASE WHEN ca.status = 'assinado' THEN 'pronta'
                   WHEN ca.status = 'pendente' OR e.etapa IN ('contrato', 'aguardando_assinatura') THEN 'contrato'
                   WHEN (SELECT k.finalizado_em FROM candidatura_documentos_link k WHERE k.lead_id = l.id) IS NOT NULL THEN 'conferencia'
                   ELSE 'documentos' END,
      'contrato', CASE WHEN ca.id IS NULL THEN NULL ELSE jsonb_build_object('status', ca.status, 'enviado_em', ca.criado_em, 'assinado_em', ca.assinado_em,
                                                                           'link', CASE WHEN ca.status = 'pendente' THEN ca.sign_url END) END,
      'esteira', CASE WHEN e.lead_id IS NULL THEN NULL ELSE jsonb_build_object('etapa', e.etapa, 'resultado', e.ia_resultado,
                                                                              'motivos', coalesce(e.ia->'motivos', '[]'::jsonb), 'erro', e.erro) END,
      'docs', jsonb_build_object(
        'token', (SELECT CASE WHEN k.expira_em > now() THEN k.token END FROM candidatura_documentos_link k WHERE k.lead_id = l.id),
        'finalizado_em', (SELECT k.finalizado_em FROM candidatura_documentos_link k WHERE k.lead_id = l.id),
        'enviados', (SELECT count(*) FROM candidatura_documentos d WHERE d.lead_id = l.id AND d.substituido_em IS NULL AND d.situacao <> 'refazer'),
        'conferidos', (SELECT count(*) FROM candidatura_documentos d WHERE d.lead_id = l.id AND d.substituido_em IS NULL AND d.situacao = 'conferido'),
        'refazer', (SELECT count(*) FROM candidatura_documentos d WHERE d.lead_id = l.id AND d.substituido_em IS NULL AND d.situacao = 'refazer')),
      'envio', (SELECT jsonb_build_object('modo', en.modo, 'nota', en.nota, 'em', en.definido_em,
                                          'representante', (SELECT display_name FROM parties WHERE id = en.representante_party_id))
                  FROM captacao_envios en WHERE en.lead_id = l.id)) x
      FROM leads l
      LEFT JOIN captacao_esteira e ON e.lead_id = l.id
      LEFT JOIN LATERAL (SELECT a.id, a.status, a.criado_em, a.assinado_em, a.sign_url FROM assinaturas_digitais a
                          WHERE a.party_id = l.party_id AND a.tipo = 'contrato' AND a.status IN ('assinado', 'pendente') AND a.invalidada_em IS NULL
                          ORDER BY (a.status = 'assinado') DESC, a.criado_em DESC LIMIT 1) ca ON true
     WHERE l.outcome = 'ganha' AND l.archived_at IS NULL
       AND public.captacao_canal(l) = coalesce(nullif(_canal, ''), 'site')
       AND public.crm_lead_maleta(l) IS NULL
     ORDER BY coalesce(l.won_at, l.updated_at) DESC
     LIMIT 300) s), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.captacao_envio_definir(_lead uuid, _modo text, _rep uuid DEFAULT NULL::uuid, _nota text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE l leads; v_nome text; v_nota text := nullif(btrim(coalesce(_nota, '')), ''); v_liberou boolean := false;
BEGIN
  PERFORM public.crm_require('candidaturas.assign');
  SELECT * INTO l FROM leads WHERE id = _lead FOR UPDATE;
  IF l.id IS NULL THEN RAISE EXCEPTION 'Candidatura não encontrada.'; END IF;
  IF l.outcome <> 'ganha' THEN RAISE EXCEPTION 'Só candidata aprovada.'; END IF;
  IF public.captacao_canal(l) <> 'site' THEN RAISE EXCEPTION 'Candidata de representante volta para ele: não precisa escolher.'; END IF;
  IF public.crm_lead_maleta(l) IS NOT NULL THEN RAISE EXCEPTION 'Ela já tem maleta.'; END IF;
  IF _modo NOT IN ('correios', 'representante', 'interno') THEN RAISE EXCEPTION 'Escolha Comercial Interno, Correios ou representante.'; END IF;
  IF _modo = 'representante' THEN
    IF _rep IS NULL THEN RAISE EXCEPTION 'Escolha o representante.'; END IF;
    SELECT p.display_name INTO v_nome FROM parties p
     WHERE p.id = _rep AND p.status NOT IN ('bloqueado', 'desligado', 'inativo')
       AND EXISTS (SELECT 1 FROM party_roles r WHERE r.party_id = p.id AND r.role = 'representante');
    IF v_nome IS NULL THEN RAISE EXCEPTION 'Pessoa escolhida não é representante ativo.'; END IF;
    UPDATE leads SET representante_party_id = _rep, representante_origem = 'encaminhada', updated_at = now() WHERE id = _lead;
  ELSE
    _rep := NULL;
    UPDATE leads SET representante_party_id = NULL, representante_origem = NULL, updated_at = now()
     WHERE id = _lead AND representante_origem = 'encaminhada';
  END IF;
  INSERT INTO captacao_envios (lead_id, modo, representante_party_id, nota, definido_por, definido_em)
  VALUES (_lead, _modo, _rep, left(v_nota, 300), auth.uid(), now())
  ON CONFLICT (lead_id) DO UPDATE SET modo = excluded.modo, representante_party_id = excluded.representante_party_id,
    nota = excluded.nota, definido_por = excluded.definido_por, definido_em = excluded.definido_em;
  -- 0435: escolher o destino libera a consultora para a montagem (o cadastro automático nasce escondido).
  IF l.party_id IS NOT NULL THEN
    UPDATE parties SET status = 'em_analise', updated_at = now() WHERE id = l.party_id AND status = 'rascunho';
    v_liberou := FOUND;
  END IF;
  PERFORM public.crm_log(_lead, 'envio',
    CASE _modo WHEN 'correios' THEN 'Maleta: a Lardan monta e envia pelos Correios'
               WHEN 'interno' THEN 'Maleta: Comercial Interno monta e entrega'
               ELSE 'Maleta: encaminhada para o representante ' || v_nome END,
    v_nota, jsonb_build_object('modo', _modo, 'representante', _rep, 'liberou_montagem', v_liberou), NULL);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'captacao.envio_definido', 'leads', _lead::text, jsonb_build_object('modo', _modo, 'representante', _rep, 'liberou_montagem', v_liberou));
  RETURN jsonb_build_object('modo', _modo, 'representante', v_nome, 'liberou_montagem', v_liberou);
END $function$;

CREATE OR REPLACE FUNCTION public.captacao_montagem_painel() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v_colab boolean; v_itens jsonb; v_media numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.can_manage_kits(auth.uid()) OR public.has_capability(auth.uid(), 'candidaturas.view')) THEN
    RAISE EXCEPTION 'sem_permissao' USING errcode = '42501';
  END IF;
  v_colab := public.meu_acesso_colab() AND NOT public.colab_rede_toda();
  SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.desde), '[]'::jsonb) INTO v_itens FROM (
    SELECT l.id AS lead_id, l.party_id, l.full_name AS nome, p.code, public.cpf_mascarado(p.doc) AS cpf, l.city AS cidade, l.uf,
           cp.praca_id, (SELECT pr.nome FROM cob_pracas pr WHERE pr.id = cp.praca_id) AS praca,
           coalesce(en.modo, 'representante') AS modo,
           (SELECT rp.display_name FROM parties rp WHERE rp.id = coalesce(en.representante_party_id, l.representante_party_id)) AS representante,
           en.definido_em, ca.assinado_em AS contrato_assinado_em,
           (p.id IS NOT NULL AND p.status::text <> 'rascunho') AS liberada,
           coalesce(greatest(en.definido_em, ca.assinado_em), l.won_at, l.updated_at) AS desde
      FROM leads l
      LEFT JOIN captacao_envios en ON en.lead_id = l.id
      LEFT JOIN parties p ON p.id = l.party_id
      LEFT JOIN consultant_profiles cp ON cp.party_id = l.party_id
      LEFT JOIN LATERAL (SELECT a.assinado_em FROM assinaturas_digitais a
                          WHERE a.party_id = l.party_id AND a.tipo = 'contrato' AND a.status = 'assinado' AND a.invalidada_em IS NULL
                          ORDER BY a.assinado_em DESC NULLS LAST LIMIT 1) ca ON true
     WHERE l.outcome = 'ganha' AND l.archived_at IS NULL AND public.crm_lead_maleta(l) IS NULL
       AND (en.lead_id IS NOT NULL OR (public.captacao_canal(l) = 'representante' AND l.representante_party_id IS NOT NULL))
       AND (NOT v_colab OR coalesce(en.modo, 'representante') <> 'representante'
            OR coalesce(en.representante_party_id, l.representante_party_id) = ANY (public.colab_reps()))
     LIMIT 500) s;
  SELECT round(avg(extract(epoch FROM (m.em - ca.assinado_em)) / 3600)::numeric, 1) INTO v_media
    FROM leads l
    JOIN LATERAL (SELECT a.assinado_em FROM assinaturas_digitais a
                   WHERE a.party_id = l.party_id AND a.tipo = 'contrato' AND a.status = 'assinado' AND a.invalidada_em IS NULL
                   ORDER BY a.assinado_em LIMIT 1) ca ON true
    JOIN LATERAL (SELECT min(kc.created_at) AS em FROM kit_cycles kc
                   WHERE kc.consultora_party_id = l.party_id AND kc.status::text <> 'cancelada') m ON m.em IS NOT NULL
   WHERE l.outcome = 'ganha' AND l.party_id IS NOT NULL AND ca.assinado_em > now() - interval '90 days' AND m.em >= ca.assinado_em;
  RETURN jsonb_build_object('itens', v_itens, 'media_horas', v_media, 'agora', now());
END $f$;
REVOKE ALL ON FUNCTION public.captacao_montagem_painel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.captacao_montagem_painel() TO authenticated, service_role;