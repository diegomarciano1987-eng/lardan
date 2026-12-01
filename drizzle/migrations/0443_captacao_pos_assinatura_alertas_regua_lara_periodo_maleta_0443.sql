-- 0443 — Captação depois da assinatura (convite do portal + Comercial Interno sozinhos), alertas de parada,
--        régua de lembretes da Lara (24 h, 3 dias, 7 dias → Sem retorno) e período "Esta maleta" no app da consultora.
-- Tudo o que muda comportamento é chamado só pelo servidor novo: enquanto não publicar, a operação segue como está.

-- ================================================================ A. app da consultora: período da maleta atual
CREATE OR REPLACE FUNCTION public.consultora_maleta_periodo() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE eu uuid := public.my_party_id(); c public.kit_cycles; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
        v_de date; v_n int; v_acerto date;
BEGIN
  IF auth.uid() IS NULL OR eu IS NULL OR NOT public.has_role(auth.uid(), 'consultora') THEN
    RAISE EXCEPTION 'Acesso de consultora necessário.' USING errcode = '42501';
  END IF;
  -- mesma maleta que o topo do app usa (consultora_ganhos)
  SELECT * INTO c FROM public.kit_cycles WHERE consultora_party_id = eu AND status IN ('operacao', 'recebida', 'acerto')
   ORDER BY array_position(ARRAY['operacao', 'recebida', 'acerto']::text[], status::text), created_at DESC LIMIT 1;
  IF c.id IS NULL THEN RETURN jsonb_build_object('maleta', false); END IF;
  SELECT min((coalesce(k.received_at, k.shipped_at, k.created_at) AT TIME ZONE 'America/Sao_Paulo')::date), count(*)
    INTO v_de, v_n
    FROM public.kit_cycles k
   WHERE k.consultora_party_id = eu AND k.status IN ('operacao', 'recebida', 'acerto')
     AND (k.id = c.id OR (c.remessa_id IS NOT NULL AND k.remessa_id = c.remessa_id));
  SELECT coalesce(r.data_acerto, (c.due_at AT TIME ZONE 'America/Sao_Paulo')::date) INTO v_acerto
    FROM (SELECT 1) x LEFT JOIN public.remessas r ON r.id = c.remessa_id;
  RETURN jsonb_build_object('maleta', true, 'de', greatest(least(v_de, hoje), hoje - 400), 'ate', hoje, 'acerto', v_acerto, 'kits', v_n);
END $f$;
REVOKE ALL ON FUNCTION public.consultora_maleta_periodo() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultora_maleta_periodo() TO authenticated, service_role;

-- ================================================================ B. depois da assinatura
ALTER TABLE public.captacao_esteira
  ADD COLUMN pos_assinatura_em timestamptz,
  ADD COLUMN convite_em timestamptz,
  ADD COLUMN convite_erro text;
