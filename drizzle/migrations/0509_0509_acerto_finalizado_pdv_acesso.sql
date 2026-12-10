-- 0509 (Diego, 10/12/2026)
-- 1. Acerto finalizado: depois de "Finalizar acerto" as formas de pagamento não mudam mais por esta tela (só conferência e remarcar peça).
-- 2. PDV: quem já entrou no sistema abre o PDV sem senha de novo; colaboradoras entram com o código de acesso na loja liberada pela gestão.

ALTER TABLE public.kit_pre_baixas ADD COLUMN IF NOT EXISTS finalizado_em timestamptz, ADD COLUMN IF NOT EXISTS finalizado_por uuid;

CREATE OR REPLACE FUNCTION public.acerto_finalizado(_cycle uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM kit_pre_baixas p WHERE p.cycle_id = ANY (public.pre_baixa_grupo_ciclos(_cycle)) AND p.finalizado_em IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.acerto_finalizado(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_finalizado(uuid) TO authenticated, service_role;

-- Parcela do acerto para LANÇAR pagamento: mesma conferência de acesso, e recusa acerto já finalizado.
CREATE OR REPLACE FUNCTION public.acerto_parcela_lancar(_inst uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c uuid;
BEGIN
  c := public.acerto_parcela(_inst);
  IF public.acerto_finalizado(c) THEN
    RAISE EXCEPTION 'Este acerto já foi finalizado: as formas de pagamento não mudam mais por aqui. O que ficou em aberto está nos débitos dela.';
  END IF;
  RETURN c;
END $$;
REVOKE ALL ON FUNCTION public.acerto_parcela_lancar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_parcela_lancar(uuid) TO authenticated, service_role;

DO $patch$
DECLARE f text; d text; n text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'acerto_parte_registrar(uuid,text,bigint,uuid,jsonb)', 'acerto_dinheiro_receber(uuid,bigint,uuid,text)', 'acerto_prazo_definir(uuid,date)',
    'acerto_cartao_registrar(uuid,bigint,integer,uuid,jsonb)', 'acerto_cartao_cancelar(uuid,text)', 'acerto_cheque_registrar(uuid,jsonb)',
    'acerto_parcela_cobravel(uuid)'] LOOP
    d := pg_get_functiondef(('public.' || f)::regprocedure);
    n := replace(d, 'public.acerto_parcela(', 'public.acerto_parcela_lancar(');
    IF n = d THEN RAISE EXCEPTION '0509: % não usa acerto_parcela', f; END IF;
    EXECUTE n;
  END LOOP;
  -- o Conferido passa a dizer se (e quando, por quem) o acerto foi finalizado
  d := pg_get_functiondef('public.acerto_conferido(uuid)'::regprocedure);
  n := replace(d, $a$'pode', jsonb_build_object('escrever'$a$,
    $b$'finalizado_em', (SELECT max(x.finalizado_em) FROM unnest(pbs) x), 'finalizado_por', (SELECT pa.display_name FROM unnest(pbs) x JOIN profiles pf ON pf.id = x.finalizado_por JOIN parties pa ON pa.id = pf.party_id WHERE x.finalizado_em IS NOT NULL LIMIT 1), 'pode', jsonb_build_object('escrever'$b$);
  IF n = d THEN RAISE EXCEPTION '0509: acerto_conferido sem o trecho esperado'; END IF;
  EXECUTE n;
END $patch$;

CREATE OR REPLACE FUNCTION public.acerto_finalizar(_cycle uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); ids uuid[]; n int;
BEGIN
  IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  IF EXISTS (SELECT 1 FROM unnest(ids) cc LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = cc WHERE pb.id IS NULL OR pb.status = 'aberta') THEN
    RAISE EXCEPTION 'Feche o acerto antes de finalizar.'; END IF;
  UPDATE kit_pre_baixas SET finalizado_em = now(), finalizado_por = uid WHERE cycle_id = ANY (ids) AND finalizado_em IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n > 0 THEN
    INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (uid, 'acerto.finalizado', 'kit_cycles', _cycle::text, jsonb_build_object('ciclos', to_jsonb(ids),
      'saldo_cents', (SELECT public.fin_installment_saldo(p.installment_id) FROM kit_pre_baixas p WHERE p.cycle_id = ANY (ids) AND p.installment_id IS NOT NULL LIMIT 1)));
  END IF;
  RETURN public.acerto_conferido(_cycle);
END $$;
REVOKE ALL ON FUNCTION public.acerto_finalizar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_finalizar(uuid) TO authenticated, service_role;

-- ───────────── PDV ─────────────
ALTER TABLE public.pdv_unidades ADD COLUMN IF NOT EXISTS acesso_colaboradoras boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.pdv_unidades.acesso_colaboradoras IS 'Colaboradoras com código de acesso ativo entram e vendem nesta loja (0509).';
UPDATE public.pdv_unidades SET acesso_colaboradoras = true WHERE numero = '0002' AND NOT acesso_colaboradoras; -- Loja interna (Diego 10/12)

CREATE OR REPLACE FUNCTION public.pdv_membro_exige_vendedora() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NEW.ativo AND (NEW.papel <> 'gestao' OR NEW.vende) AND NOT public.e_vendedora_interna(NEW.user_id)
     AND NOT (EXISTS (SELECT 1 FROM colab_acessos ca JOIN profiles pf ON pf.id = ca.user_id AND pf.is_active WHERE ca.user_id = NEW.user_id AND ca.ativo)
              AND EXISTS (SELECT 1 FROM pdv_unidades u WHERE u.id = NEW.unidade_id AND u.acesso_colaboradoras)) THEN
    RAISE EXCEPTION 'Só vendedoras internas ativas podem fazer parte da equipe da loja. Cadastre a pessoa como Vendedora interna na Central de Cadastros.';
  END IF;
  RETURN NEW;
END $function$;

-- Entrada no PDV de quem JÁ provou quem é (sessão do sistema ou código de acesso + senha conferidos no servidor).
CREATE OR REPLACE FUNCTION public.pdv_entrar_usuario(_user uuid, _unidade uuid, _token_hash text, _ua text, _origem text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE gestao boolean; colab boolean; vendedora boolean; lojas jsonb; n int; u pdv_unidades; m pdv_membros; membro_so uuid;
BEGIN
  IF _user IS NULL OR coalesce(_token_hash, '') = '' OR _origem NOT IN ('sistema', 'codigo') THEN RAISE EXCEPTION 'Entrada inválida.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = _user AND is_active) THEN RETURN jsonb_build_object('ok', false, 'motivo', 'sem_loja'); END IF;
  -- has_role exige a própria sessão; aqui quem chama é o servidor, depois de conferir a pessoa
  gestao := EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = _user AND ur.role::text IN ('master', 'diretoria'));
  colab := EXISTS (SELECT 1 FROM colab_acessos WHERE user_id = _user AND ativo);
  vendedora := public.e_vendedora_interna(_user); -- quem deixou de ser vendedora ou teve o código suspenso não entra pela equipe antiga
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'numero', x.numero) ORDER BY x.numero), '[]'::jsonb), count(*)::int INTO lojas, n
    FROM pdv_unidades x
   WHERE x.ativo AND (gestao
      OR EXISTS (SELECT 1 FROM pdv_membros pm WHERE pm.unidade_id = x.id AND pm.user_id = _user AND pm.ativo AND (vendedora OR colab OR pm.papel = 'gestao'))
      OR (colab AND x.acesso_colaboradoras AND NOT EXISTS (SELECT 1 FROM pdv_membros pm WHERE pm.unidade_id = x.id AND pm.user_id = _user AND NOT pm.ativo)));
  IF n = 0 THEN RETURN jsonb_build_object('ok', false, 'motivo', 'sem_loja'); END IF;
  IF _unidade IS NULL AND n > 1 THEN
    -- quem é da equipe de uma loja só vai direto para ela
    SELECT min(pm.unidade_id::text)::uuid INTO membro_so FROM pdv_membros pm JOIN pdv_unidades x ON x.id = pm.unidade_id AND x.ativo WHERE pm.user_id = _user AND pm.ativo AND (vendedora OR colab OR pm.papel = 'gestao') HAVING count(*) = 1;
    IF membro_so IS NULL THEN RETURN jsonb_build_object('ok', false, 'escolher', lojas); END IF;
    _unidade := membro_so;
  END IF;
  IF _unidade IS NULL THEN _unidade := (lojas->0->>'id')::uuid; END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(lojas) e WHERE (e->>'id')::uuid = _unidade) THEN RAISE EXCEPTION 'Seu acesso não está liberado para esta loja.'; END IF;
  SELECT * INTO u FROM pdv_unidades WHERE id = _unidade;
  SELECT * INTO m FROM pdv_membros WHERE unidade_id = u.id AND user_id = _user;
  IF m.id IS NULL AND colab AND u.acesso_colaboradoras THEN
    INSERT INTO pdv_membros (unidade_id, user_id, papel, vende, ativo, created_by) VALUES (u.id, _user, 'operadora', true, true, _user) RETURNING * INTO m;
  END IF;
  INSERT INTO pdv_login_tentativas (numero, ok) VALUES (u.numero, true);
  INSERT INTO pdv_sessoes (unidade_id, token_hash, user_agent, login_membro_id, membro_id)
    VALUES (u.id, _token_hash, left(coalesce(_ua, ''), 300), m.id, CASE WHEN m.id IS NOT NULL AND m.ativo AND (m.vende OR m.papel <> 'gestao') THEN m.id END);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (_user, 'pdv.entrada', 'pdv_unidades', u.id::text, jsonb_build_object('origem', _origem, 'membro_id', m.id, 'gestao', gestao, 'colaboradora', colab));
  RETURN jsonb_build_object('ok', true, 'unidade', u.nome, 'numero', u.numero);
