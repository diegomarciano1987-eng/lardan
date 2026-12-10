-- 0501 (Diego, 10/12/2026): a trava "cliente com cobrança judicial" só vale com acordo judicial vigente ou dívida judicial
-- em aberto (título que já existia quando a pessoa foi encaminhada ao judicial); processo pode ser encerrado/quitado e reaberto.
-- Extrato: Pix com CPF mostra a pessoa na lista e as cobranças do Asaas sem título dela.

ALTER TABLE public.cob_judicial
  ADD COLUMN IF NOT EXISTS encerrado_em timestamptz,
  ADD COLUMN IF NOT EXISTS encerrado_por uuid,
  ADD COLUMN IF NOT EXISTS encerrado_tipo text,
  ADD COLUMN IF NOT EXISTS encerrado_motivo text;
ALTER TABLE public.cob_judicial DROP CONSTRAINT IF EXISTS cob_judicial_encerrado_tipo_ck;
ALTER TABLE public.cob_judicial ADD CONSTRAINT cob_judicial_encerrado_tipo_ck
  CHECK (encerrado_tipo IS NULL OR encerrado_tipo IN ('quitado', 'encerrado'));

CREATE OR REPLACE FUNCTION public.cob_judicial_estado(_party uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ps uuid[]; v_tem boolean; v_corte timestamptz; v_ultimo_proc timestamptz; e record; v_enc boolean := false;
  v_acordo boolean; v_div bigint := 0; v_procs jsonb;
BEGIN
  ps := coalesce(public.party_e_unificadas(_party), ARRAY[]::uuid[]) || _party;
  SELECT max(jp.created_at) INTO v_ultimo_proc FROM cob_judicial_processos jp WHERE jp.party_id = ANY (ps);
  SELECT j.party_id, j.encaminhado_em, j.encerrado_em, j.encerrado_por, j.encerrado_tipo, j.encerrado_motivo INTO e
    FROM cob_judicial j WHERE j.party_id = ANY (ps) ORDER BY (j.party_id = _party) DESC, j.encaminhado_em DESC LIMIT 1;
  v_tem := e.party_id IS NOT NULL OR v_ultimo_proc IS NOT NULL;
  IF NOT v_tem THEN
    RETURN jsonb_build_object('tem_processo', false, 'encerrado', false, 'acordo_vigente', false, 'divida_judicial_cents', 0, 'trava', false, 'processos', '[]'::jsonb);
  END IF;
  -- encerramento vale até chegar um processo novo da planilha do jurídico
  v_enc := e.encerrado_em IS NOT NULL AND (v_ultimo_proc IS NULL OR v_ultimo_proc <= e.encerrado_em);
  v_corte := greatest(coalesce((SELECT max(j.encaminhado_em) FROM cob_judicial j WHERE j.party_id = ANY (ps)), '-infinity'::timestamptz),
                      coalesce(v_ultimo_proc, '-infinity'::timestamptz));
  v_acordo := EXISTS (SELECT 1 FROM cob_judicial_acordos a WHERE a.party_id = ANY (ps) AND a.status = 'vigente');
  SELECT coalesce(sum(x.saldo), 0) INTO v_div FROM (
    SELECT public.fin_installment_saldo(i.id) AS saldo
      FROM financial_titles t JOIN financial_installments i ON i.title_id = t.id
     WHERE t.party_id = ANY (ps) AND t.direction = 'receivable' AND t.status IN ('ativo', 'aprovado')
       AND i.settlement_status IN ('nao_liquidado', 'parcial') AND t.created_at <= v_corte) x WHERE x.saldo > 0;
  SELECT coalesce(jsonb_agg(DISTINCT n), '[]'::jsonb) INTO v_procs FROM (
    SELECT nullif(j.processo, '') n FROM cob_judicial j WHERE j.party_id = ANY (ps)
    UNION SELECT nullif(jp.numero_processo, '') FROM cob_judicial_processos jp WHERE jp.party_id = ANY (ps)) q WHERE n IS NOT NULL;
  RETURN jsonb_build_object('tem_processo', true, 'encerrado', v_enc,
    'encerrado_em', CASE WHEN v_enc THEN e.encerrado_em END, 'encerrado_tipo', CASE WHEN v_enc THEN e.encerrado_tipo END,
    'encerrado_motivo', CASE WHEN v_enc THEN e.encerrado_motivo END,
    'encerrado_por', CASE WHEN v_enc THEN (SELECT full_name FROM profiles WHERE id = e.encerrado_por) END,
    'acordo_vigente', v_acordo, 'divida_judicial_cents', v_div, 'processos', v_procs,
    'trava', NOT v_enc AND (v_acordo OR v_div > 0));
END $function$;

CREATE OR REPLACE FUNCTION public.cob_judicial_trava(_party uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT coalesce((public.cob_judicial_estado(_party)->>'trava')::boolean, false) $function$;

CREATE OR REPLACE FUNCTION public.cob_judicial_situacao(_party uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (public.cob_pode_ler(auth.uid()) OR public.has_capability(auth.uid(), 'finance.statement.view')
          OR public.has_capability(auth.uid(), 'finance.receivable.view')) THEN
    RAISE EXCEPTION 'Sem permissão' USING errcode = '42501'; END IF;
  RETURN public.cob_judicial_estado(_party);
END $function$;

CREATE OR REPLACE FUNCTION public.cob_judicial_encerrar(_party uuid, _tipo text, _motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE est jsonb; v_proc text;
BEGIN
  IF NOT public.cob_pode(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão de cobrança' USING errcode = '42501'; END IF;
  IF _tipo IS NULL OR _tipo NOT IN ('quitado', 'encerrado') THEN RAISE EXCEPTION 'Informe se o processo foi quitado ou encerrado.'; END IF;
  IF length(trim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (pelo menos 5 letras).'; END IF;
  est := public.cob_judicial_estado(_party);
  IF NOT (est->>'tem_processo')::boolean THEN RAISE EXCEPTION 'Esta pessoa não tem processo judicial cadastrado.'; END IF;
  IF (est->>'encerrado')::boolean THEN RAISE EXCEPTION 'O processo desta pessoa já está encerrado.'; END IF;
  IF (est->>'acordo_vigente')::boolean THEN
    RAISE EXCEPTION 'Há acordo judicial vigente: marque o acordo como cumprido, descumprido ou cancelado antes de encerrar o processo.'; END IF;
  SELECT numero_processo INTO v_proc FROM cob_judicial_processos WHERE party_id = _party ORDER BY created_at DESC LIMIT 1;
  INSERT INTO cob_judicial (party_id, processo, observacao, encaminhado_por, updated_by, encerrado_em, encerrado_por, encerrado_tipo, encerrado_motivo)
  VALUES (_party, v_proc, 'Registro criado no encerramento do processo', auth.uid(), auth.uid(), now(), auth.uid(), _tipo, left(trim(_motivo), 500))
  ON CONFLICT (party_id) DO UPDATE SET encerrado_em = now(), encerrado_por = auth.uid(), encerrado_tipo = excluded.encerrado_tipo,
    encerrado_motivo = excluded.encerrado_motivo, updated_by = auth.uid(), updated_at = now();
  INSERT INTO cob_interacoes (party_id, tipo, observacao, autor_id)
  VALUES (_party, 'etapa', 'Processo judicial ' || CASE _tipo WHEN 'quitado' THEN 'quitado' ELSE 'encerrado' END || ' · ' || left(trim(_motivo), 500), auth.uid());
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'cob_judicial.encerrado', 'cob_judicial', _party::text,
          jsonb_build_object('tipo', _tipo, 'motivo', trim(_motivo), 'divida_judicial_cents', est->'divida_judicial_cents', 'processos', est->'processos'));
  RETURN public.cob_judicial_estado(_party);
END $function$;

CREATE OR REPLACE FUNCTION public.cob_judicial_reabrir(_party uuid, _motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ant record;
BEGIN
  IF NOT public.cob_pode(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão de cobrança' USING errcode = '42501'; END IF;
  IF length(trim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (pelo menos 5 letras).'; END IF;
  SELECT encerrado_em, encerrado_tipo, encerrado_motivo INTO ant FROM cob_judicial WHERE party_id = _party FOR UPDATE;
  IF ant.encerrado_em IS NULL THEN RAISE EXCEPTION 'O processo desta pessoa não está encerrado.'; END IF;
  UPDATE cob_judicial SET encerrado_em = NULL, encerrado_por = NULL, encerrado_tipo = NULL, encerrado_motivo = NULL,
    updated_by = auth.uid(), updated_at = now() WHERE party_id = _party;
  INSERT INTO cob_interacoes (party_id, tipo, observacao, autor_id)
  VALUES (_party, 'etapa', 'Processo judicial reaberto · ' || left(trim(_motivo), 500), auth.uid());
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'cob_judicial.reaberto', 'cob_judicial', _party::text,
          jsonb_build_object('motivo', trim(_motivo), 'encerrado_em', ant.encerrado_em, 'encerrado_tipo', ant.encerrado_tipo, 'encerrado_motivo', ant.encerrado_motivo));
  RETURN public.cob_judicial_estado(_party);
END $function$;

-- As rotinas abaixo são grandes: troca-se só o trecho da trava, partindo da definição em vigor (falha se o trecho não existir).
DO $patch$
DECLARE
  trocas jsonb := jsonb_build_array(
    jsonb_build_array('asaas_cobranca_titulo_criar',
      $a$  IF EXISTS (SELECT 1 FROM cob_judicial_processos jp WHERE jp.party_id = c.party_id) OR EXISTS (SELECT 1 FROM cob_judicial j WHERE j.party_id = c.party_id) THEN
    RAISE EXCEPTION 'Cliente com cobrança judicial: trate esta cobrança pelo Judicial.'; END IF;$a$,
      $b$  IF public.cob_judicial_trava(c.party_id) THEN
    RAISE EXCEPTION 'Cliente com acordo ou dívida judicial em aberto: trate esta cobrança pelo Judicial, ou encerre o processo na ficha de cobrança.'; END IF;$b$),
    jsonb_build_array('asaas_pago_outra_forma',
      $a$    IF EXISTS (SELECT 1 FROM cob_judicial_processos jp WHERE jp.party_id = c.party_id) OR EXISTS (SELECT 1 FROM cob_judicial j WHERE j.party_id = c.party_id) THEN
      RAISE EXCEPTION 'Cliente com cobrança judicial: registre o pagamento pelo Judicial.'; END IF;$a$,
      $b$    IF public.cob_judicial_trava(c.party_id) THEN
      RAISE EXCEPTION 'Cliente com acordo ou dívida judicial em aberto: registre o pagamento pelo Judicial, ou encerre o processo na ficha de cobrança.'; END IF;$b$),
    jsonb_build_array('asaas_saldo_plano',
      $a$  v_judicial := EXISTS (SELECT 1 FROM public.cob_judicial_processos jp WHERE jp.party_id = v_party)
             OR EXISTS (SELECT 1 FROM public.cob_judicial j WHERE j.party_id = v_party);$a$,
      $b$  v_judicial := public.cob_judicial_trava(v_party);$b$),
    jsonb_build_array('fin_mesa_dividas_pessoa',
      $a$'judicial', EXISTS (SELECT 1 FROM cob_judicial j WHERE j.party_id = ANY (ps)),$a$,
      $b$'judicial', public.cob_judicial_trava(_party),$b$),
    jsonb_build_array('fin_mesa_por_documento',
      $a$r record; v_aloc bigint; v_nomes jsonb; v_jud boolean;$a$,
      $b$r record; v_aloc bigint; v_nomes jsonb; v_jud boolean; v_sem jsonb;$b$),
    jsonb_build_array('fin_mesa_por_documento',
      $a$v_jud := EXISTS (SELECT 1 FROM cob_judicial j WHERE j.party_id = v_party);$a$,
      $b$v_jud := public.cob_judicial_trava(v_party);$b$),
    jsonb_build_array('fin_mesa_por_documento',
      $a$  RETURN jsonb_build_object(
    'situacao', CASE WHEN v_total = 0 THEN 'sem_aberto' ELSE 'ok' END,$a$,
      $b$  -- 0501: cobranças dela em aberto no Asaas que ainda não viraram dívida no Lardan
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'charge_id', c.id, 'external_id', c.external_id, 'valor_cents', c.value_cents, 'vencimento', c.due_date,
           'descricao', nullif(c.raw->>'description', ''),
           'acordo', EXISTS (SELECT 1 FROM asaas_charge_intents y WHERE y.acordo_simulacao_id IS NOT NULL
                              AND (y.charge_id = c.id OR (y.account_id = c.account_id AND y.external_id = c.external_id))))
           ORDER BY c.due_date, c.external_id), '[]'::jsonb)
    INTO v_sem
    FROM asaas_charges c
    JOIN asaas_accounts ac ON ac.id = c.account_id AND ac.environment <> 'sandbox'
    LEFT JOIN asaas_customers cu ON cu.account_id = c.account_id AND cu.external_id = c.customer_external_id
   WHERE (c.party_id = ANY (public.party_e_unificadas(v_party)) OR cu.party_id = ANY (public.party_e_unificadas(v_party)))
     AND c.external_status IN ('PENDING', 'OVERDUE') AND c.installment_id IS NULL AND c.title_id IS NULL;

  RETURN jsonb_build_object(
    'situacao', CASE WHEN v_total = 0 THEN 'sem_aberto' ELSE 'ok' END, 'sem_titulo', v_sem,$b$));
  t jsonb; def text; fn regprocedure;
BEGIN
  FOR t IN SELECT * FROM jsonb_array_elements(trocas) LOOP
    SELECT p.oid::regprocedure INTO STRICT fn FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = t->>0;
    def := replace(pg_get_functiondef(fn), E'\r', '');
    IF position((t->>1) IN def) = 0 THEN RAISE EXCEPTION '0501: trecho não encontrado em %', t->>0; END IF;
    EXECUTE replace(def, t->>1, t->>2);
  END LOOP;
END $patch$;

-- Lista do extrato: de quem é cada Pix/TED que traz CPF ou CNPJ no fim do histórico (só quando há um único cadastro).
CREATE OR REPLACE FUNCTION public.fin_extrato_pessoas(_lines uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'finance.statement.view') THEN RAISE EXCEPTION 'Sem permissão' USING errcode = '42501'; END IF;
  IF coalesce(array_length(_lines, 1), 0) > 300 THEN RAISE EXCEPTION 'Muitas linhas de uma vez.'; END IF;
  WITH l AS (
    SELECT fl.id, substring(coalesce(fl.historico, '') FROM '(?:^|\D)(\d{14}|\d{11})\s*$') AS doc
      FROM financial_statement_lines fl
     WHERE fl.id = ANY (_lines) AND fl.kind = 'entrada' AND coalesce(fl.raw->>'paymentId', '') !~ '^pay_'),
  p AS (
    SELECT l.id, l.doc, (SELECT array_agg(pa.id) FROM parties pa WHERE pa.doc_digits = l.doc
                          AND NOT EXISTS (SELECT 1 FROM party_unificacoes u WHERE u.duplicada_id = pa.id)) AS ids
      FROM l WHERE l.doc IS NOT NULL)
  SELECT coalesce(jsonb_object_agg(p.id::text, jsonb_build_object(
           'cadastros', coalesce(array_length(p.ids, 1), 0),
           'party_id', CASE WHEN array_length(p.ids, 1) = 1 THEN p.ids[1] END,
           'nome', CASE WHEN array_length(p.ids, 1) = 1 THEN (SELECT coalesce(display_name, legal_name) FROM parties WHERE id = p.ids[1]) END,
           'code', CASE WHEN array_length(p.ids, 1) = 1 THEN (SELECT code FROM parties WHERE id = p.ids[1]) END)), '{}'::jsonb)
    INTO v FROM p;
  RETURN v;
END $function$;

REVOKE ALL ON FUNCTION public.cob_judicial_estado(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cob_judicial_trava(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cob_judicial_estado(uuid), public.cob_judicial_trava(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.cob_judicial_situacao(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cob_judicial_encerrar(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cob_judicial_reabrir(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fin_extrato_pessoas(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cob_judicial_situacao(uuid), public.cob_judicial_encerrar(uuid, text, text),
  public.cob_judicial_reabrir(uuid, text), public.fin_extrato_pessoas(uuid[]) TO authenticated, service_role;
