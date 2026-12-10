CREATE OR REPLACE FUNCTION public.extra_correios_abrir(_movement uuid, _ambiente text, _servico text, _valor_cents bigint, _payload jsonb, _ator uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d jsonb; v_id uuid;
BEGIN
  -- Só o servidor chama; ele já leu extra_correios_dados com a sessão de quem pediu (permissão e carteira).
  IF NOT public.correios_eh_servidor() THEN RAISE EXCEPTION 'Só o servidor registra envio.' USING errcode = '42501'; END IF;
  IF _ator IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _ator AND p.is_active) THEN
    RAISE EXCEPTION 'Sem permissão.' USING errcode = '42501';
  END IF;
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
REVOKE ALL ON FUNCTION public.extra_correios_abrir(uuid,text,text,bigint,jsonb,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.extra_correios_abrir(uuid,text,text,bigint,jsonb,uuid) TO service_role;

DO $$ DECLARE src text; BEGIN
  SELECT pg_get_functiondef('public.kit_historico(uuid)'::regprocedure) INTO src;
  IF position($a$(SELECT pr.display_name FROM public.profiles pr WHERE pr.id = m.actor_user_id)$a$ IN src) = 0 THEN
    RAISE EXCEPTION '0496: kit_historico mudou; revisar.';
  END IF;
  EXECUTE replace(src, $a$(SELECT pr.display_name FROM public.profiles pr WHERE pr.id = m.actor_user_id)$a$,
    $a$(SELECT coalesce(nullif(btrim(pr.display_name),''), nullif(btrim(pr.full_name),'')) FROM public.profiles pr WHERE pr.id = m.actor_user_id)$a$);
END $$;