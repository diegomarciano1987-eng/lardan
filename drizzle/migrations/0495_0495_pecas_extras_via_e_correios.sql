ALTER TABLE public.kit_movements ADD COLUMN IF NOT EXISTS entrega_via text
  CHECK (entrega_via IS NULL OR entrega_via IN ('representante','retirada','correios'));
COMMENT ON COLUMN public.kit_movements.entrega_via IS '0495: como a peça extra chegou à consultora (representante, retirada na Lardan, correios). NULL = lançamento antigo, não informado.';

-- kit_acrescimo guarda a forma de entrega (payload.via); o resto do motor fica igual
DO $$ DECLARE src text; novo text; BEGIN
  SELECT pg_get_functiondef('public.kit_acrescimo(uuid,jsonb)'::regprocedure) INTO src;
  IF position('idem, hash);' IN src) = 0 OR position($a$IF _cycle IS NULL THEN RAISE EXCEPTION 'Informe a maleta.'; END IF;$a$ IN src) = 0 THEN
    RAISE EXCEPTION '0495: kit_acrescimo mudou; revisar o encaixe da forma de entrega.';
  END IF;
  IF position('entrega_via' IN src) = 0 THEN
    novo := replace(src, $a$IF _cycle IS NULL THEN RAISE EXCEPTION 'Informe a maleta.'; END IF;$a$,
      $a$IF _cycle IS NULL THEN RAISE EXCEPTION 'Informe a maleta.'; END IF;
  IF nullif(_payload->>'via','') IS NOT NULL AND _payload->>'via' NOT IN ('representante','retirada','correios') THEN
    RAISE EXCEPTION 'Forma de entrega das peças extras inválida.';
  END IF;$a$);
    novo := replace(novo, 'idem, hash);', $a$idem, hash);
  UPDATE public.kit_movements SET entrega_via = nullif(_payload->>'via','') WHERE id = mov;$a$);
    EXECUTE novo;
  END IF;
END $$;

CREATE TABLE public.extras_correios_envios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_id uuid NOT NULL REFERENCES public.kit_movements(id),
  cycle_id uuid NOT NULL REFERENCES public.kit_cycles(id),
  ambiente text NOT NULL, servico text NOT NULL,
  status text NOT NULL DEFAULT 'criando' CHECK (status IN ('criando','pre_postada','postada','em_transito','entregue','erro','cancelada')),
  codigo_objeto text, prepostagem_id text,
  valor_declarado_cents bigint NOT NULL DEFAULT 0, frete_cents bigint, prazo_dias integer, previsto_entrega date,
  rotulo_path text, payload jsonb NOT NULL DEFAULT '{}'::jsonb, resposta jsonb, eventos jsonb NOT NULL DEFAULT '[]'::jsonb, erro text,
  rastreado_em timestamptz, postado_em timestamptz, entregue_em timestamptz,
  criado_por uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX extras_correios_um_vivo ON public.extras_correios_envios (movement_id) WHERE status NOT IN ('erro','cancelada');
CREATE INDEX extras_correios_ciclo ON public.extras_correios_envios (cycle_id);
ALTER TABLE public.extras_correios_envios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.extras_correios_envios FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.extras_correios_envios TO service_role;

CREATE FUNCTION public.extra_correios_resumo(_movement uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', e.id, 'status', e.status, 'codigo_objeto', e.codigo_objeto, 'frete_cents', e.frete_cents,
           'previsto_entrega', e.previsto_entrega, 'postado_em', e.postado_em, 'entregue_em', e.entregue_em, 'erro', e.erro,
           'tem_etiqueta', e.prepostagem_id IS NOT NULL, 'criado_em', e.created_at,
           'ultimo_evento', e.eventos->0->>'descricao')
    FROM public.extras_correios_envios e WHERE e.movement_id = _movement
   ORDER BY (e.status NOT IN ('erro','cancelada')) DESC, e.created_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.extra_correios_resumo(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.kit_historico(_cycle uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r jsonb;
BEGIN
  PERFORM public.kit_require_cycle(_cycle);
  SELECT coalesce(jsonb_agg(x ORDER BY x->>'seq'), '[]'::jsonb) INTO r
  FROM (
    SELECT jsonb_build_object(
      'id', m.id, 'seq', m.seq, 'tipo', m.kind, 'situacao', m.status,
      'quando', m.occurred_at, 'confirmado_em', m.confirmed_at,
      'confirmado_por', m.confirmed_as,
      'de_pessoa', m.from_party_id, 'para_pessoa', m.to_party_id,
      'de_local', m.from_location_id, 'para_local', m.to_location_id,
      'observacao', m.note,
      'entrega_via', m.entrega_via,
      'autor', (SELECT pr.display_name FROM public.profiles pr WHERE pr.id = m.actor_user_id),
      'correios', CASE WHEN m.kind = 'acrescimo' THEN public.extra_correios_resumo(m.id) END,
      'itens', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'id', i.id,
          'variant_id', i.variant_id, 'quantidade', i.quantity,
          'destino', i.destino, 'motivo', i.reason,
          'recebida', i.qty_received, 'aprovada', i.qty_approved,
          'divergente', i.qty_conf_divergent, 'motivo_conferencia', i.conference_reason))
        FROM public.kit_movement_items i WHERE i.movement_id = m.id), '[]'::jsonb)
    ) AS x
    FROM public.kit_movements m WHERE m.cycle_id = _cycle
  ) s;
  RETURN jsonb_build_object('movimentos', r);
