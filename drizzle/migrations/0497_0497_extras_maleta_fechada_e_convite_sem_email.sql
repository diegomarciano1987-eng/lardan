-- 0497 (Diego, 10/12/2026): peça extra em maleta fechada entra de verdade na maleta, no app dela e no acerto.
--  · 4ª forma "extra" (vai dentro da maleta já fechada) e acréscimo liberado desde a maleta conferida;
--  · pré-baixa já aberta recebe as peças extras (antes ficavam fora do fechamento);
--  · preço da peça extra fica gravado no lançamento; histórico devolve o preço;
--  · exclusão de maleta conferida devolve também as peças extras ao depósito;
--  · convite: cadastro sem nenhum e-mail passa a guardar o e-mail do convite (auditado).

ALTER TABLE public.kit_movements DROP CONSTRAINT kit_movements_entrega_via_check;
ALTER TABLE public.kit_movements ADD CONSTRAINT kit_movements_entrega_via_check
  CHECK (entrega_via IS NULL OR entrega_via IN ('representante','retirada','correios','extra'));
COMMENT ON COLUMN public.kit_movements.entrega_via IS '0495/0497: como a peça extra chegou à consultora (representante, retirada na Lardan, correios, extra = dentro da maleta já fechada). NULL = lançamento antigo, não informado.';