-- convite criado pelo sistema (contrato assinado) não tem uma pessoa como autora
ALTER TABLE public.access_invites ALTER COLUMN created_by DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.captacao_pos_assinatura_pegar(_n integer DEFAULT 3) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE r record; l leads; c lara_conversas; v_out jsonb := '[]'::jsonb; v_interno boolean; v_email text; v_motivo text;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  FOR r IN SELECT e.lead_id FROM captacao_esteira e
            WHERE e.etapa = 'assinado' AND e.pos_assinatura_em IS NULL AND e.contrato_assinado_em > now() - interval '7 days'
            ORDER BY e.contrato_assinado_em LIMIT greatest(1, least(coalesce(_n, 3), 10)) FOR UPDATE SKIP LOCKED LOOP
    SELECT * INTO l FROM leads WHERE id = r.lead_id FOR UPDATE;
    v_interno := false;
    -- destino: ninguém escolheu ainda → Comercial Interno; a equipe troca na tela se for representante ou Correios
    IF l.outcome = 'ganha' AND public.captacao_canal(l) = 'site' AND public.crm_lead_maleta(l) IS NULL
       AND NOT EXISTS (SELECT 1 FROM captacao_envios x WHERE x.lead_id = l.id) THEN
      INSERT INTO captacao_envios (lead_id, modo, nota, definido_por, definido_em)
      VALUES (l.id, 'interno', 'Automático: contrato assinado', NULL, now()) ON CONFLICT (lead_id) DO NOTHING;
      v_interno := true;
      PERFORM public.crm_log(l.id, 'envio', 'Maleta: Comercial Interno monta e entrega (automático, contrato assinado)',
        'A equipe pode trocar para representante ou Correios na lista de aprovadas.', jsonb_build_object('modo', 'interno', 'automatico', true), NULL);
      INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
      VALUES (NULL, 'captacao.envio_automatico', 'leads', l.id::text, jsonb_build_object('modo', 'interno', 'motivo', 'contrato_assinado'));
    END IF;
    IF l.party_id IS NOT NULL AND EXISTS (SELECT 1 FROM captacao_envios x WHERE x.lead_id = l.id) THEN
      UPDATE parties SET status = 'em_analise', updated_at = now() WHERE id = l.party_id AND status = 'rascunho';
    END IF;
    -- convite do portal: só agora, com o contrato assinado
    v_email := lower(btrim(coalesce(nullif(btrim(coalesce(l.email, '')), ''),
      (SELECT cp.value FROM contact_points cp WHERE cp.party_id = l.party_id AND cp.kind = 'email' ORDER BY cp.is_primary DESC NULLS LAST LIMIT 1), '')));
    v_motivo := CASE
      WHEN l.party_id IS NULL THEN 'sem_cadastro'
      WHEN EXISTS (SELECT 1 FROM profiles p WHERE p.party_id = l.party_id) THEN 'ja_tem_conta'
      WHEN EXISTS (SELECT 1 FROM access_invites i WHERE i.party_id = l.party_id AND i.status IN ('pendente', 'falha_envio') AND i.expires_at > now()) THEN 'convite_pendente'
      WHEN v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN 'sem_email' END;
    UPDATE captacao_esteira SET pos_assinatura_em = now(),
           convite_erro = CASE WHEN v_motivo = 'sem_email' THEN 'Sem e-mail no cadastro: envie o convite pela ficha.' END
     WHERE lead_id = l.id;
    IF v_motivo = 'sem_email' THEN
      PERFORM public.crm_log(l.id, 'convite', 'Convite do portal não saiu sozinho: candidata sem e-mail', 'Informe o e-mail na ficha e envie o convite.', '{}'::jsonb, NULL);
    END IF;
    SELECT * INTO c FROM lara_conversas WHERE lead_id = l.id;
    v_out := v_out || jsonb_build_object('lead', l.id, 'nome', public.lara_primeiro_nome(l), 'email', CASE WHEN v_motivo IS NULL THEN v_email END,
      'convidar', v_motivo IS NULL, 'motivo', v_motivo, 'interno', v_interno, 'wa', c.wa_id,
      'janela', coalesce(c.lead_id IS NOT NULL AND NOT c.opt_out AND public.lara_ativa() AND c.ultima_entrada_em > now() - interval '23 hours', false));
  END LOOP;
  RETURN v_out;
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_convite_criar(_lead uuid, _token_hash text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE l leads; v_id uuid; em text; v_nome text; conflito text;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  IF length(coalesce(_token_hash, '')) <> 64 THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL OR l.party_id IS NULL OR l.outcome <> 'ganha' THEN RETURN jsonb_build_object('ok', false, 'conflito', 'Candidata sem cadastro de consultora.'); END IF;
  IF NOT EXISTS (SELECT 1 FROM assinaturas_digitais a WHERE a.party_id = l.party_id AND a.tipo = 'contrato' AND a.status = 'assinado' AND a.invalidada_em IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'conflito', 'Contrato ainda não assinado.');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM party_roles WHERE party_id = l.party_id AND role = 'consultora') THEN
    RETURN jsonb_build_object('ok', false, 'conflito', 'Cadastro sem papel de consultora.');
  END IF;
  em := lower(btrim(coalesce(nullif(btrim(coalesce(l.email, '')), ''),
    (SELECT cp.value FROM contact_points cp WHERE cp.party_id = l.party_id AND cp.kind = 'email' ORDER BY cp.is_primary DESC NULLS LAST LIMIT 1), '')));
  IF em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN jsonb_build_object('ok', false, 'conflito', 'Sem e-mail no cadastro.'); END IF;
  PERFORM pg_advisory_xact_lock(hashtext('convite:' || l.party_id));
  SELECT 'Esta pessoa já tem conta de acesso.' INTO conflito FROM profiles p WHERE p.party_id = l.party_id;
  IF conflito IS NULL THEN
    SELECT 'Este e-mail já pertence à conta de outra pessoa.' INTO conflito
      FROM profiles p WHERE lower(p.email) = em AND p.party_id IS NOT NULL AND p.party_id <> l.party_id
       AND NOT EXISTS (SELECT 1 FROM parties x WHERE x.id = p.party_id AND x.created_by = p.id);
  END IF;
  IF conflito IS NULL AND EXISTS (SELECT 1 FROM access_invites WHERE party_id = l.party_id AND status IN ('pendente', 'falha_envio') AND expires_at > now()) THEN
    conflito := 'Já existe convite pendente.';
  END IF;
  IF conflito IS NOT NULL THEN
    UPDATE captacao_esteira SET convite_erro = left(conflito, 300) WHERE lead_id = _lead;
    RETURN jsonb_build_object('ok', false, 'conflito', conflito);
  END IF;
  -- convite antigo vencido deixa de valer antes do novo
  UPDATE access_invites SET status = 'revogado', revogado_at = now(), updated_at = now()
   WHERE party_id = l.party_id AND status IN ('pendente', 'falha_envio');
  INSERT INTO access_invites (party_id, email, roles, token_hash, created_by)
  VALUES (l.party_id, em, ARRAY['consultora']::app_role[], _token_hash, NULL) RETURNING id INTO v_id;
  INSERT INTO access_invite_events (invite_id, evento, actor_id, payload)
  VALUES (v_id, 'criado', NULL, jsonb_build_object('email', em, 'roles', ARRAY['consultora'], 'party_id', l.party_id, 'automatico', true));
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (NULL, 'access.invite.create', 'access_invites', v_id::text, jsonb_build_object('party_id', l.party_id, 'roles', ARRAY['consultora'], 'automatico', 'contrato_assinado', 'lead_id', _lead));
  SELECT display_name INTO v_nome FROM parties WHERE id = l.party_id;
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'email', em, 'nome', v_nome);
END $f$;

