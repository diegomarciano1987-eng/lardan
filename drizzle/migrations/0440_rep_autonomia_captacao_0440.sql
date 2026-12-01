-- 0440 (Diego, 01/12): na rua o representante tem autonomia total. DISC e Assertiva continuam na tela,
-- mas só as 4 fotos dos documentos são obrigatórias no canal representante. Site segue como está.

CREATE OR REPLACE FUNCTION public.captacao_requisitos(_lead uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'teste', EXISTS (SELECT 1 FROM candidatura_testes t WHERE t.lead_id = l.id AND t.cancelado_em IS NULL AND t.concluido_em IS NOT NULL),
    'credito', EXISTS (SELECT 1 FROM candidatura_credito_consultas c WHERE c.lead_id = l.id AND c.situacao <> 'erro'),
    'documentos', EXISTS (SELECT 1 FROM candidatura_documentos_link d WHERE d.lead_id = l.id AND d.finalizado_em IS NOT NULL),
    'isenta', EXISTS (SELECT 1 FROM captacao_gate_isentas i WHERE i.lead_id = l.id) OR public.crm_lead_maleta(l) IS NOT NULL,
    'canal', public.captacao_canal(l))
  FROM leads l WHERE l.id = _lead
$function$;

CREATE OR REPLACE FUNCTION public.captacao_requisitos_falta(_r jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT CASE WHEN coalesce((_r->>'isenta')::boolean, false) THEN '{}'::text[] ELSE array_remove(ARRAY[
    CASE WHEN coalesce(_r->>'canal', 'site') <> 'representante' AND NOT coalesce((_r->>'teste')::boolean, false) THEN 'o teste DISC' END,
    CASE WHEN coalesce(_r->>'canal', 'site') <> 'representante' AND NOT coalesce((_r->>'credito')::boolean, false) THEN 'a consulta na Assertiva' END,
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
      USING errcode = 'P0001', hint = 'Pelo site: teste DISC, consulta na Assertiva e documentos. Pelo representante: os documentos.';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.rep_candidata_pedir_documentos(_rep uuid, _lead uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; c candidatura_credito_consultas; v_tok text;
BEGIN
  IF NOT public.rep_portal_pode(_rep) THEN RAISE EXCEPTION 'Sem acesso a esta carteira.' USING errcode = '42501'; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL OR l.representante_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta candidata não é sua.'; END IF;
  IF l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Esta candidatura não está mais aberta.'; END IF;
  -- 0440: não espera teste nem consulta; o representante pede quando quiser
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  v_tok := public.candidatura_documentos_link_garantir(_lead);
  PERFORM public.crm_log(_lead, 'documentos', 'Documentos pedidos pelo representante', NULL, jsonb_build_object('representante', _rep), NULL);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'captacao.documentos_pedidos_representante', 'leads', _lead::text,
          jsonb_build_object('representante', _rep, 'sem_consulta', c.id IS NULL,
                             'credito_fora_da_regra', c.id IS NOT NULL AND NOT (c.situacao = 'ok' AND c.resultado = 'aprovada_regra')));
  RETURN v_tok;
END $function$;

CREATE OR REPLACE FUNCTION public.rep_candidata_aprovar(_rep uuid, _lead uuid, _nota text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; c candidatura_credito_consultas; req jsonb; falta text[]; v_fora boolean; v_sem_teste boolean; v_sem_consulta boolean; v_nota text;
BEGIN
  IF NOT public.rep_portal_pode(_rep) THEN RAISE EXCEPTION 'Sem acesso a esta carteira.' USING errcode = '42501'; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead FOR UPDATE;
  IF l.id IS NULL OR l.representante_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta candidata não é sua.'; END IF;
  IF l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Esta candidatura não está mais aberta.'; END IF;
  req := public.captacao_requisitos(_lead);
  -- 0440: na carteira do representante só os documentos são obrigatórios
  falta := public.captacao_requisitos_falta(req || jsonb_build_object('canal', 'representante'));
  IF cardinality(falta) > 0 THEN RAISE EXCEPTION 'Ainda não dá para aprovar: falta %.', array_to_string(falta, ', '); END IF;
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  v_sem_teste := NOT coalesce((req->>'teste')::boolean, false);
  v_sem_consulta := c.id IS NULL;
  v_fora := c.id IS NOT NULL AND NOT (c.situacao = 'ok' AND c.resultado = 'aprovada_regra');
  v_nota := 'Aprovada pelo representante'
    || CASE WHEN v_sem_teste THEN ', sem o teste DISC' ELSE '' END
    || CASE WHEN v_sem_consulta THEN ', sem consulta na Assertiva' ELSE '' END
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
                             'sem_teste', v_sem_teste, 'sem_consulta', v_sem_consulta,
                             'score', c.score, 'score_minimo', c.score_minimo));
  RETURN jsonb_build_object('ok', true, 'credito_fora_da_regra', v_fora, 'sem_teste', v_sem_teste, 'sem_consulta', v_sem_consulta);
END $function$;

CREATE OR REPLACE FUNCTION public.rep_candidata_situacao(_rep uuid, _lead uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; t candidatura_testes; tc candidatura_testes; d captacao_decisoes; c candidatura_credito_consultas;
        v_sit text; v_lib boolean; dl record; req jsonb; falta text[]; v_credito text; v_aberta boolean;
BEGIN
  IF NOT public.rep_portal_pode(_rep) THEN RAISE EXCEPTION 'Sem acesso a esta carteira.' USING errcode = '42501'; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL OR l.representante_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta candidata não é sua.'; END IF;
  v_lib := coalesce(public.captacao_lead_liberado(_lead), false);
  v_aberta := l.outcome = 'aberta' AND l.archived_at IS NULL;
  SELECT * INTO t FROM candidatura_testes WHERE lead_id = _lead AND cancelado_em IS NULL AND concluido_em IS NULL AND expira_em > now()
   ORDER BY criado_em DESC LIMIT 1;
  SELECT * INTO tc FROM candidatura_testes WHERE lead_id = _lead AND cancelado_em IS NULL AND concluido_em IS NOT NULL
   ORDER BY concluido_em DESC LIMIT 1;
  SELECT * INTO d FROM captacao_decisoes WHERE lead_id = _lead ORDER BY decidido_em DESC LIMIT 1;
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  SELECT token, finalizado_em, expira_em INTO dl FROM candidatura_documentos_link WHERE lead_id = _lead;
  req := public.captacao_requisitos(_lead);
  -- 0440: para o representante só os documentos são obrigatórios
  falta := public.captacao_requisitos_falta(req || jsonb_build_object('canal', 'representante'));
  v_credito := CASE WHEN c.id IS NULL THEN 'sem_consulta' WHEN c.situacao = 'ok' AND c.resultado = 'aprovada_regra' THEN 'dentro' ELSE 'fora' END;
  v_sit := CASE
    WHEN l.outcome = 'perdida' OR l.status::text = 'recusado' THEN 'reprovada'
    WHEN v_lib THEN 'aprovada'
    WHEN tc.id IS NULL THEN CASE WHEN t.id IS NULL THEN 'sem_teste' ELSE 'teste_em_andamento' END
    WHEN d.id IS NULL OR d.decidido_em < tc.concluido_em THEN 'aguardando_decisao'
    WHEN d.decisao = 'aprovada_automatica' THEN 'documentos'
    ELSE 'analise' END;
  RETURN jsonb_build_object(
    'situacao', v_sit, 'liberada', v_lib,
    'isenta', EXISTS (SELECT 1 FROM captacao_gate_isentas i WHERE i.lead_id = _lead),
    'teste_token', CASE WHEN tc.id IS NULL THEN t.token END, 'teste_parte', t.parte, 'teste_concluido_em', tc.concluido_em,
    'teste_feito', tc.id IS NOT NULL,
    'credito', v_credito,
    'tem_cpf', coalesce(l.cpf_digits, '') ~ '^[0-9]{11}$',
    'documentos_token', CASE WHEN l.outcome IN ('aberta', 'ganha') AND dl.token IS NOT NULL AND dl.expira_em > now() AND dl.finalizado_em IS NULL THEN dl.token END,
    'documentos_enviados', dl.finalizado_em IS NOT NULL,
    'requisitos', req, 'falta', to_jsonb(falta),
    'resumo', jsonb_build_object(
        'semaforo', coalesce(tc.resultado->>'semaforo_final', tc.resultado->>'semaforo_base'),
        'perfil_disc', tc.resultado->>'disc_principal',
        'ipl', tc.resultado->'ipl',
        'credito', v_credito, 'score', c.score, 'score_minimo', c.score_minimo,
        'motivos', CASE WHEN d.decisao = 'revisao' THEN to_jsonb(d.motivos) ELSE '[]'::jsonb END),
    'representante_decide', true,
    'pode_aprovar', v_aberta AND NOT v_lib AND cardinality(falta) = 0,
    'pode_pedir_documentos', v_aberta AND NOT v_lib AND dl.finalizado_em IS NULL AND (dl.token IS NULL OR dl.expira_em <= now()));
END $function$;