-- 0437 (Diego, 30/11): (1) na rua quem decide é o representante, mesmo com o crédito fora da regra;
-- (2) entrega dos Correios confirmada pela equipe começa os 30 dias na hora.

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
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Os documentos só são pedidos depois da consulta na Assertiva.'; END IF;
  v_tok := public.candidatura_documentos_link_garantir(_lead);
  PERFORM public.crm_log(_lead, 'documentos', 'Documentos pedidos pelo representante', NULL, jsonb_build_object('representante', _rep), NULL);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'captacao.documentos_pedidos_representante', 'leads', _lead::text,
          jsonb_build_object('representante', _rep,
                             'credito_fora_da_regra', NOT (c.situacao = 'ok' AND c.resultado = 'aprovada_regra')));
  RETURN v_tok;
END $function$;

CREATE OR REPLACE FUNCTION public.rep_candidata_aprovar(_rep uuid, _lead uuid, _nota text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; c candidatura_credito_consultas; falta text[]; v_fora boolean; v_nota text;
BEGIN
  IF NOT public.rep_portal_pode(_rep) THEN RAISE EXCEPTION 'Sem acesso a esta carteira.' USING errcode = '42501'; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead FOR UPDATE;
  IF l.id IS NULL OR l.representante_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta candidata não é sua.'; END IF;
  IF l.outcome <> 'aberta' OR l.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Esta candidatura não está mais aberta.'; END IF;
  falta := public.captacao_requisitos_falta(public.captacao_requisitos(_lead));
  IF cardinality(falta) > 0 THEN RAISE EXCEPTION 'Ainda não dá para aprovar: falta %.', array_to_string(falta, ', '); END IF;
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  -- 0437: o crédito fora da regra não trava mais; a decisão é do representante e fica registrada
  v_fora := c.id IS NOT NULL AND NOT (c.situacao = 'ok' AND c.resultado = 'aprovada_regra');
  v_nota := 'Aprovada pelo representante'
    || CASE WHEN v_fora THEN ' com o crédito fora da regra'
              || CASE WHEN c.score IS NOT NULL THEN ' (score ' || c.score || coalesce(', mínimo ' || c.score_minimo, '') || ')' ELSE '' END
            ELSE '' END
    || CASE WHEN nullif(btrim(coalesce(_nota, '')), '') IS NOT NULL THEN ': ' || btrim(_nota) ELSE '' END;
  PERFORM public.captacao_aprovar_interno(_lead, auth.uid(), v_nota, false);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'captacao.aprovada_representante', 'leads', _lead::text,
          jsonb_build_object('representante', _rep, 'nota', left(_nota, 300), 'credito_fora_da_regra', v_fora,
                             'score', c.score, 'score_minimo', c.score_minimo));
  RETURN jsonb_build_object('ok', true, 'credito_fora_da_regra', v_fora);
END $function$;

CREATE OR REPLACE FUNCTION public.rep_candidata_situacao(_rep uuid, _lead uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l leads; t candidatura_testes; tc candidatura_testes; d captacao_decisoes; c candidatura_credito_consultas;
        v_sit text; v_lib boolean; dl record; req jsonb; falta text[]; v_credito text;
BEGIN
  IF NOT public.rep_portal_pode(_rep) THEN RAISE EXCEPTION 'Sem acesso a esta carteira.' USING errcode = '42501'; END IF;
  SELECT * INTO l FROM leads WHERE id = _lead;
  IF l.id IS NULL OR l.representante_party_id IS DISTINCT FROM _rep THEN RAISE EXCEPTION 'Esta candidata não é sua.'; END IF;
  v_lib := coalesce(public.captacao_lead_liberado(_lead), false);
  SELECT * INTO t FROM candidatura_testes WHERE lead_id = _lead AND cancelado_em IS NULL AND concluido_em IS NULL AND expira_em > now()
   ORDER BY criado_em DESC LIMIT 1;
  SELECT * INTO tc FROM candidatura_testes WHERE lead_id = _lead AND cancelado_em IS NULL AND concluido_em IS NOT NULL
   ORDER BY concluido_em DESC LIMIT 1;
  SELECT * INTO d FROM captacao_decisoes WHERE lead_id = _lead ORDER BY decidido_em DESC LIMIT 1;
  SELECT * INTO c FROM candidatura_credito_consultas WHERE lead_id = _lead AND situacao <> 'erro' ORDER BY consultado_em DESC LIMIT 1;
  SELECT token, finalizado_em, expira_em INTO dl FROM candidatura_documentos_link WHERE lead_id = _lead;
  req := public.captacao_requisitos(_lead);
  falta := public.captacao_requisitos_falta(req);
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
    'documentos_token', CASE WHEN l.outcome IN ('aberta', 'ganha') AND tc.id IS NOT NULL AND dl.token IS NOT NULL AND dl.expira_em > now() AND dl.finalizado_em IS NULL THEN dl.token END,
    'documentos_enviados', dl.finalizado_em IS NOT NULL,
    'requisitos', req, 'falta', to_jsonb(falta),
    -- o que o representante precisa para decidir (sem o relatório completo do bureau)
    'resumo', CASE WHEN tc.id IS NULL THEN NULL ELSE jsonb_build_object(
        'semaforo', coalesce(tc.resultado->>'semaforo_final', tc.resultado->>'semaforo_base'),
        'perfil_disc', tc.resultado->>'disc_principal',
        'ipl', tc.resultado->'ipl',
        'credito', v_credito, 'score', c.score, 'score_minimo', c.score_minimo,
        'motivos', CASE WHEN d.decisao = 'revisao' THEN to_jsonb(d.motivos) ELSE '[]'::jsonb END) END,
    -- 0437: crédito fora da regra não tira a decisão do representante
    'representante_decide', true,
    'pode_aprovar', v_sit IN ('analise', 'documentos') AND cardinality(falta) = 0 AND l.outcome = 'aberta',
    'pode_pedir_documentos', v_sit = 'analise' AND c.id IS NOT NULL AND l.outcome = 'aberta' AND dl.finalizado_em IS NULL
                              AND (dl.token IS NULL OR dl.expira_em <= now()));