CREATE OR REPLACE FUNCTION public.captacao_convite_envio(_lead uuid, _id uuid, _ok boolean, _erro text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  UPDATE access_invites SET envios = envios + 1, ultimo_envio_at = now(),
         status = CASE WHEN status IN ('pendente', 'falha_envio') THEN CASE WHEN _ok THEN 'pendente' ELSE 'falha_envio' END ELSE status END,
         ultimo_erro = CASE WHEN _ok THEN NULL ELSE left(_erro, 300) END, updated_at = now()
   WHERE id = _id;
  INSERT INTO access_invite_events (invite_id, evento, actor_id, payload)
  VALUES (_id, CASE WHEN _ok THEN 'email_enviado' ELSE 'falha_envio' END, NULL, jsonb_build_object('erro', left(_erro, 300), 'automatico', true));
  UPDATE captacao_esteira SET convite_em = CASE WHEN _ok THEN now() ELSE convite_em END,
         convite_erro = CASE WHEN _ok THEN NULL ELSE left('O e-mail do convite não saiu: ' || coalesce(_erro, 'falha no envio') || ' Use o link pela ficha.', 300) END
   WHERE lead_id = _lead;
  PERFORM public.crm_log(_lead, 'convite',
    CASE WHEN _ok THEN 'Convite do Portal da Consultora enviado por e-mail (automático, contrato assinado)'
         ELSE 'Convite do portal criado, mas o e-mail não saiu' END,
    CASE WHEN _ok THEN NULL ELSE left(_erro, 300) END, jsonb_build_object('convite', _id, 'automatico', true), NULL);
END $f$;

-- ================================================================ C. alertas: precisa de pessoa e parada há mais de 48 h
CREATE TABLE public.captacao_alertas (
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  chave text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lead_id, chave)
);
GRANT ALL ON public.captacao_alertas TO service_role;
ALTER TABLE public.captacao_alertas ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.captacao_alertas IS 'Somente servidor: sem políticas de propósito. Guarda o que já foi avisado à equipe para não repetir.';

