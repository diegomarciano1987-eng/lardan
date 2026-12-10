-- 0514 (Diego/Daniel, 10/12/2026): o representante reabre o acerto finalizado da própria carteira para editar,
-- mas só depois de confirmar o login e a senha dele. A senha é conferida no servidor (acertoReabrirComSenha);
-- por isso a rotina do representante é só-serviço e recebe quem pediu. O Master continua em acerto_reabrir.
CREATE OR REPLACE FUNCTION public.acerto_rep_do_ciclo(_cycle uuid, _user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _user IS NOT NULL AND public.has_role(_user, 'representante') AND EXISTS (
    SELECT 1 FROM kit_cycles c
      JOIN consultant_profiles cp ON cp.party_id = c.consultora_party_id
      JOIN profiles p ON p.party_id = cp.representative_party_id
     WHERE c.id = _cycle AND p.id = _user AND p.is_active)
$function$;
REVOKE ALL ON FUNCTION public.acerto_rep_do_ciclo(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acerto_rep_do_ciclo(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.acerto_reabrir_representante(_cycle uuid, _motivo text, _actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; antes jsonb;
BEGIN
  IF NOT public.acerto_rep_do_ciclo(_cycle, _actor) THEN
    RAISE EXCEPTION 'Só o representante desta consultora reabre este acerto.' USING errcode = '42501';
  END IF;
  IF length(coalesce(btrim(_motivo), '')) < 5 THEN RAISE EXCEPTION 'Informe o motivo da reabertura.'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT jsonb_agg(jsonb_build_object('cycle_id', cycle_id, 'finalizado_em', finalizado_em, 'finalizado_por', finalizado_por)) INTO antes
    FROM kit_pre_baixas WHERE cycle_id = ANY (ids) AND finalizado_em IS NOT NULL;
  IF antes IS NULL THEN RAISE EXCEPTION 'Este acerto não está finalizado.'; END IF;
  UPDATE kit_pre_baixas SET finalizado_em = NULL, finalizado_por = NULL WHERE cycle_id = ANY (ids);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (_actor, 'acerto.reaberto', 'kit_cycles', _cycle::text,
    jsonb_build_object('motivo', btrim(_motivo), 'antes', antes, 'por', 'representante', 'senha_conferida', true));
  RETURN jsonb_build_object('reaberto', true);
END $function$;
REVOKE ALL ON FUNCTION public.acerto_reabrir_representante(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acerto_reabrir_representante(uuid, text, uuid) TO service_role;

-- A tela pergunta por aqui se quem está logado é o representante desta carteira (mostra o Reabrir com login e senha).
CREATE OR REPLACE FUNCTION public.acerto_reabrir_com_senha_pode(_cycle uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.acerto_rep_do_ciclo(_cycle, auth.uid())
$function$;
REVOKE ALL ON FUNCTION public.acerto_reabrir_com_senha_pode(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_reabrir_com_senha_pode(uuid) TO authenticated, service_role;