END $function$;

-- ---------- Correios: entrega confirmada pela equipe ----------
ALTER TABLE public.correios_envios
  ADD COLUMN IF NOT EXISTS entrega_manual_em timestamptz,
  ADD COLUMN IF NOT EXISTS entrega_manual_por uuid,
  ADD COLUMN IF NOT EXISTS entrega_manual_motivo text;

CREATE OR REPLACE FUNCTION public.correios_entrega_confirmar(_envio uuid, _data date, _motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e correios_envios; kc kit_cycles; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
        quando timestamptz; com_rep boolean; v_motivo text := btrim(coalesce(_motivo, ''));
begin
  if not public.can_manage_kits(auth.uid()) then
    raise exception 'Sem permissão para confirmar a entrega.' using errcode = '42501';
  end if;
  if length(v_motivo) < 5 then raise exception 'Diga como soube da entrega (ex.: a consultora confirmou no WhatsApp).'; end if;
  select * into e from correios_envios where id = _envio for update;
  if not found then raise exception 'Envio inexistente.'; end if;
  if e.direcao <> 'ida' then raise exception 'Só a ida da maleta tem entrega para confirmar.'; end if;
  if e.codigo_objeto is null or e.status not in ('pre_postada','postada','em_transito') then
    raise exception 'Este envio não está a caminho (situação: %).', e.status;
  end if;
  if _data is null then raise exception 'Informe a data da entrega.'; end if;
  if _data > hoje then raise exception 'A data da entrega não pode ser no futuro.'; end if;
  if _data < (e.created_at at time zone 'America/Sao_Paulo')::date then
    raise exception 'A data da entrega não pode ser antes de a etiqueta ser gerada.';
  end if;
  quando := case when _data = hoje then now() else (_data + time '12:00') at time zone 'America/Sao_Paulo' end;

  update correios_envios set status = 'entregue', entregue_em = quando, entrega_manual_em = now(), entrega_manual_por = auth.uid(),
         entrega_manual_motivo = left(v_motivo, 300), auto_erro = null, updated_at = now()
   where id = _envio;

  select * into kc from kit_cycles where id = e.cycle_id;
  if kc.status::text = 'conferida' and e.auto_expedida_em is null then
    perform public.kit_expedir(e.cycle_id, jsonb_build_object('rota', 'direta', 'note', 'Postada nos Correios ' || e.codigo_objeto));
    update correios_envios set auto_expedida_em = now() where id = _envio;
    select * into kc from kit_cycles where id = e.cycle_id;
  end if;
  if kc.status::text in ('conferida','expedida','transito') then
    perform public.kit_liberar_consultora(e.cycle_id);
  end if;
  update correios_envios set auto_entregue_em = coalesce(auto_entregue_em, now()) where id = _envio;

  com_rep := exists (select 1 from kit_cycles k left join remessas r on r.id = k.remessa_id
                      where k.id = e.cycle_id and coalesce(k.representante_party_id, r.representante_party_id) is not null);
  if not com_rep then
    update kit_cycles set due_at = quando + interval '30 days', updated_at = now()
     where id = e.cycle_id and status::text not in ('encerrada','cancelada','acerto')
       and due_at is distinct from quando + interval '30 days';
  end if;

  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'correios.entrega_confirmada_equipe', 'correios_envios', _envio::text,
          jsonb_build_object('cycle_id', e.cycle_id, 'codigo_objeto', e.codigo_objeto, 'data', _data, 'motivo', left(v_motivo, 300),
                             'situacao_anterior', e.status));
  select * into kc from kit_cycles where id = e.cycle_id;
  return jsonb_build_object('ok', true, 'entregue_em', quando, 'acerto_em', kc.due_at, 'com_representante', com_rep);