END $$;
REVOKE ALL ON FUNCTION public.pdv_entrar_usuario(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pdv_entrar_usuario(uuid, uuid, text, text, text) TO service_role;

-- Só o Master reabre um acerto finalizado (Diego 10/12), com motivo; fica no histórico.
CREATE OR REPLACE FUNCTION public.acerto_reabrir(_cycle uuid, _motivo text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); ids uuid[]; antes jsonb;
BEGIN
  IF NOT public.has_role(uid, 'master') THEN RAISE EXCEPTION 'Somente o Master reabre um acerto finalizado.' USING errcode = '42501'; END IF;
  IF length(coalesce(btrim(_motivo), '')) < 5 THEN RAISE EXCEPTION 'Informe o motivo da reabertura.'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT jsonb_agg(jsonb_build_object('cycle_id', cycle_id, 'finalizado_em', finalizado_em, 'finalizado_por', finalizado_por)) INTO antes
    FROM kit_pre_baixas WHERE cycle_id = ANY (ids) AND finalizado_em IS NOT NULL;
  IF antes IS NULL THEN RAISE EXCEPTION 'Este acerto não está finalizado.'; END IF;
  UPDATE kit_pre_baixas SET finalizado_em = NULL, finalizado_por = NULL WHERE cycle_id = ANY (ids);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'acerto.reaberto', 'kit_cycles', _cycle::text, jsonb_build_object('motivo', btrim(_motivo), 'antes', antes));
  RETURN public.acerto_conferido(_cycle);
END $$;
REVOKE ALL ON FUNCTION public.acerto_reabrir(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_reabrir(uuid, text) TO authenticated, service_role;

DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.acerto_conferido(uuid)'::regprocedure);
  n := replace(d, $a$'conferir_aqui', public.has_capability(auth.uid(), 'kit.manage')$a$, $b$'conferir_aqui', public.has_capability(auth.uid(), 'kit.manage'), 'reabrir', public.has_role(auth.uid(), 'master')$b$);
  IF n = d THEN RAISE EXCEPTION '0509: acerto_conferido sem o trecho de permissões'; END IF;
  EXECUTE n;
END $patch$;