-- 0481 (Diego, 09/12/2026): autonomia total do representante na rua.
-- Teste DISC, consulta na Assertiva e fotos dos documentos são opcionais para a candidata da carteira dele.
-- A maleta sai na hora; o que foi pulado fica registrado na aprovação. Candidata do site continua igual.

CREATE OR REPLACE FUNCTION public.captacao_requisitos_falta(_r jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT CASE WHEN coalesce((_r->>'isenta')::boolean, false) OR coalesce(_r->>'canal', 'site') = 'representante' THEN '{}'::text[] ELSE array_remove(ARRAY[
    CASE WHEN NOT coalesce((_r->>'teste')::boolean, false) THEN 'o teste DISC' END,
    CASE WHEN NOT coalesce((_r->>'credito')::boolean, false) THEN 'a consulta na Assertiva' END,
    CASE WHEN NOT coalesce((_r->>'documentos')::boolean, false) THEN 'os documentos (4 fotos)' END], NULL) END
$function$;

CREATE OR REPLACE FUNCTION public.captacao_aprovacao_guarda()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_key text; falta text[];
BEGIN
  IF NEW.outcome = 'ganha' AND OLD.outcome IS DISTINCT FROM 'ganha' THEN
    NULL;
  ELSIF NEW.stage_id IS DISTINCT FROM OLD.stage_id AND NEW.outcome IS DISTINCT FROM 'ganha' THEN
    SELECT key INTO v_key FROM candidatura_stages WHERE id = NEW.stage_id;
    IF v_key NOT IN ('aprovada', 'onboarding') THEN RETURN NEW; END IF;
  ELSE
    RETURN NEW;
  END IF;
  falta := public.captacao_requisitos_falta(public.captacao_requisitos(NEW.id));
  IF cardinality(falta) > 0 THEN
    RAISE EXCEPTION 'Ainda não dá para aprovar: falta %.', array_to_string(falta, ', ')
      USING errcode = 'P0001', hint = 'Pelo site: teste DISC, consulta na Assertiva e documentos. Pelo representante: nada é obrigatório.';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.rep_candidata_aprovar(_rep uuid, _lead uuid, _nota text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; c candidatura_credito_consultas; req jsonb; falta text[]; v_fora boolean; v_sem_teste boolean; v_sem_consulta boolean; v_sem_docs boolean; v_nota text;
BEGIN
  IF NOT public.rep_portal_pode(_rep) THEN RAISE EXCEPTION 'Sem acesso a esta carteira.' USING errcode = '42501'; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead FOR UPDATE;
  IF l.id IS NULL OR l.representante_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta candidata não é sua.'; END IF;
  IF l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Esta candidatura não está mais aberta.'; END IF;
  req := public.captacao_requisitos(_lead);
  -- 0481: na carteira do representante nada é obrigatório; o que foi pulado fica registrado
  falta := public.captacao_requisitos_falta(req || jsonb_build_object('canal', 'representante'));
  IF cardinality(falta) > 0 THEN RAISE EXCEPTION 'Ainda não dá para aprovar: falta %.', array_to_string(falta, ', '); END IF;
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  v_sem_teste := NOT coalesce((req->>'teste')::boolean, false);
  v_sem_consulta := c.id IS NULL;
  v_sem_docs := NOT coalesce((req->>'documentos')::boolean, false) AND NOT coalesce((req->>'isenta')::boolean, false);
  v_fora := c.id IS NOT NULL AND NOT (c.situacao = 'ok' AND c.resultado = 'aprovada_regra');
  v_nota := 'Aprovada pelo representante'
    || CASE WHEN v_sem_teste THEN ', sem o teste DISC' ELSE '' END
    || CASE WHEN v_sem_consulta THEN ', sem consulta na Assertiva' ELSE '' END
    || CASE WHEN v_sem_docs THEN ', sem as fotos dos documentos' ELSE '' END
    || CASE WHEN v_fora THEN ' com o crédito fora da regra'
              || CASE WHEN c.score IS NOT NULL THEN ' (score ' || c.score || coalesce(', mínimo ' || c.score_minimo, '') || ')' ELSE '' END
            ELSE '' END
    || CASE WHEN nullif(btrim(coalesce(_nota, '')), '') IS NOT NULL THEN ': ' || btrim(_nota) ELSE '' END;
  -- a guarda da aprovação lê o canal do cadastro; candidata na carteira do representante é decisão dele
  IF public.captacao_canal(l) <> 'representante' THEN
    UPDATE leads SET representante_origem = coalesce(representante_origem, 'manual') WHERE id = _lead AND representante_origem IS NULL;
  END IF;
  PERFORM public.captacao_aprovar_interno(_lead, auth.uid(), v_nota, false);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'captacao.aprovada_representante', 'leads', _lead::text,
          jsonb_build_object('representante', _rep, 'nota', left(_nota, 300), 'credito_fora_da_regra', v_fora,
                             'sem_teste', v_sem_teste, 'sem_consulta', v_sem_consulta, 'sem_documentos', v_sem_docs,
                             'score', c.score, 'score_minimo', c.score_minimo));
  RETURN jsonb_build_object('ok', true, 'credito_fora_da_regra', v_fora, 'sem_teste', v_sem_teste, 'sem_consulta', v_sem_consulta, 'sem_documentos', v_sem_docs);
END $function$;

CREATE OR REPLACE FUNCTION public.rep_maleta_repassar(_rep uuid, _cycle uuid, _consultora uuid DEFAULT NULL::uuid, _lead uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); c kit_cycles; r remessas; le leads; pid uuid; virou_consultora boolean := false; fw jsonb; carteira jsonb;
BEGIN
  IF NOT public.rep_portal_pode(_rep) THEN RAISE EXCEPTION 'Sem permissão.' USING errcode = '42501'; END IF;
  IF (_consultora IS NULL) = (_lead IS NULL) THEN RAISE EXCEPTION 'Escolha uma consultora ou uma candidata.'; END IF;
  SELECT * INTO c FROM kit_cycles WHERE id = _cycle FOR UPDATE;
  IF c.id IS NULL OR c.custodian_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta maleta não está com você.'; END IF;
  IF c.consultora_party_id IS NOT NULL THEN RAISE EXCEPTION 'Esta maleta já tem consultora.'; END IF;
  IF c.status <> 'transito' THEN RAISE EXCEPTION 'Confirme o recebimento da maleta antes de passar.'; END IF;
  SELECT * INTO r FROM remessas WHERE id = c.remessa_id;

  IF _consultora IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM consultant_profiles WHERE party_id = _consultora AND representative_party_id = _rep) THEN
      RAISE EXCEPTION 'Esta consultora não é da sua carteira.';
    END IF;
    pid := _consultora;
  ELSE
    SELECT * INTO le FROM leads WHERE id = _lead FOR UPDATE;
    IF le.id IS NULL OR le.representante_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta candidata não é sua.'; END IF;
    -- 0481 (Diego, 09/12): na rua o representante decide. Candidatura aberta é aprovada por ele na própria entrega,
    -- com ou sem teste, consulta e documentos; fica registrado no nome dele. Só a reprovada não recebe.
    IF NOT coalesce(public.captacao_lead_liberado(le.id), false) THEN
      IF le.outcome = 'aberta' AND le.archived_at IS NULL AND le.status::text <> 'recusado' THEN
        PERFORM public.rep_candidata_aprovar(_rep, le.id, 'na entrega da maleta');
        SELECT * INTO le FROM leads WHERE id = _lead;
      ELSE
        RAISE EXCEPTION 'Esta candidatura está encerrada como não aprovada, então não recebe maleta. Se foi você quem reprovou, desfaça na lista da Captação.';
      END IF;
    END IF;
    pid := le.party_id;
    IF pid IS NULL AND le.cpf_digits IS NOT NULL THEN
      SELECT id INTO pid FROM parties WHERE doc_digits = le.cpf_digits ORDER BY is_active DESC, created_at LIMIT 1;
    END IF;
    IF pid IS NULL THEN
      INSERT INTO parties (kind, display_name, legal_name, doc, doc_digits, status, created_by)
      VALUES ('pessoa', le.full_name, le.full_name, le.cpf, le.cpf_digits, 'em_analise', uid) RETURNING id INTO pid;
      INSERT INTO contact_points (party_id, kind, value, is_primary) VALUES (pid, 'whatsapp', le.whatsapp, true);
      INSERT INTO party_addresses (party_id, label, postal_code, street, street_number, no_number, city, uf, is_primary)
      VALUES (pid, 'Principal', le.postal_code, le.street, le.street_number, le.no_number, le.city, le.uf, true);
    END IF;
    INSERT INTO party_roles (party_id, role, status, started_at, created_by) VALUES (pid, 'candidata', 'aprovado', current_date, uid) ON CONFLICT DO NOTHING;
    UPDATE leads SET party_id = pid, status = 'aprovado', updated_at = now() WHERE id = le.id;
    INSERT INTO party_links (party_id, entity_type, entity_id) VALUES (pid, 'lead', le.id) ON CONFLICT DO NOTHING;
    INSERT INTO lead_events (lead_id, event_type, note, actor_id)
    VALUES (le.id, 'conversao', 'Recebeu maleta do representante (pessoa ' || pid::text || ')', uid);
    virou_consultora := true;
  END IF;

  -- a candidata vira consultora da carteira dele, na praça da remessa
  INSERT INTO party_roles (party_id, role, status, started_at, created_by) VALUES (pid, 'consultora', 'ativo', current_date, uid) ON CONFLICT DO NOTHING;
  INSERT INTO consultant_profiles (party_id, representative_party_id, praca_id, joined_at, origin)
  VALUES (pid, _rep, r.praca_id, current_date, 'Maleta do representante')
  ON CONFLICT (party_id) DO UPDATE SET representative_party_id = coalesce(consultant_profiles.representative_party_id, excluded.representative_party_id),
                                       praca_id = coalesce(consultant_profiles.praca_id, excluded.praca_id);
  -- 0292: cadastro que já existia em outra carteira passa para a carteira de quem entregou a maleta
  carteira := public.consultora_carteira_seguir(pid, _rep, r.praca_id, c.id, 'rep_maleta_repassar');

  UPDATE kit_cycles SET consultora_party_id = pid, updated_by = uid, updated_at = now() WHERE id = c.id;
  INSERT INTO kit_events (cycle_id, kind, actor_user_id, payload)
  VALUES (c.id, 'maleta.repassada', uid, jsonb_build_object('representante', _rep, 'consultora', pid, 'candidata', _lead, 'carteira', carteira));
  fw := public.kit_transfer_forward(c.id, jsonb_build_object('note', 'Repasse do representante'));
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'maleta.repasse_representante', 'kit_cycles', c.id::text, jsonb_build_object('representante', _rep, 'consultora', pid, 'candidata', _lead, 'carteira', carteira));
  RETURN jsonb_build_object('consultora_party_id', pid, 'nova_consultora', virou_consultora, 'carteira_mudou', carteira IS NOT NULL) || coalesce(fw, '{}'::jsonb);
END $function$;