-- preço: composição → preço gravado na peça extra → catálogo
CREATE OR REPLACE FUNCTION public.kit_preco(_cycle uuid, _variant uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(
    (SELECT i.unit_reference_cents FROM kit_composition_items i JOIN kit_compositions c ON c.id = i.composition_id
      WHERE c.cycle_id = _cycle AND i.variant_id = _variant AND i.unit_reference_cents > 0
      ORDER BY c.version DESC LIMIT 1),
    (SELECT i.unit_reference_cents FROM kit_movement_items i JOIN kit_movements m ON m.id = i.movement_id
      WHERE m.cycle_id = _cycle AND m.kind = 'acrescimo' AND m.status <> 'cancelado'
        AND i.variant_id = _variant AND i.unit_reference_cents > 0
      ORDER BY m.seq DESC LIMIT 1),
    public.kit_reference_price(_variant))
$function$;

-- pré-baixa aberta ou fechada pela consultora (ainda não conferida) acompanha o que entrou na maleta depois:
-- peça nova entra como não vendida (volta ou é cobrada na conferência); nunca diminui; acerto conferido não muda
CREATE FUNCTION public.pre_baixa_extras_sincronizar(_cycle uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v uuid; novas integer := 0; maiores integer := 0;
BEGIN
  SELECT id INTO v FROM kit_pre_baixas WHERE cycle_id = _cycle AND status IN ('aberta','fechada') FOR UPDATE;
  IF v IS NULL THEN RETURN 0; END IF;
  INSERT INTO kit_pre_baixa_itens (pre_baixa_id, variant_id, qtd_enviada, qtd_app, qtd_vendida, preco_cents)
  SELECT v, b.variant_id, b.qty_accepted,
         least(public.pre_baixa_qtd_app(_cycle, b.variant_id), b.qty_accepted),
         least(public.pre_baixa_qtd_app(_cycle, b.variant_id), b.qty_accepted),
         public.kit_preco(_cycle, b.variant_id)
    FROM kit_balances b
   WHERE b.cycle_id = _cycle AND b.qty_accepted > 0
     AND NOT EXISTS (SELECT 1 FROM kit_pre_baixa_itens i WHERE i.pre_baixa_id = v AND i.variant_id = b.variant_id);
  GET DIAGNOSTICS novas = ROW_COUNT;
  UPDATE kit_pre_baixa_itens i SET qtd_enviada = b.qty_accepted
    FROM kit_balances b
   WHERE i.pre_baixa_id = v AND b.cycle_id = _cycle AND b.variant_id = i.variant_id AND b.qty_accepted > i.qtd_enviada;
  GET DIAGNOSTICS maiores = ROW_COUNT;
  IF novas + maiores > 0 THEN
    UPDATE kit_pre_baixas SET updated_at = now() WHERE id = v;
    INSERT INTO kit_events (cycle_id, kind, actor_user_id, payload)
    VALUES (_cycle, 'pre_baixa.pecas_extras', auth.uid(),
            jsonb_build_object('pre_baixa', v, 'pecas_novas', novas, 'quantidades_aumentadas', maiores));
  END IF;
  RETURN novas + maiores;
END $function$;
REVOKE ALL ON FUNCTION public.pre_baixa_extras_sincronizar(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pre_baixa_extras_sincronizar(uuid) TO service_role;

DO $do$
DECLARE src text; novo text;
BEGIN
  -- 1) recebimento automático da peça extra alinha a pré-baixa aberta
  SELECT pg_get_functiondef('public.kit_acrescimo_auto_receber(uuid)'::regprocedure) INTO src;
  IF position('RETURN total;' IN src) = 0 THEN RAISE EXCEPTION '0497: kit_acrescimo_auto_receber mudou; revisar.'; END IF;
  IF position('pre_baixa_extras_sincronizar' IN src) = 0 THEN
    EXECUTE replace(src, 'RETURN total;', $a$PERFORM public.pre_baixa_extras_sincronizar(m.cycle_id);
  RETURN total;$a$);
  END IF;

  -- 2) reabrir a pré-baixa também alinha (cobre qualquer caminho antigo)
  SELECT pg_get_functiondef('public.pre_baixa_abrir(uuid)'::regprocedure) INTO src;
  IF position($a$AND i.pre_baixa_id = v;$a$ IN src) = 0 THEN RAISE EXCEPTION '0497: pre_baixa_abrir mudou; revisar.'; END IF;
  IF position('pre_baixa_extras_sincronizar' IN src) = 0 THEN
    EXECUTE replace(src, $a$AND i.pre_baixa_id = v;$a$, $a$AND i.pre_baixa_id = v;
    PERFORM public.pre_baixa_extras_sincronizar(_cycle);$a$);
  END IF;

  -- 3) kit_acrescimo: forma "extra", maleta conferida em diante, alcance da colaboradora, preço gravado
  SELECT pg_get_functiondef('public.kit_acrescimo(uuid,jsonb)'::regprocedure) INTO src;
  IF position($a$NOT IN ('representante','retirada','correios') THEN$a$ IN src) = 0
     OR position($a$IF c.status NOT IN ('transito','recebida','operacao') THEN$a$ IN src) = 0
     OR position($a$'Só é possível acrescentar peças a uma maleta já expedida e ainda em operação.'$a$ IN src) = 0
     OR position($a$SELECT coalesce(max(seq),0) + 1 INTO n FROM public.kit_transfers WHERE cycle_id = _cycle;$a$ IN src) = 0
     OR position($a$RETURNING id INTO transfer;$a$ IN src) = 0
     OR position($a$nullif(it->>'unit_reference_cents','')::integer, nullif(it->>'reason',''));$a$ IN src) = 0
     OR position($a$'origem', origem, 'autor_pessoa', eu));$a$ IN src) = 0 THEN
    RAISE EXCEPTION '0497: kit_acrescimo mudou; revisar os encaixes.';
  END IF;
  novo := replace(src, $a$NOT IN ('representante','retirada','correios') THEN$a$, $a$NOT IN ('representante','retirada','correios','extra') THEN$a$);
  novo := replace(novo, $a$IF c.status NOT IN ('transito','recebida','operacao') THEN$a$,
    $a$IF gerente AND public.kit_cycle_in_scope(_cycle) IS NOT TRUE THEN
    RAISE EXCEPTION 'Esta maleta não está no seu alcance.' USING errcode='42501';
  END IF;
  IF NOT gerente AND c.status IN ('conferida','expedida') THEN
    RAISE EXCEPTION 'Esta maleta ainda está na Lardan: só a equipe acrescenta peças agora.' USING errcode='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.kit_pre_baixas pb WHERE pb.cycle_id = _cycle AND pb.status IN ('encerrada','pendencia')) THEN
    RAISE EXCEPTION 'O acerto desta maleta já foi conferido. Peças novas vão na próxima maleta.';
  END IF;
  IF c.status NOT IN ('conferida','expedida','transito','recebida','operacao') THEN$a$);
  novo := replace(novo, $a$'Só é possível acrescentar peças a uma maleta já expedida e ainda em operação.'$a$,
    $a$'Peças extras entram em maleta já fechada na montagem, em trânsito ou com a consultora. Em montagem, use a própria montagem; com o acerto fechado, as peças vão na próxima maleta.'$a$);
  -- maleta ainda na empresa: sem entrega própria (a expedição cria a primeira)
  novo := replace(novo, $a$SELECT coalesce(max(seq),0) + 1 INTO n FROM public.kit_transfers WHERE cycle_id = _cycle;$a$,
    $a$IF c.status NOT IN ('conferida','expedida') THEN
  SELECT coalesce(max(seq),0) + 1 INTO n FROM public.kit_transfers WHERE cycle_id = _cycle;$a$);
  novo := replace(novo, $a$RETURNING id INTO transfer;$a$, $a$RETURNING id INTO transfer;
  END IF;$a$);
  novo := replace(novo, $a$nullif(it->>'unit_reference_cents','')::integer, nullif(it->>'reason',''));$a$,
    $a$coalesce(nullif(it->>'unit_reference_cents','')::integer, public.kit_preco(_cycle, (it->>'variant_id')::uuid)), nullif(it->>'reason',''));$a$);
  novo := replace(novo, $a$'origem', origem, 'autor_pessoa', eu));$a$,
    $a$'origem', origem, 'autor_pessoa', eu, 'via', nullif(_payload->>'via',''), 'status_maleta', c.status));$a$);
  EXECUTE novo;

  -- 4) histórico devolve o preço de cada peça
  SELECT pg_get_functiondef('public.kit_historico(uuid)'::regprocedure) INTO src;
  IF position($a$'variant_id', i.variant_id, 'quantidade', i.quantity,$a$ IN src) = 0 THEN RAISE EXCEPTION '0497: kit_historico mudou; revisar.'; END IF;
  IF position('preco_cents' IN src) = 0 THEN
    EXECUTE replace(src, $a$'variant_id', i.variant_id, 'quantidade', i.quantity,$a$,
      $a$'variant_id', i.variant_id, 'quantidade', i.quantity,
          'preco_cents', coalesce(nullif(i.unit_reference_cents, 0), public.kit_preco(m.cycle_id, i.variant_id)),$a$);
  END IF;

  -- 5) excluir maleta conferida devolve também as peças extras que já estavam no local da maleta
  SELECT pg_get_functiondef('public.remessa_maleta_excluir(uuid,text)'::regprocedure) INTO src;
  IF position($a$anterior := coalesce(current_setting('lardan.kit_stock',true),'off');$a$ IN src) = 0 THEN RAISE EXCEPTION '0497: remessa_maleta_excluir mudou; revisar.'; END IF;
  IF position('0497' IN src) = 0 THEN
    EXECUTE replace(src, $a$anterior := coalesce(current_setting('lardan.kit_stock',true),'off');$a$,
      $a$anterior := coalesce(current_setting('lardan.kit_stock',true),'off');
  -- 0497: maleta conferida com peças extras — o local da maleta já guarda essas peças
  IF c.current_location_id IS NULL OR c.current_location_id = c.origin_location_id THEN
    c.current_location_id := coalesce((SELECT m.to_location_id FROM kit_movements m
       WHERE m.cycle_id = c.id AND m.kind = 'acrescimo' AND m.status = 'confirmado'
         AND m.to_location_id IS DISTINCT FROM c.origin_location_id ORDER BY m.seq DESC LIMIT 1), c.current_location_id);
  END IF;$a$);
  END IF;