end $function$;
REVOKE ALL ON FUNCTION public.correios_entrega_confirmar(uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correios_entrega_confirmar(uuid, date, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.correios_painel(_cycle uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not (public.can_manage_kits(auth.uid()) or public.has_capability(auth.uid(),'finance.receivable.view')) then
    raise exception 'Sem permissão.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'envios', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'cycle_id', e.cycle_id, 'kit', k.label, 'consultora', p.display_name,
        'direcao', e.direcao, 'status', e.status, 'codigo_objeto', e.codigo_objeto, 'frete_cents', e.frete_cents,
        'valor_declarado_cents', e.valor_declarado_cents, 'previsto_entrega', e.previsto_entrega, 'postado_em', e.postado_em,
        'entregue_em', e.entregue_em, 'codigo_enviado_em', e.codigo_enviado_em, 'limite_postagem', e.limite_postagem,
        'tem_rotulo', e.rotulo_path is not null, 'erro', coalesce(e.erro, case when e.auto_erro is not null then 'Não deu para confirmar sozinho (confirme à mão): ' || e.auto_erro end), 'ambiente', e.ambiente, 'debito_liberado_motivo', e.debito_liberado_motivo,
        'ultimo_evento', e.eventos->0->>'descricao', 'created_at', e.created_at,
        'entrega_manual', e.entrega_manual_em is not null, 'entrega_manual_motivo', e.entrega_manual_motivo,
        'acerto_em', kc.due_at, 'pode_confirmar', public.can_manage_kits(auth.uid()),
        'whatsapp', (select regexp_replace(cp.value, '[^0-9]', '', 'g') from contact_points cp
                      where cp.party_id = kc.consultora_party_id and cp.kind in ('whatsapp','telefone')
                      order by (cp.kind = 'whatsapp') desc, cp.is_primary desc, cp.created_at limit 1)) order by e.created_at desc)
      from correios_envios e join kit_cycles kc on kc.id = e.cycle_id join kits k on k.id = kc.kit_id
      left join parties p on p.id = kc.consultora_party_id
     where (_cycle is null and e.created_at > now() - interval '120 days') or e.cycle_id = _cycle), '[]'::jsonb),
    'alertas_volta', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'cycle_id', e.cycle_id, 'kit', k.label, 'consultora', p.display_name,
        'codigo_objeto', e.codigo_objeto, 'limite_postagem', e.limite_postagem, 'dias_atraso', hoje - e.limite_postagem) order by e.limite_postagem)
      from correios_envios e join kit_cycles kc on kc.id = e.cycle_id join kits k on k.id = kc.kit_id
      left join parties p on p.id = kc.consultora_party_id
     where e.direcao = 'volta' and e.postado_em is null and e.limite_postagem is not null and e.limite_postagem < hoje
       and e.status in ('pre_postada') and (_cycle is null or e.cycle_id = _cycle)), '[]'::jsonb),
    'indicadores', (select jsonb_build_object(
        'em_transito', count(*) filter (where status in ('postada','em_transito')),
        'aguardando_postagem', count(*) filter (where status = 'pre_postada'),
        'entregues_90d', count(*) filter (where status = 'entregue' and entregue_em > now() - interval '90 days'),
        'frete_90d_cents', coalesce(sum(frete_cents) filter (where created_at > now() - interval '90 days' and status not in ('erro','cancelada')), 0),
        'prazo_medio_dias', round(avg(extract(epoch from entregue_em - postado_em) / 86400.0) filter (where entregue_em is not null and postado_em is not null), 1),
        'volta_no_prazo_pct', round(100.0 * count(*) filter (where direcao = 'volta' and postado_em is not null and postado_em::date <= limite_postagem)
                                   / nullif(count(*) filter (where direcao = 'volta' and codigo_enviado_em is not null and (postado_em is not null or limite_postagem < hoje)), 0), 0))
      from correios_envios where _cycle is null or cycle_id = _cycle)
  );
end $function$;