END $function$;

-- dados do envio de um lote de peças extras
CREATE FUNCTION public.extra_correios_dados(_movement uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.kit_movements; kc public.kit_cycles; emitente uuid; dest jsonb; rem jsonb; pend text[] := '{}'; valor bigint; pecas integer; vivo record;
BEGIN
  SELECT * INTO m FROM public.kit_movements WHERE id = _movement;
  IF m.id IS NULL OR m.kind <> 'acrescimo' THEN RAISE EXCEPTION 'Lote de peças extras não encontrado.'; END IF;
  IF NOT (public.correios_eh_servidor() OR (public.can_manage_kits(auth.uid()) AND coalesce(public.kit_cycle_in_scope(m.cycle_id), false))) THEN
    RAISE EXCEPTION 'Sem permissão para enviar peças extras pelos Correios.' USING errcode = '42501';
  END IF;
  IF m.status = 'cancelado' THEN RAISE EXCEPTION 'Este lote de peças extras foi cancelado.'; END IF;
  IF m.entrega_via IS DISTINCT FROM 'correios' THEN RAISE EXCEPTION 'Este lote de peças extras não foi marcado para ir pelos Correios.'; END IF;
  SELECT * INTO kc FROM public.kit_cycles WHERE id = m.cycle_id;
  IF kc.consultora_party_id IS NULL THEN RAISE EXCEPTION 'Maleta sem consultora: vincule a consultora antes de enviar.'; END IF;
  IF kc.status::text NOT IN ('transito','recebida','operacao') THEN RAISE EXCEPTION 'A maleta não está mais com a consultora (situação: %).', kc.status; END IF;
  SELECT be.party_id INTO emitente FROM public.fiscal_settings fs JOIN public.business_entities be ON be.id = fs.emitter_entity_id LIMIT 1;
  IF emitente IS NULL THEN pend := array_append(pend, 'emissor sem cadastro (Integrações › Nota fiscal)'); END IF;
  SELECT * INTO vivo FROM public.extras_correios_envios WHERE movement_id = _movement AND status NOT IN ('erro','cancelada') ORDER BY created_at DESC LIMIT 1;
  SELECT coalesce(sum(i.quantity * coalesce(v.finished_piece_cost_cents, 0)), 0), coalesce(sum(i.quantity), 0) INTO valor, pecas
    FROM public.kit_movement_items i JOIN public.product_variants v ON v.id = i.variant_id WHERE i.movement_id = _movement;
  dest := public.correios_endereco(kc.consultora_party_id);
  rem := public.correios_endereco(emitente);
  IF coalesce(dest->>'cep', '') !~ '^[0-9]{8}$' THEN pend := array_append(pend, 'CEP da consultora inválido'); END IF;
  IF coalesce(btrim(dest->>'logradouro'), '') = '' OR coalesce(btrim(dest->>'bairro'), '') = '' OR coalesce(dest->>'cidade', '') = '' THEN
    pend := array_append(pend, 'endereço da consultora incompleto'); END IF;
  IF coalesce(rem->>'cep', '') !~ '^[0-9]{8}$' OR coalesce(btrim(rem->>'logradouro'), '') = '' THEN pend := array_append(pend, 'endereço do remetente incompleto'); END IF;
  IF length(coalesce(rem->>'doc', '')) NOT IN (11, 14) THEN pend := array_append(pend, 'remetente sem CPF/CNPJ'); END IF;
  RETURN jsonb_build_object('movement_id', _movement, 'cycle_id', m.cycle_id, 'consultora_party_id', kc.consultora_party_id,
    'destinatario', dest, 'remetente', rem, 'valor_declarado_cents', valor, 'pecas', pecas,
    'debito_vencido_cents', public.correios_debito_vencido(kc.consultora_party_id),
    'pendencias', to_jsonb(pend),
    'envio_vivo', CASE WHEN vivo.id IS NULL THEN NULL ELSE jsonb_build_object('id', vivo.id, 'status', vivo.status, 'codigo_objeto', vivo.codigo_objeto) END);
END $$;

CREATE FUNCTION public.extra_correios_abrir(_movement uuid, _ambiente text, _servico text, _valor_cents bigint, _payload jsonb, _ator uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d jsonb; v_id uuid;
BEGIN
  IF NOT public.correios_eh_servidor() THEN RAISE EXCEPTION 'Só o servidor registra envio.' USING errcode = '42501'; END IF;
  IF _ator IS NULL OR NOT public.can_manage_kits(_ator) THEN RAISE EXCEPTION 'Sem permissão.' USING errcode = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('extra-correios:' || _movement::text, 0));
  d := public.extra_correios_dados(_movement);
  IF jsonb_array_length(d->'pendencias') > 0 THEN
    RAISE EXCEPTION 'Cadastro incompleto: %.', (SELECT string_agg(x, '; ') FROM jsonb_array_elements_text(d->'pendencias') x);
  END IF;
  IF d->'envio_vivo' IS NOT NULL AND d->'envio_vivo' <> 'null'::jsonb THEN
    RAISE EXCEPTION 'Estas peças extras já têm envio pelos Correios (%).', d->'envio_vivo'->>'status';
  END IF;
  INSERT INTO public.extras_correios_envios (movement_id, cycle_id, ambiente, servico, valor_declarado_cents, payload, criado_por)
  VALUES (_movement, (d->>'cycle_id')::uuid, _ambiente, _servico, coalesce(_valor_cents, 0), coalesce(_payload, '{}'::jsonb), _ator) RETURNING id INTO v_id;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (_ator, 'extras.correios.abrir', 'extras_correios_envios', v_id::text,
    jsonb_build_object('movement_id', _movement, 'cycle_id', d->>'cycle_id', 'servico', _servico, 'valor_declarado_cents', _valor_cents, 'debito_vencido_cents', d->'debito_vencido_cents'));
  RETURN v_id;
END $$;

CREATE FUNCTION public.extra_correios_resultado(_id uuid, _ok boolean, _resposta jsonb, _codigo text, _prepostagem text, _frete_cents bigint, _prazo integer, _erro text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e public.extras_correios_envios;
BEGIN
  IF NOT public.correios_eh_servidor() THEN RAISE EXCEPTION 'Só o servidor.' USING errcode = '42501'; END IF;
  UPDATE public.extras_correios_envios SET status = CASE WHEN _ok THEN 'pre_postada' ELSE 'erro' END, resposta = _resposta,
    codigo_objeto = CASE WHEN _ok THEN upper(nullif(btrim(_codigo), '')) END, prepostagem_id = _prepostagem, frete_cents = _frete_cents, prazo_dias = _prazo,
    previsto_entrega = CASE WHEN _prazo IS NOT NULL THEN (now() AT TIME ZONE 'America/Sao_Paulo')::date + _prazo END,
    erro = CASE WHEN _ok THEN NULL ELSE left(_erro, 500) END, updated_at = now()
  WHERE id = _id AND status = 'criando' RETURNING * INTO e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Envio inexistente ou já finalizado.'; END IF;
  INSERT INTO public.kit_events (cycle_id, kind, actor_user_id, payload)
  VALUES (e.cycle_id, CASE WHEN _ok THEN 'maleta.extras.correios' ELSE 'maleta.extras.correios.erro' END, e.criado_por,
    jsonb_build_object('envio', e.id, 'movimento', e.movement_id, 'codigo_objeto', e.codigo_objeto, 'frete_cents', e.frete_cents, 'erro', e.erro));
  RETURN to_jsonb(e);
END $$;

CREATE FUNCTION public.extra_correios_rotulo(_id uuid, _path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.correios_eh_servidor() THEN RAISE EXCEPTION 'Só o servidor.' USING errcode = '42501'; END IF;
  UPDATE public.extras_correios_envios SET rotulo_path = _path, updated_at = now() WHERE id = _id;
END $$;

CREATE FUNCTION public.extra_correios_rastro(_id uuid, _eventos jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e public.extras_correios_envios; ult text; novo text;
BEGIN
  IF NOT public.correios_eh_servidor() THEN RAISE EXCEPTION 'Só o servidor.' USING errcode = '42501'; END IF;
  SELECT * INTO e FROM public.extras_correios_envios WHERE id = _id FOR UPDATE;
  IF e.id IS NULL THEN RAISE EXCEPTION 'Envio inexistente.'; END IF;
  ult := upper(coalesce(_eventos->0->>'codigo','') || ' ' || coalesce(_eventos->0->>'descricao',''));
  novo := CASE WHEN ult ~ 'ENTREGUE' THEN 'entregue' WHEN jsonb_array_length(coalesce(_eventos,'[]'::jsonb)) > 1 THEN 'em_transito'
               WHEN jsonb_array_length(coalesce(_eventos,'[]'::jsonb)) = 1 THEN 'postada' ELSE e.status END;
  IF e.status = 'entregue' THEN novo := 'entregue'; END IF;
  UPDATE public.extras_correios_envios SET eventos = coalesce(_eventos, '[]'::jsonb), rastreado_em = now(), status = novo,
    postado_em = CASE WHEN novo IN ('postada','em_transito','entregue') THEN coalesce(postado_em, now()) ELSE postado_em END,
    entregue_em = CASE WHEN novo = 'entregue' THEN coalesce(entregue_em, now()) ELSE entregue_em END, updated_at = now()
  WHERE id = _id RETURNING * INTO e;
  RETURN to_jsonb(e);
END $$;

CREATE FUNCTION public.extra_correios_cancelar(_id uuid, _motivo text, _ator uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e public.extras_correios_envios;
BEGIN
  IF NOT public.correios_eh_servidor() THEN RAISE EXCEPTION 'Só o servidor.' USING errcode = '42501'; END IF;
  UPDATE public.extras_correios_envios SET status = 'cancelada', erro = left(_motivo, 300), updated_at = now()
   WHERE id = _id AND status IN ('criando','pre_postada','erro') RETURNING * INTO e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Só dá para cancelar envio ainda não postado.'; END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (_ator, 'extras.correios.cancelar', 'extras_correios_envios', _id::text, jsonb_build_object('motivo', _motivo, 'movement_id', e.movement_id));
  INSERT INTO public.kit_events (cycle_id, kind, actor_user_id, payload)
  VALUES (e.cycle_id, 'maleta.extras.correios.cancelado', _ator, jsonb_build_object('envio', e.id, 'movimento', e.movement_id, 'motivo', _motivo));
END $$;

-- app da consultora: só as peças extras das maletas dela
CREATE FUNCTION public.consultora_pecas_extras() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'cycle_id', m.cycle_id, 'maleta', k.code, 'quando', m.occurred_at, 'via', m.entrega_via,
      'correios', (SELECT jsonb_build_object('status', e.status, 'codigo_objeto', e.codigo_objeto, 'previsto_entrega', e.previsto_entrega,
                     'postado_em', e.postado_em, 'entregue_em', e.entregue_em, 'ultimo_evento', e.eventos->0->>'descricao')
                     FROM public.extras_correios_envios e WHERE e.movement_id = m.id AND e.status NOT IN ('erro','cancelada','criando')
                    ORDER BY e.created_at DESC LIMIT 1),
      'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id', i.variant_id, 'quantidade', i.quantity,
                  'produto', pr.name, 'variante', v.label,
                  'referencia', public.peca_referencia_etiqueta(v.reference_code, pr.reference_code),
                  'preco_cents', public.kit_preco(m.cycle_id, i.variant_id)) ORDER BY pr.name), '[]'::jsonb)
                  FROM public.kit_movement_items i JOIN public.product_variants v ON v.id = i.variant_id JOIN public.products pr ON pr.id = v.product_id
                 WHERE i.movement_id = m.id)) ORDER BY m.occurred_at DESC), '[]'::jsonb)
    FROM public.kit_movements m JOIN public.kit_cycles c ON c.id = m.cycle_id JOIN public.kits k ON k.id = c.kit_id
   WHERE public.has_role(auth.uid(), 'consultora') AND c.consultora_party_id = public.my_party_id()
     AND m.kind = 'acrescimo' AND m.status <> 'cancelado'
     AND c.status IN ('transito','recebida','operacao','acerto')
$$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['extra_correios_abrir(uuid,text,text,bigint,jsonb,uuid)','extra_correios_resultado(uuid,boolean,jsonb,text,text,bigint,integer,text)',
    'extra_correios_rotulo(uuid,text)','extra_correios_rastro(uuid,jsonb)','extra_correios_cancelar(uuid,text,uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['extra_correios_dados(uuid)','consultora_pecas_extras()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END $$;