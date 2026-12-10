-- 0511 — Captação destravada (Diego/Daniel, 10/12): a candidata envia 3 fotos (documento, comprovante de residência e selfie);
-- a frente da casa deixa de ser pedida. A conferência automática só segura por nome/CPF; o resto vira aviso para a equipe.
CREATE OR REPLACE FUNCTION public.captacao_documentos_exigidos()
 RETURNS text[] LANGUAGE sql IMMUTABLE
AS $$ SELECT ARRAY['documento', 'comprovante', 'selfie']::text[] $$;
REVOKE ALL ON FUNCTION public.captacao_documentos_exigidos() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.captacao_documentos_exigidos() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.candidatura_documentos_finalizar(_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v public.candidatura_documentos_link := public.candidatura_documentos_por_token(_token); n int; v_dec text; v_aprovou boolean := false;
BEGIN
  SELECT count(DISTINCT tipo) INTO n FROM candidatura_documentos
   WHERE lead_id = v.lead_id AND substituido_em IS NULL AND situacao IN ('enviado', 'conferido')
     AND tipo = ANY (public.captacao_documentos_exigidos());
  IF n < cardinality(public.captacao_documentos_exigidos()) THEN RAISE EXCEPTION 'faltam_documentos'; END IF;
  IF v.finalizado_em IS NOT NULL THEN RETURN jsonb_build_object('ja_enviado', true); END IF;
  UPDATE candidatura_documentos_link SET finalizado_em = now() WHERE lead_id = v.lead_id;
  PERFORM public.crm_log(v.lead_id, 'documentos', 'Documentos enviados pela candidata', NULL, '{}'::jsonb, NULL);
  -- pré-aprovada (teste + crédito dentro da regra): aprova sozinha agora
  SELECT d.decisao INTO v_dec FROM captacao_decisoes d WHERE d.lead_id = v.lead_id ORDER BY d.decidido_em DESC LIMIT 1;
  IF v_dec = 'aprovada_automatica' AND EXISTS (SELECT 1 FROM leads WHERE id = v.lead_id AND outcome = 'aberta')
     AND cardinality(public.captacao_requisitos_falta(public.captacao_requisitos(v.lead_id))) = 0 THEN
    PERFORM public.captacao_aprovar_interno(v.lead_id, NULL, 'Aprovada automaticamente: teste, crédito e documentos ok', true);
    v_aprovou := true;
  END IF;
  RETURN jsonb_build_object('ja_enviado', false, 'aprovada', v_aprovou);
END $function$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_gatilho_doc()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT tipo) INTO n FROM candidatura_documentos
   WHERE lead_id = NEW.lead_id AND substituido_em IS NULL AND situacao = 'conferido'
     AND tipo = ANY (public.captacao_documentos_exigidos());
  IF n < cardinality(public.captacao_documentos_exigidos())
     OR NOT EXISTS (SELECT 1 FROM candidatura_documentos_link k WHERE k.lead_id = NEW.lead_id AND k.finalizado_em IS NOT NULL) THEN RETURN NULL; END IF;
  INSERT INTO captacao_esteira (lead_id, etapa) VALUES (NEW.lead_id, 'contrato')
  ON CONFLICT (lead_id) DO UPDATE SET etapa = 'contrato', tentativas = 0, proxima_em = now(), erro = NULL, atualizado_em = now()
    WHERE captacao_esteira.etapa IN ('conferir', 'revisao');
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_iniciar(_lead uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n int; v text;
BEGIN
  PERFORM public.crm_require('candidaturas.edit');
  IF NOT EXISTS (SELECT 1 FROM candidatura_documentos_link k WHERE k.lead_id = _lead AND k.finalizado_em IS NOT NULL) THEN
    RAISE EXCEPTION 'Ela ainda não terminou de enviar os documentos.';
  END IF;
  SELECT count(DISTINCT tipo) INTO n FROM candidatura_documentos
   WHERE lead_id = _lead AND substituido_em IS NULL AND situacao = 'conferido' AND tipo = ANY (public.captacao_documentos_exigidos());
  v := CASE WHEN n >= cardinality(public.captacao_documentos_exigidos()) THEN 'contrato' ELSE 'conferir' END;
  INSERT INTO captacao_esteira (lead_id, etapa) VALUES (_lead, v)
  ON CONFLICT (lead_id) DO UPDATE SET etapa = v, tentativas = 0, proxima_em = now(), erro = NULL, atualizado_em = now()
    WHERE captacao_esteira.etapa IN ('conferir', 'revisao', 'parada', 'contrato');
  PERFORM public.crm_log(_lead, 'documentos', CASE WHEN v = 'contrato' THEN 'Contrato pedido pela equipe' ELSE 'Conferência automática pedida pela equipe' END, NULL, '{}'::jsonb, NULL);
  SELECT etapa INTO v FROM captacao_esteira WHERE lead_id = _lead;
  RETURN v;
END $function$;

CREATE OR REPLACE FUNCTION public.captacao_requisitos_falta(_r jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT CASE WHEN coalesce((_r->>'isenta')::boolean, false) OR coalesce(_r->>'canal', 'site') = 'representante' THEN '{}'::text[] ELSE array_remove(ARRAY[
    CASE WHEN NOT coalesce((_r->>'teste')::boolean, false) THEN 'o teste DISC' END,
    CASE WHEN NOT coalesce((_r->>'credito')::boolean, false) THEN 'a consulta na Assertiva' END,
    CASE WHEN NOT coalesce((_r->>'documentos')::boolean, false) THEN 'os documentos (3 fotos)' END], NULL) END
$function$;

CREATE OR REPLACE FUNCTION public.captacao_esteira_ia_registrar(_lead uuid, _resultado text, _ia jsonb, _modelo text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_etapa text; v_avisos text;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  IF _resultado NOT IN ('aprovado', 'revisao') THEN RAISE EXCEPTION 'Resultado inválido.'; END IF;
  UPDATE captacao_esteira SET ia = _ia, ia_resultado = _resultado, ia_modelo = left(_modelo, 80), ia_em = now(), erro = NULL, atualizado_em = now(),
         etapa = CASE WHEN etapa = 'conferir' AND _resultado = 'revisao' THEN 'revisao' ELSE etapa END
   WHERE lead_id = _lead;
  IF NOT FOUND THEN RAISE EXCEPTION 'Candidata fora da fila de conferência.'; END IF;
  v_avisos := nullif(left(coalesce((SELECT string_agg(m, ' · ') FROM jsonb_array_elements_text(coalesce(_ia->'avisos', '[]'::jsonb)) m), ''), 600), '');
  IF _resultado = 'aprovado' THEN
    UPDATE candidatura_documentos SET situacao = 'conferido', motivo = NULL, conferido_em = now()
     WHERE lead_id = _lead AND substituido_em IS NULL AND situacao = 'enviado';
    UPDATE captacao_esteira SET etapa = 'contrato', tentativas = 0, proxima_em = now(), atualizado_em = now()
     WHERE lead_id = _lead AND etapa = 'conferir';
    PERFORM public.crm_log(_lead, 'documentos',
      CASE WHEN v_avisos IS NULL THEN 'Documentos conferidos automaticamente' ELSE 'Documentos conferidos automaticamente, com avisos' END,
      'Nome e CPF do documento batem com o cadastro.' || coalesce(' Avisos (não seguram a candidata): ' || v_avisos, ''),
      jsonb_build_object('automatica', true, 'avisos', coalesce(_ia->'avisos', '[]'::jsonb)), NULL);
  ELSE
    PERFORM public.crm_log(_lead, 'documentos', 'Conferência automática pediu o olhar de uma pessoa',
      left(coalesce((SELECT string_agg(m, ' · ') FROM jsonb_array_elements_text(coalesce(_ia->'motivos', '[]'::jsonb)) m), ''), 600),
      jsonb_build_object('automatica', true), NULL);
  END IF;
  SELECT etapa INTO v_etapa FROM captacao_esteira WHERE lead_id = _lead;
  RETURN v_etapa;
END $function$;

-- Aprovadas: os avisos da conferência aparecem ao lado do nome.
DO $patch$
DECLARE d text := pg_get_functiondef('public.captacao_aprovadas(text)'::regprocedure);
  a text := $a$'motivos', coalesce(e.ia->'motivos', '[]'::jsonb), 'erro', e.erro)$a$;
  b text := $b$'motivos', coalesce(e.ia->'motivos', '[]'::jsonb), 'avisos', coalesce(e.ia->'avisos', '[]'::jsonb), 'erro', e.erro)$b$;
BEGIN
  IF position(b in d) > 0 THEN RETURN; END IF;
  IF position(a in d) = 0 THEN RAISE EXCEPTION '0511: trecho de captacao_aprovadas não encontrado'; END IF;
  EXECUTE replace(d, a, b);
END $patch$;
