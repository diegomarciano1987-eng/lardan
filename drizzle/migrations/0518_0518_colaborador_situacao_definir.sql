CREATE OR REPLACE FUNCTION public.colaborador_situacao_definir(_party uuid, _ativo boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_antes public.party_status;
  v_acessos int := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_any_role(auth.uid(), ARRAY['master','diretoria']::public.app_role[]) THEN
    RAISE EXCEPTION 'Só o Master ou a Diretoria podem ativar ou desativar colaboradoras.' USING errcode = '42501';
  END IF;
  IF _party IS NULL OR _ativo IS NULL THEN
    RAISE EXCEPTION 'Informe a colaboradora e a situação.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.party_roles WHERE party_id = _party AND role = 'colaborador')
     AND NOT EXISTS (SELECT 1 FROM public.colab_acessos WHERE party_id = _party) THEN
    RAISE EXCEPTION 'Este cadastro não é de colaboradora.';
  END IF;
  IF NOT _ativo AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND party_id = _party) THEN
    RAISE EXCEPTION 'Você não pode desativar o seu próprio cadastro.';
  END IF;

  SELECT status INTO v_antes FROM public.parties WHERE id = _party FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cadastro não encontrado.';
  END IF;
  IF _ativo AND v_antes::text IN ('bloqueado', 'desligado') THEN
    RAISE EXCEPTION 'Cadastro bloqueado ou desligado não é reativado por aqui.';
  END IF;

  UPDATE public.parties
     SET status = (CASE WHEN _ativo THEN 'ativo' ELSE 'inativo' END)::public.party_status,
         is_active = _ativo, updated_by = auth.uid(), updated_at = now()
   WHERE id = _party;
  UPDATE public.party_roles
     SET status = (CASE WHEN _ativo THEN 'ativo' ELSE 'inativo' END)::public.party_status, updated_at = now()
   WHERE party_id = _party AND role = 'colaborador';
  UPDATE public.colab_acessos
     SET ativo = _ativo, falhas = 0, bloqueado_ate = NULL, updated_at = now()
   WHERE party_id = _party;
  GET DIAGNOSTICS v_acessos = ROW_COUNT;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), CASE WHEN _ativo THEN 'colaborador.ativado' ELSE 'colaborador.desativado' END,
          'parties', _party::text,
          jsonb_build_object('situacao_anterior', v_antes, 'codigos_de_acesso', v_acessos));

  RETURN jsonb_build_object('ativo', _ativo, 'situacao_anterior', v_antes, 'codigos_de_acesso', v_acessos);
END
$function$;

REVOKE ALL ON FUNCTION public.colaborador_situacao_definir(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.colaborador_situacao_definir(uuid, boolean) TO authenticated;