-- 0516 (Diego, 10/12/2026): PDV sem PIN para a gestão e colaboradoras visíveis na equipe da loja.
--  - Master/diretoria que abre o PDV pelo acesso do sistema entra já atendendo (sem escolher nome nem digitar PIN);
--  - colaboradoras com código de acesso ativo já aparecem na equipe das lojas liberadas para elas (antes só depois da 1ª entrada).
-- Nenhuma loja, PIN, comissão ou meta existente é alterada.
CREATE OR REPLACE FUNCTION public.pdv_membro_exige_vendedora() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NEW.ativo AND (NEW.papel <> 'gestao' OR NEW.vende) AND NOT public.e_vendedora_interna(NEW.user_id)
     AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = NEW.user_id AND ur.role::text IN ('master', 'diretoria'))
     AND NOT (EXISTS (SELECT 1 FROM colab_acessos ca JOIN profiles pf ON pf.id = ca.user_id AND pf.is_active WHERE ca.user_id = NEW.user_id AND ca.ativo)
              AND EXISTS (SELECT 1 FROM pdv_unidades u WHERE u.id = NEW.unidade_id AND u.acesso_colaboradoras)) THEN
    RAISE EXCEPTION 'Só vendedoras internas ativas podem fazer parte da equipe da loja. Cadastre a pessoa como Vendedora interna na Central de Cadastros.';
  END IF;
  RETURN NEW;
END $function$;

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
  ELSIF m.id IS NULL AND gestao THEN
    -- 0516: Master/diretoria que abre o PDV pelo acesso do sistema já entra atendendo, sem PIN
    INSERT INTO pdv_membros (unidade_id, user_id, papel, vende, ativo, created_by) VALUES (u.id, _user, 'gestao', true, true, _user) RETURNING * INTO m;
  END IF;
  INSERT INTO pdv_login_tentativas (numero, ok) VALUES (u.numero, true);
  INSERT INTO pdv_sessoes (unidade_id, token_hash, user_agent, login_membro_id, membro_id)
    VALUES (u.id, _token_hash, left(coalesce(_ua, ''), 300), m.id, CASE WHEN m.id IS NOT NULL AND m.ativo AND (m.vende OR m.papel <> 'gestao' OR gestao) THEN m.id END);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (_user, 'pdv.entrada', 'pdv_unidades', u.id::text, jsonb_build_object('origem', _origem, 'membro_id', m.id, 'gestao', gestao, 'colaboradora', colab));
  RETURN jsonb_build_object('ok', true, 'unidade', u.nome, 'numero', u.numero);
END $$;

INSERT INTO public.pdv_membros (unidade_id, user_id, papel, vende, ativo)
SELECT u.id, ca.user_id, 'operadora', true, true
  FROM public.pdv_unidades u
  JOIN public.colab_acessos ca ON ca.ativo
  JOIN public.profiles pf ON pf.id = ca.user_id AND pf.is_active
 WHERE u.ativo AND u.acesso_colaboradoras
   AND NOT EXISTS (SELECT 1 FROM public.pdv_membros pm WHERE pm.unidade_id = u.id AND pm.user_id = ca.user_id);