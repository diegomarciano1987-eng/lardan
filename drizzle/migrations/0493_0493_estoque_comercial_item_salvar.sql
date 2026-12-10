CREATE OR REPLACE FUNCTION public.comercial_item_salvar(_id uuid, _dados jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i public.comercial_itens; antes jsonb; v_nome text := btrim(coalesce(_dados->>'nome',''));
  v_ativo boolean := coalesce((_dados->>'ativo')::boolean, true);
BEGIN
  IF NOT public.comercial_pode('gerir') THEN RAISE EXCEPTION 'Sem permissão para cadastrar itens do estoque comercial.' USING errcode='42501'; END IF;
  IF length(v_nome) < 2 THEN RAISE EXCEPTION 'Informe o nome do item.'; END IF;
  IF length(v_nome) > 120 THEN RAISE EXCEPTION 'Nome muito longo (até 120 letras).'; END IF;
  IF coalesce(_dados->>'tipo','outro') NOT IN ('sacola','embalagem','caixa','brinde','impresso','outro') THEN RAISE EXCEPTION 'Tipo de item inválido.'; END IF;
  IF coalesce((_dados->>'minimo')::integer, 0) < 0 THEN RAISE EXCEPTION 'Estoque mínimo inválido.'; END IF;
  IF v_ativo AND EXISTS (SELECT 1 FROM public.comercial_itens x WHERE x.ativo AND lower(btrim(x.nome)) = lower(v_nome) AND x.id IS DISTINCT FROM _id) THEN
    RAISE EXCEPTION 'Já existe um item ativo com este nome.';
  END IF;
  IF _id IS NULL THEN
    INSERT INTO public.comercial_itens (codigo, nome, tipo, unidade, minimo, observacao, created_by, updated_by)
    VALUES ('EC-' || lpad(nextval('public.comercial_item_seq')::text, 5, '0'), v_nome, coalesce(_dados->>'tipo','outro'),
      coalesce(nullif(btrim(_dados->>'unidade'),''),'un'), coalesce((_dados->>'minimo')::integer,0), nullif(btrim(_dados->>'observacao'),''), auth.uid(), auth.uid())
    RETURNING * INTO i;
  ELSE
    SELECT to_jsonb(x) INTO antes FROM public.comercial_itens x WHERE x.id = _id FOR UPDATE;
    IF antes IS NULL THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
    UPDATE public.comercial_itens t SET nome = v_nome, tipo = coalesce(_dados->>'tipo', t.tipo),
      unidade = coalesce(nullif(btrim(_dados->>'unidade'),''), t.unidade), minimo = coalesce((_dados->>'minimo')::integer, t.minimo),
      observacao = CASE WHEN _dados ? 'observacao' THEN nullif(btrim(_dados->>'observacao'),'') ELSE t.observacao END,
      ativo = coalesce((_dados->>'ativo')::boolean, t.ativo), updated_at = now(), updated_by = auth.uid()
     WHERE t.id = _id RETURNING t.* INTO i;
  END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), CASE WHEN _id IS NULL THEN 'estoque_comercial.item.criar' ELSE 'estoque_comercial.item.alterar' END,
    'comercial_itens', i.id::text, jsonb_build_object('antes', antes, 'depois', to_jsonb(i)));
  RETURN jsonb_build_object('id', i.id, 'codigo', i.codigo);
END $$;