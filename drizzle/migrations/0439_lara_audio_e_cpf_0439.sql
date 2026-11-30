-- 0439 — Lara: áudio transcrito e reconfirmação de CPF pelo WhatsApp.

-- 1. Áudios -----------------------------------------------------------------
ALTER TABLE public.lara_mensagens
  ADD COLUMN IF NOT EXISTS midia_id text,
  ADD COLUMN IF NOT EXISTS audio_proxima_em timestamptz,
  ADD COLUMN IF NOT EXISTS audio_tentativas integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS audio_feito_em timestamptz,
  ADD COLUMN IF NOT EXISTS audio_erro text;

CREATE INDEX IF NOT EXISTS lara_mensagens_audio_pendente_idx
  ON public.lara_mensagens (audio_proxima_em)
  WHERE midia_id IS NOT NULL AND audio_feito_em IS NULL;

CREATE OR REPLACE FUNCTION public.lara_contexto(_lead uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('duplicada', false, 'lead_id', c.lead_id, 'estado', c.estado, 'humano', c.humano,
    'opt_out', c.opt_out, 'nome', public.lara_primeiro_nome(l),
    'teste_concluido', EXISTS (SELECT 1 FROM candidatura_testes t WHERE t.lead_id = c.lead_id AND t.concluido_em IS NOT NULL AND t.cancelado_em IS NULL))
    FROM lara_conversas c JOIN leads l ON l.id = c.lead_id
   WHERE c.lead_id = _lead
$function$;

CREATE OR REPLACE FUNCTION public.lara_audio_registrar(_mensagem uuid, _midia text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(_midia, '') !~ '^[0-9A-Za-z_.:-]{3,100}$' THEN RETURN false; END IF;
  UPDATE lara_mensagens SET midia_id = _midia, audio_proxima_em = now()
   WHERE id = _mensagem AND direcao = 'entrada' AND tipo = 'audio' AND midia_id IS NULL AND lead_id IS NOT NULL;
  RETURN FOUND;
END $function$;

CREATE OR REPLACE FUNCTION public.lara_audio_pegar(_n integer DEFAULT 3, _mensagem uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH alvo AS (
    SELECT id FROM lara_mensagens
     WHERE midia_id IS NOT NULL AND audio_feito_em IS NULL AND audio_proxima_em <= now()
       AND (_mensagem IS NULL OR id = _mensagem)
     ORDER BY audio_proxima_em
     LIMIT greatest(1, least(coalesce(_n, 3), 20))
     FOR UPDATE SKIP LOCKED
  ), u AS (
    UPDATE lara_mensagens m SET audio_tentativas = m.audio_tentativas + 1, audio_proxima_em = now() + interval '3 minutes'
      FROM alvo WHERE m.id = alvo.id
    RETURNING m.id, m.midia_id, m.lead_id, m.wa_id, m.audio_tentativas
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'midia_id', midia_id, 'lead_id', lead_id, 'wa_id', wa_id, 'tentativas', audio_tentativas)), '[]'::jsonb) FROM u
$function$;

CREATE OR REPLACE FUNCTION public.lara_audio_concluir(_mensagem uuid, _texto text, _erro text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE m lara_mensagens; v_txt text := nullif(btrim(coalesce(_texto, '')), ''); v_final boolean;
BEGIN
  SELECT * INTO m FROM lara_mensagens WHERE id = _mensagem FOR UPDATE;
  IF m.id IS NULL OR m.midia_id IS NULL OR m.audio_feito_em IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'final', false, 'contexto', NULL);
  END IF;
  IF v_txt IS NOT NULL THEN
    UPDATE lara_mensagens SET texto = left(v_txt, 4000), audio_feito_em = now(), audio_erro = NULL WHERE id = _mensagem;
    RETURN jsonb_build_object('ok', true, 'final', true, 'contexto', public.lara_contexto(m.lead_id));
  END IF;
  -- texto vazio (áudio sem fala) encerra na hora; falha de rede tenta até 3 vezes
  v_final := _texto IS NOT NULL OR m.audio_tentativas >= 3;
  UPDATE lara_mensagens SET audio_erro = left(coalesce(_erro, 'Áudio sem fala'), 300),
         audio_feito_em = CASE WHEN v_final THEN now() END
   WHERE id = _mensagem;
  RETURN jsonb_build_object('ok', false, 'final', v_final, 'contexto', public.lara_contexto(m.lead_id));
END $function$;

-- 2. Reconfirmação de CPF ----------------------------------------------------
ALTER TABLE public.lara_conversas DROP CONSTRAINT lara_conversas_estado_check;
ALTER TABLE public.lara_conversas ADD CONSTRAINT lara_conversas_estado_check
  CHECK (estado = ANY (ARRAY['nova'::text, 'msg1'::text, 'msg2'::text, 'teste'::text, 'lembrete'::text, 'teste_feito'::text, 'pensando'::text,
                             'desistiu'::text, 'expirada'::text, 'aprovada'::text, 'recusada'::text, 'revisao_pedida'::text, 'cpf'::text]));

CREATE TABLE public.lara_cpf_pedidos (
  lead_id uuid PRIMARY KEY REFERENCES public.leads(id) ON DELETE CASCADE,
  consulta_id uuid,
  pedido_em timestamptz NOT NULL DEFAULT now(),
  via text NOT NULL CHECK (via IN ('texto', 'template')),
  tentativas integer NOT NULL DEFAULT 0,
  resultado text NOT NULL DEFAULT 'aguardando'
    CHECK (resultado IN ('aguardando', 'corrigido', 'mesmo_cpf', 'invalido', 'duplicado', 'sem_resposta', 'pessoa')),
  respondido_em timestamptz,
  corrigido_em timestamptz,
  cpf_antes text,
  cpf_depois text
);
GRANT ALL ON public.lara_cpf_pedidos TO service_role;
ALTER TABLE public.lara_cpf_pedidos ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.lara_cpf_pedidos IS '0439: um pedido de CPF da Lara por candidata; só rotinas do servidor (sem políticas); CPF sempre mascarado.';

CREATE OR REPLACE FUNCTION public.lara_cpf_situacao(_lead uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; c lara_conversas; u candidatura_credito_consultas;
BEGIN
  IF NOT public.lara_ativa() THEN RETURN jsonb_build_object('pode', false, 'motivo', 'lara_desligada'); END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL OR l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN RETURN jsonb_build_object('pode', false, 'motivo', 'encerrada'); END IF;
  IF public.captacao_canal(l) <> 'site' THEN RETURN jsonb_build_object('pode', false, 'motivo', 'representante'); END IF;
  SELECT * INTO c FROM lara_conversas WHERE lead_id = _lead;
  IF c.lead_id IS NULL THEN RETURN jsonb_build_object('pode', false, 'motivo', 'sem_conversa'); END IF;
  IF c.opt_out THEN RETURN jsonb_build_object('pode', false, 'motivo', 'opt_out'); END IF;
  IF c.humano THEN RETURN jsonb_build_object('pode', false, 'motivo', 'pessoa'); END IF;
  IF EXISTS (SELECT 1 FROM lara_cpf_pedidos p WHERE p.lead_id = _lead) THEN RETURN jsonb_build_object('pode', false, 'motivo', 'ja_pedido'); END IF;
  SELECT * INTO u FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  IF u.id IS NULL OR u.situacao <> 'cpf_nao_encontrado' OR u.consultado_em < now() - interval '48 hours' THEN
    RETURN jsonb_build_object('pode', false, 'motivo', 'sem_motivo');
  END IF;
  RETURN jsonb_build_object('pode', true, 'nome', public.lara_primeiro_nome(l), 'wa', c.wa_id, 'consulta', u.id,
    'janela_aberta', coalesce(c.ultima_entrada_em > now() - interval '23 hours 30 minutes', false));
END $function$;

CREATE OR REPLACE FUNCTION public.lara_cpf_pendentes(_n integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object('lead', x.lead_id, 'nome', x.s->>'nome', 'wa', x.s->>'wa',
                                               'janela_aberta', (x.s->>'janela_aberta')::boolean)), '[]'::jsonb)
    FROM (
      SELECT y.lead_id, y.s FROM (
        SELECT c.lead_id, public.lara_cpf_situacao(c.lead_id) s
          FROM lara_conversas c
         WHERE NOT c.humano AND NOT c.opt_out
           AND NOT EXISTS (SELECT 1 FROM lara_cpf_pedidos p WHERE p.lead_id = c.lead_id)
           AND EXISTS (SELECT 1 FROM candidatura_credito_consultas q
                        WHERE q.lead_id = c.lead_id AND q.situacao = 'cpf_nao_encontrado' AND q.consultado_em >= now() - interval '48 hours')
         ORDER BY c.atualizado_em DESC
         LIMIT 50
      ) y WHERE (y.s->>'pode')::boolean
      LIMIT greatest(1, least(coalesce(_n, 10), 50))
    ) x
$function$;

CREATE OR REPLACE FUNCTION public.lara_cpf_pedir(_lead uuid, _via text, _conteudo jsonb, _registro text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s jsonb; l leads; v_ok integer;
BEGIN
  IF _via NOT IN ('texto', 'template') THEN RAISE EXCEPTION 'via_invalida'; END IF;
  PERFORM 1 FROM lara_conversas WHERE lead_id = _lead FOR UPDATE;
  s := public.lara_cpf_situacao(_lead);
  IF NOT coalesce((s->>'pode')::boolean, false) THEN RETURN false; END IF;
  -- texto livre só dentro da janela de 24 h; fora dela, só o modelo aprovado pela Meta
  IF _via = 'texto' AND NOT coalesce((s->>'janela_aberta')::boolean, false) THEN RETURN false; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  INSERT INTO lara_cpf_pedidos (lead_id, consulta_id, via, cpf_antes)
  VALUES (_lead, (s->>'consulta')::uuid, _via, public.cpf_mascarado(l.cpf_digits))
  ON CONFLICT (lead_id) DO NOTHING;
  GET DIAGNOSTICS v_ok = ROW_COUNT;
  IF v_ok = 0 THEN RETURN false; END IF;
  PERFORM public.lara_enfileirar(_lead, s->>'wa', _via, _conteudo, _registro, 'cpf:' || _lead::text);
  UPDATE lara_conversas SET estado = 'cpf', proxima_acao_em = now() + interval '24 hours', atualizado_em = now() WHERE lead_id = _lead;
  PERFORM public.crm_log(_lead, 'whatsapp', 'Lara pediu para a candidata confirmar o CPF',
    'A consulta não localizou o CPF do cadastro. A Lara pediu os 11 números no WhatsApp; sem resposta em 24 h, a conversa vai para uma pessoa.',
    '{}'::jsonb, NULL);
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.lara_cpf_resposta(_lead uuid, _cpf text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p lara_cpf_pedidos; l leads; d text := regexp_replace(coalesce(_cpf, ''), '\D', '', 'g'); v_res text; v_motivo text;
BEGIN
  SELECT * INTO p FROM lara_cpf_pedidos WHERE lead_id = _lead FOR UPDATE;
  IF p.lead_id IS NULL OR p.resultado <> 'aguardando' THEN RETURN jsonb_build_object('resultado', 'fora'); END IF;
  SELECT * INTO l FROM leads WHERE id = _lead FOR UPDATE;

  IF length(d) <> 11 OR NOT public.cpf_is_valid(d) THEN
    IF p.tentativas >= 1 THEN
      UPDATE lara_cpf_pedidos SET tentativas = tentativas + 1, resultado = 'invalido', respondido_em = now() WHERE lead_id = _lead;
      PERFORM public.lara_transicao(_lead, 'teste_feito', NULL, true, 'Mandou um CPF inválido duas vezes');
      RETURN jsonb_build_object('resultado', 'invalido_final');
    END IF;
    UPDATE lara_cpf_pedidos SET tentativas = tentativas + 1 WHERE lead_id = _lead;
    UPDATE lara_conversas SET proxima_acao_em = now() + interval '24 hours', atualizado_em = now() WHERE lead_id = _lead;
    RETURN jsonb_build_object('resultado', 'invalido');
  END IF;

  IF d = l.cpf_digits THEN
    v_res := 'mesmo_cpf'; v_motivo := 'Confirmou o mesmo CPF que a consulta não localizou';
  ELSIF EXISTS (SELECT 1 FROM leads x WHERE x.cpf_digits = d AND x.id <> _lead)
     OR EXISTS (SELECT 1 FROM parties y WHERE y.doc_digits = d) THEN
    v_res := 'duplicado'; v_motivo := 'O CPF informado no WhatsApp já está em outra candidatura ou cadastro';
  END IF;
  IF v_res IS NOT NULL THEN
    UPDATE lara_cpf_pedidos SET resultado = v_res, respondido_em = now() WHERE lead_id = _lead;
    PERFORM public.lara_transicao(_lead, 'teste_feito', NULL, true, v_motivo);
    RETURN jsonb_build_object('resultado', v_res);
  END IF;

  UPDATE leads SET cpf = d WHERE id = _lead;
  UPDATE lara_cpf_pedidos SET resultado = 'corrigido', respondido_em = now(), corrigido_em = now(), cpf_depois = public.cpf_mascarado(d)
   WHERE lead_id = _lead;
  UPDATE lara_conversas SET estado = 'teste_feito', proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = _lead;
  INSERT INTO captacao_fila (lead_id, proxima_em, tentativas) VALUES (_lead, now(), 0)
  ON CONFLICT (lead_id) DO UPDATE SET feito_em = NULL, tentativas = 0, proxima_em = now(), erro = NULL;
  PERFORM public.crm_log(_lead, 'whatsapp', 'Candidata corrigiu o CPF pelo WhatsApp',
    'De ' || coalesce(p.cpf_antes, 'sem CPF') || ' para ' || public.cpf_mascarado(d) || '. Nova consulta de crédito na fila.', '{}'::jsonb, NULL);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (NULL, 'candidatura.cpf_corrigido_lara', 'leads', _lead::text,
          jsonb_build_object('antes', p.cpf_antes, 'depois', public.cpf_mascarado(d), 'origem', 'whatsapp'));
  RETURN jsonb_build_object('resultado', 'corrigido');
END $function$;

CREATE OR REPLACE FUNCTION public.lara_cpf_prazos()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT c.lead_id, c.humano FROM lara_conversas c
            WHERE c.estado = 'cpf' AND c.proxima_acao_em <= now()
            ORDER BY c.proxima_acao_em LIMIT 100 FOR UPDATE SKIP LOCKED LOOP
    UPDATE lara_cpf_pedidos SET resultado = CASE WHEN r.humano THEN 'pessoa' ELSE 'sem_resposta' END, respondido_em = now()
     WHERE lead_id = r.lead_id AND resultado = 'aguardando';
    PERFORM public.lara_transicao(r.lead_id, 'teste_feito', NULL, true,
      CASE WHEN r.humano THEN NULL ELSE 'Não respondeu o pedido de CPF em 24 h' END);
    n := n + 1;
  END LOOP;
  RETURN n;
END $function$;

-- 3. Consulta de crédito: depois da correção do CPF, a consulta antiga não é reaproveitada
CREATE OR REPLACE FUNCTION public.candidatura_credito_preparar(_lead uuid, _forcar boolean, _usuario uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; u candidatura_credito_consultas;
BEGIN
  IF _usuario IS NOT NULL AND NOT public.has_capability(_usuario, 'candidaturas.edit') THEN
    RETURN jsonb_build_object('pode', false, 'motivo', 'Sem permissão para consultar crédito.');
  END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL THEN RETURN jsonb_build_object('pode', false, 'motivo', 'Candidatura não encontrada.'); END IF;
  IF coalesce(l.cpf_digits, '') !~ '^[0-9]{11}$' THEN RETURN jsonb_build_object('pode', false, 'motivo', 'Candidatura sem CPF válido.'); END IF;
  SELECT * INTO u FROM candidatura_credito_consultas
   WHERE lead_id = _lead AND situacao <> 'erro' AND consultado_em >= now() - interval '30 days'
     AND consultado_em > coalesce((SELECT p.corrigido_em FROM lara_cpf_pedidos p WHERE p.lead_id = _lead), '-infinity'::timestamptz)
   ORDER BY consultado_em DESC LIMIT 1;
  IF u.id IS NOT NULL AND NOT coalesce(_forcar, false) THEN
    RETURN jsonb_build_object('pode', false, 'reaproveitar', true, 'consulta', u.id,
      'motivo', 'Já existe consulta dos últimos 30 dias; para consultar de novo, peça uma nova consulta.');
  END IF;
  IF NOT public.seguranca_limite('credito:assertiva:dia', 400, 86400) THEN
    RETURN jsonb_build_object('pode', false, 'motivo', 'Limite de 400 consultas de crédito por dia atingido.');
  END IF;
  RETURN jsonb_build_object('pode', true, 'cpf', l.cpf_digits);
END $function$;

-- 4. Só o servidor executa
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.lara_contexto(uuid)', 'public.lara_audio_registrar(uuid, text)', 'public.lara_audio_pegar(integer, uuid)',
    'public.lara_audio_concluir(uuid, text, text)', 'public.lara_cpf_situacao(uuid)', 'public.lara_cpf_pendentes(integer)',
    'public.lara_cpf_pedir(uuid, text, jsonb, text)', 'public.lara_cpf_resposta(uuid, text)', 'public.lara_cpf_prazos()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;