/** Em que ponto a aprovada está e desde quando (para o selo "parada há mais de 48 h"). */
CREATE OR REPLACE FUNCTION public.captacao_parada(_lead uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT jsonb_build_object('fase', f.fase, 'desde', f.desde,
           'horas', floor(extract(epoch FROM now() - f.desde) / 3600)::int,
           'alerta', f.desde < now() - interval '48 hours')
    FROM leads l
    LEFT JOIN captacao_esteira e ON e.lead_id = l.id
    LEFT JOIN captacao_envios en ON en.lead_id = l.id
    LEFT JOIN LATERAL (SELECT k.finalizado_em FROM candidatura_documentos_link k WHERE k.lead_id = l.id ORDER BY k.finalizado_em DESC NULLS LAST LIMIT 1) k ON true
    LEFT JOIN LATERAL (SELECT a.status, a.criado_em, a.assinado_em FROM assinaturas_digitais a
                        WHERE a.party_id = l.party_id AND a.tipo = 'contrato' AND a.status IN ('assinado', 'pendente') AND a.invalidada_em IS NULL
                        ORDER BY (a.status = 'assinado') DESC, a.criado_em DESC LIMIT 1) ca ON true
    CROSS JOIN LATERAL (SELECT
      CASE WHEN ca.status = 'assinado' THEN 'montagem'
           WHEN e.etapa IN ('revisao', 'parada') THEN 'pessoa'
           WHEN ca.status = 'pendente' OR e.etapa IN ('contrato', 'aguardando_assinatura') THEN 'contrato'
           WHEN k.finalizado_em IS NOT NULL THEN 'conferencia'
           ELSE 'documentos' END AS fase,
      CASE WHEN ca.status = 'assinado' THEN greatest(ca.assinado_em, en.definido_em)
           WHEN e.etapa IN ('revisao', 'parada') THEN e.atualizado_em
           WHEN ca.status = 'pendente' THEN ca.criado_em
           WHEN e.etapa IN ('contrato', 'aguardando_assinatura') THEN coalesce(e.contrato_enviado_em, e.atualizado_em)
           WHEN k.finalizado_em IS NOT NULL THEN k.finalizado_em
           ELSE coalesce(l.won_at, l.updated_at) END AS desde) f
   WHERE l.id = _lead
$f$;

CREATE OR REPLACE FUNCTION public.captacao_alertas_pegar() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v_pessoa jsonb; v_paradas jsonb;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  WITH novos AS (
    INSERT INTO captacao_alertas (lead_id, chave)
    SELECT e.lead_id, 'pessoa:' || to_char(e.atualizado_em, 'YYYYMMDDHH24MI')
      FROM captacao_esteira e JOIN leads l ON l.id = e.lead_id
     WHERE e.etapa IN ('revisao', 'parada') AND l.outcome = 'ganha' AND l.archived_at IS NULL
       AND public.crm_lead_maleta(l) IS NULL AND e.atualizado_em > now() - interval '3 days'
    ON CONFLICT DO NOTHING RETURNING lead_id)
  SELECT coalesce(jsonb_agg(jsonb_build_object('lead', l.id, 'nome', l.full_name,
           'motivo', left(coalesce(nullif((SELECT string_agg(m, ' ') FROM jsonb_array_elements_text(coalesce(e.ia->'motivos', '[]'::jsonb)) m), ''), e.erro, 'Abra a ficha para ver as fotos.'), 200))), '[]'::jsonb)
    INTO v_pessoa FROM novos n JOIN leads l ON l.id = n.lead_id JOIN captacao_esteira e ON e.lead_id = n.lead_id;

  WITH cand AS (
    SELECT l.id, l.full_name, public.captacao_parada(l.id) p FROM leads l
     WHERE l.outcome = 'ganha' AND l.archived_at IS NULL AND public.captacao_canal(l) = 'site' AND public.crm_lead_maleta(l) IS NULL
       AND coalesce(l.won_at, l.updated_at) > now() - interval '60 days'),
  novos AS (
    INSERT INTO captacao_alertas (lead_id, chave)
    SELECT c.id, '48h:' || (c.p->>'fase') || ':' || to_char((c.p->>'desde')::timestamptz, 'YYYYMMDD') FROM cand c
     WHERE (c.p->>'alerta')::boolean
    ON CONFLICT DO NOTHING RETURNING lead_id)
  SELECT coalesce(jsonb_agg(jsonb_build_object('lead', c.id, 'nome', c.full_name, 'fase', c.p->>'fase', 'horas', (c.p->>'horas')::int)), '[]'::jsonb)
    INTO v_paradas FROM novos n JOIN cand c ON c.id = n.lead_id;
  RETURN jsonb_build_object('pessoa', v_pessoa, 'paradas', v_paradas);
END $f$;

REVOKE ALL ON FUNCTION public.captacao_pos_assinatura_pegar(integer), public.captacao_convite_criar(uuid, text),
  public.captacao_convite_envio(uuid, uuid, boolean, text), public.captacao_parada(uuid), public.captacao_alertas_pegar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captacao_pos_assinatura_pegar(integer), public.captacao_convite_criar(uuid, text),
  public.captacao_convite_envio(uuid, uuid, boolean, text), public.captacao_parada(uuid), public.captacao_alertas_pegar() TO service_role;

-- lista de aprovadas: desde quando está parada, convite automático e destino automático
CREATE OR REPLACE FUNCTION public.captacao_aprovadas(_canal text DEFAULT 'site'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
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
      'envio', (SELECT jsonb_build_object('modo', en.modo, 'nota', en.nota, 'em', en.definido_em, 'automatico', en.definido_por IS NULL,
                                          'representante', (SELECT display_name FROM parties WHERE id = en.representante_party_id))
                  FROM captacao_envios en WHERE en.lead_id = l.id),
      'parada', public.captacao_parada(l.id),
      'convite', CASE WHEN e.pos_assinatura_em IS NULL THEN NULL ELSE jsonb_build_object('em', e.convite_em, 'erro', e.convite_erro) END) x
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

-- ================================================================ D. régua da Lara: 24 h, 3 dias, 7 dias → Sem retorno
ALTER TABLE public.lara_conversas
  ADD COLUMN followup_n integer NOT NULL DEFAULT 0,
  ADD COLUMN followup_desde timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN followup_em timestamptz;
CREATE INDEX lara_conversas_regua_idx ON public.lara_conversas (followup_desde) WHERE estado IN ('msg1', 'msg2', 'teste', 'lembrete');

-- a candidata respondeu, a conversa mudou de passo ou a pessoa devolveu para a Lara: a contagem recomeça
CREATE OR REPLACE FUNCTION public.lara_followup_zera() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $f$
BEGIN
  IF NEW.followup_n IS NOT DISTINCT FROM OLD.followup_n
     AND (NEW.ultima_entrada_em IS DISTINCT FROM OLD.ultima_entrada_em OR NEW.estado IS DISTINCT FROM OLD.estado OR NEW.humano IS DISTINCT FROM OLD.humano) THEN
    NEW.followup_n := 0; NEW.followup_desde := now(); NEW.followup_em := NULL;
  END IF;
  RETURN NEW;
END $f$;
CREATE TRIGGER a_lara_followup_zera BEFORE UPDATE ON public.lara_conversas
  FOR EACH ROW EXECUTE FUNCTION public.lara_followup_zera();
REVOKE ALL ON FUNCTION public.lara_followup_zera() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lara_regua(_retomar_ok boolean DEFAULT false, _qualquer_hora boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE r record; n_lembrete int := 0; n_sem int := 0; n_aguarda int := 0; v_token text; v_motivo uuid;
        v_hora int := extract(hour FROM now() AT TIME ZONE 'America/Sao_Paulo')::int; v_chave text;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  -- só em horário comercial: ninguém recebe lembrete de madrugada
  IF NOT public.lara_ativa() OR (NOT coalesce(_qualquer_hora, false) AND (v_hora < 8 OR v_hora >= 20)) THEN
    RETURN jsonb_build_object('lembretes', 0, 'sem_retorno', 0, 'aguardando_modelo', 0);
  END IF;
  SELECT id INTO v_motivo FROM candidatura_lost_reasons WHERE key = 'sem_retorno';
  FOR r IN SELECT c.lead_id, c.wa_id, c.estado, c.followup_n, c.followup_desde, public.lara_primeiro_nome(l) nome
             FROM lara_conversas c JOIN leads l ON l.id = c.lead_id
            WHERE c.estado IN ('msg1', 'msg2', 'teste', 'lembrete') AND NOT c.humano AND NOT c.opt_out
              AND l.outcome = 'aberta' AND l.archived_at IS NULL
              AND c.followup_desde + (CASE c.followup_n WHEN 0 THEN interval '24 hours' WHEN 1 THEN interval '3 days'
                                                         WHEN 2 THEN interval '7 days' ELSE interval '10 days' END) <= now()
              AND (c.followup_em IS NULL OR c.followup_em <= now() - (CASE WHEN c.followup_n >= 3 THEN interval '3 days' ELSE interval '23 hours' END))
            ORDER BY c.followup_desde LIMIT 40 FOR UPDATE OF c SKIP LOCKED LOOP
    IF r.estado IN ('teste', 'lembrete')
       AND EXISTS (SELECT 1 FROM candidatura_testes t WHERE t.lead_id = r.lead_id AND t.concluido_em IS NOT NULL AND t.cancelado_em IS NULL) THEN
      UPDATE lara_conversas SET estado = 'teste_feito', proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = r.lead_id;
      CONTINUE;
    END IF;
    IF r.followup_n >= 3 THEN
      IF v_motivo IS NULL THEN CONTINUE; END IF;
      UPDATE leads SET outcome = 'perdida', lost_reason_id = v_motivo, lost_at = now(), lost_by = NULL, status = 'recusado', updated_at = now(),
             lost_notes = 'Automático: 3 lembretes da Lara (24 h, 3 dias e 7 dias) sem resposta.'
       WHERE id = r.lead_id;
      PERFORM public.crm_log(r.lead_id, 'perda', 'Candidatura marcada como Sem retorno (automático)',
        '3 lembretes da Lara (24 h, 3 dias e 7 dias) sem resposta. Se ela voltar a falar, a conversa aparece para a equipe.',
        jsonb_build_object('motivo', 'Sem retorno', 'automatico', true), NULL);
      INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
      VALUES (NULL, 'candidatura.perda', 'leads', r.lead_id::text, jsonb_build_object('motivo', 'Sem retorno', 'automatico', 'regua_lara'));
      n_sem := n_sem + 1;
      CONTINUE;
    END IF;
    v_chave := 'regua:' || r.lead_id::text || ':' || (r.followup_n + 1)::text || ':' || to_char(r.followup_desde, 'YYYYMMDDHH24MI');
    IF r.estado IN ('teste', 'lembrete') THEN
      v_token := public.lara_teste_token(r.lead_id);
      PERFORM public.lara_enfileirar(r.lead_id, r.wa_id, 'template',
        jsonb_build_object('template', 'lara_lembrete_teste', 'params', jsonb_build_array(r.nome), 'url', v_token),
        'Lembrete ' || (r.followup_n + 1)::text || ' de 3 (modelo): o teste ainda não ficou pronto', v_chave);
    ELSE
      -- quem não respondeu à primeira conversa: só com o modelo aprovado pela Meta (fora da janela de 24 h)
      IF NOT coalesce(_retomar_ok, false) THEN n_aguarda := n_aguarda + 1; CONTINUE; END IF;
      PERFORM public.lara_enfileirar(r.lead_id, r.wa_id, 'template',
        jsonb_build_object('template', 'lara_retomar_conversa', 'params', jsonb_build_array(r.nome)),
        'Lembrete ' || (r.followup_n + 1)::text || ' de 3 (modelo): ainda tem interesse?' || E'\n[Sim, tenho interesse | Preciso pensar | Não tenho interesse]', v_chave);
    END IF;
    UPDATE lara_conversas SET followup_n = r.followup_n + 1, followup_em = now(), proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = r.lead_id;
    PERFORM public.crm_log(r.lead_id, 'whatsapp', 'Lara mandou o lembrete ' || (r.followup_n + 1)::text || ' de 3',
      CASE r.followup_n WHEN 0 THEN '24 horas sem resposta' WHEN 1 THEN '3 dias sem resposta' ELSE '7 dias sem resposta' END, jsonb_build_object('regua', r.followup_n + 1), NULL);
    n_lembrete := n_lembrete + 1;
  END LOOP;
  RETURN jsonb_build_object('lembretes', n_lembrete, 'sem_retorno', n_sem, 'aguardando_modelo', n_aguarda);
END $f$;
REVOKE ALL ON FUNCTION public.lara_regua(boolean, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lara_regua(boolean, boolean) TO service_role;

-- "Sem retorno" automático não manda a mensagem de recusa: a candidata só não respondeu
CREATE OR REPLACE FUNCTION public.lara_resultado_gatilho()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c lara_conversas; v_token text; v_nome text := public.lara_primeiro_nome(NEW);
BEGIN
  SELECT * INTO c FROM lara_conversas WHERE lead_id = NEW.id;
  IF c.lead_id IS NULL OR c.opt_out OR NOT public.lara_ativa() THEN RETURN NULL; END IF;
  IF NEW.outcome = 'ganha' THEN
    SELECT token INTO v_token FROM candidatura_documentos_link WHERE lead_id = NEW.id AND expira_em > now() AND finalizado_em IS NULL;
    IF v_token IS NOT NULL THEN
      PERFORM public.lara_enfileirar(NEW.id, c.wa_id, 'template',
        jsonb_build_object('template', 'lara_aprovada_documentos', 'params', jsonb_build_array(v_nome), 'url', v_token),
        'Aprovação (modelo): parabéns e link dos 4 documentos', 'aprovada:' || NEW.id::text);
    END IF;
    UPDATE lara_conversas SET estado = 'aprovada', proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = NEW.id;
  ELSIF NEW.outcome = 'perdida' THEN
    IF NEW.lost_by IS NULL AND NEW.lost_reason_id = (SELECT id FROM candidatura_lost_reasons WHERE key = 'sem_retorno') THEN
      UPDATE lara_conversas SET estado = 'expirada', proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = NEW.id;
      RETURN NULL;
    END IF;
    PERFORM public.lara_enfileirar(NEW.id, c.wa_id, 'template',
      jsonb_build_object('template', 'lara_resultado_candidatura', 'params', jsonb_build_array(v_nome)),
      'Resultado (modelo): não seguimos agora; pode pedir revisão', 'recusa:' || NEW.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
    UPDATE lara_conversas SET estado = 'recusada', proxima_acao_em = NULL, atualizado_em = now() WHERE lead_id = NEW.id;
  END IF;
  RETURN NULL;
END $function$;