END $do$;

-- convite: cadastro sem NENHUM e-mail guarda o e-mail do convite (0487 continua valendo para quem já tem e-mail)
CREATE OR REPLACE FUNCTION public.access_invite_create(_party uuid, _email text, _roles app_role[], _token_hash text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); r public.app_role; v_id uuid; em text := lower(btrim(coalesce(_email,'')));
  conflito text; sem_email boolean := false;
BEGIN
  IF uid IS NULL OR NOT (public.access_pode_ver_convites(uid) OR public.access_rep_da_carteira(uid,_party)) THEN RAISE EXCEPTION 'Sem permissão para convidar.'; END IF;
  IF em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido.'; END IF;
  IF _roles IS NULL OR array_length(_roles,1) IS NULL THEN RAISE EXCEPTION 'Escolha ao menos um papel.'; END IF;
  IF length(coalesce(_token_hash,'')) <> 64 THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
  FOREACH r IN ARRAY _roles LOOP
    IF NOT (public.access_pode_conceder(uid, r) OR (r='consultora' AND public.access_rep_da_carteira(uid,_party))) THEN RAISE EXCEPTION 'Você não pode conceder o papel %.', r; END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM public.parties WHERE id=_party) THEN RAISE EXCEPTION 'Cadastro inexistente.'; END IF;
  IF 'consultora' = ANY(_roles) AND NOT EXISTS (SELECT 1 FROM public.party_roles
       WHERE party_id=_party AND role='consultora') THEN
    RAISE EXCEPTION 'Só consultoras aprovadas (com papel de consultora no cadastro) podem ser convidadas como consultora.';
  END IF;
  -- 0487: destinatário precisa ser um contato já cadastrado para esta pessoa.
  IF NOT EXISTS (SELECT 1 FROM public.contact_points cp
                 WHERE cp.party_id=_party AND cp.kind='email'
                   AND lower(btrim(cp.value))=em) THEN
    IF EXISTS (SELECT 1 FROM public.contact_points cp
                WHERE cp.party_id=_party AND cp.kind='email' AND nullif(btrim(cp.value),'') IS NOT NULL) THEN
      RAISE EXCEPTION 'Use um e-mail já salvo no cadastro desta pessoa. Atualize o cadastro antes de enviar o convite.';
    END IF;
    -- 0497: cadastro sem nenhum e-mail — o e-mail do convite vira o e-mail do cadastro, depois de todas as conferências.
    IF EXISTS (SELECT 1 FROM public.contact_points cp
                WHERE cp.kind='email' AND lower(btrim(cp.value))=em AND cp.party_id<>_party) THEN
      RAISE EXCEPTION 'Este e-mail já está no cadastro de outra pessoa. Confira o e-mail com a consultora.';
    END IF;
    sem_email := true;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('convite:' || _party));
  SELECT 'Esta pessoa já tem conta de acesso (' || coalesce(p.email,'sem e-mail') || ').' INTO conflito
    FROM public.profiles p WHERE p.party_id=_party;
  IF conflito IS NULL THEN
    SELECT 'Este e-mail já pertence à conta de outra pessoa.' INTO conflito
      FROM public.profiles p WHERE lower(p.email)=em AND p.party_id IS NOT NULL AND p.party_id<>_party
        AND NOT EXISTS (SELECT 1 FROM public.parties x WHERE x.id=p.party_id AND x.created_by=p.id);
  END IF;
  IF conflito IS NULL AND EXISTS (SELECT 1 FROM public.access_invites WHERE party_id=_party AND status IN ('pendente','falha_envio')) THEN
    conflito := 'Já existe convite pendente para esta pessoa. Use reenviar ou revogue antes.';
  END IF;
  IF conflito IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'conflito',conflito); END IF;
  -- 0485: o maior volume diário legítimo observado foi 20; 40 preserva o trabalho e impede disparo em massa.
  IF NOT public.seguranca_limite('access-invite:user:' || uid::text, 40, 86400)
     OR NOT public.seguranca_limite('access-invite:email:' || em, 3, 86400) THEN
    RAISE EXCEPTION 'Limite de convites atingido. Aguarde antes de enviar mais convites.';
  END IF;
  IF sem_email THEN
    INSERT INTO public.contact_points (party_id, kind, value, is_primary) VALUES (_party, 'email', em, true);
    INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,payload)
    VALUES (uid,'access.invite.email_cadastrado','parties',_party,jsonb_build_object('email',em,'motivo','cadastro sem e-mail no envio do convite'));
  END IF;
  INSERT INTO public.access_invites(party_id,email,roles,token_hash,created_by)
  VALUES (_party, em, _roles, _token_hash, uid) RETURNING id INTO v_id;
  INSERT INTO public.access_invite_events(invite_id,evento,actor_id,payload)
  VALUES (v_id,'criado',uid,jsonb_build_object('email',em,'roles',_roles,'party_id',_party,'email_cadastrado_agora',sem_email));
  INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,payload)
  VALUES (uid,'access.invite.create','access_invites',v_id,jsonb_build_object('party_id',_party,'roles',_roles));
  RETURN jsonb_build_object('ok',true,'id',v_id,'email',em,'email_cadastrado_agora',sem_email);
END $function$;

-- pré-baixas já abertas que ficaram sem as peças extras lançadas depois
SELECT public.pre_baixa_extras_sincronizar(p.cycle_id)
  FROM public.kit_pre_baixas p
 WHERE p.status IN ('aberta','fechada')
   AND EXISTS (SELECT 1 FROM public.kit_movements m WHERE m.cycle_id = p.cycle_id AND m.kind = 'acrescimo' AND m.status = 'confirmado');