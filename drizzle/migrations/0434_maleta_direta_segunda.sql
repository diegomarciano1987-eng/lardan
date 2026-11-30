CREATE OR REPLACE FUNCTION public.maleta_direta_em_andamento(_consultora uuid)
RETURNS TABLE(remessa_id uuid, remessa_numero int, data_acerto date, maleta text, cycle_id uuid, status text, maletas int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT r.id, r.numero, r.data_acerto,
         (SELECT k.code FROM kit_cycles c JOIN kits k ON k.id = c.kit_id WHERE c.remessa_id = r.id AND c.consultora_party_id = _consultora AND c.status <> 'cancelada' ORDER BY c.created_at LIMIT 1),
         (SELECT c.id FROM kit_cycles c WHERE c.remessa_id = r.id AND c.consultora_party_id = _consultora AND c.status <> 'cancelada' ORDER BY c.created_at LIMIT 1),
         (SELECT c.status::text FROM kit_cycles c WHERE c.remessa_id = r.id AND c.consultora_party_id = _consultora AND c.status <> 'cancelada' ORDER BY c.created_at LIMIT 1),
         (SELECT count(*)::int FROM kit_cycles c WHERE c.remessa_id = r.id AND c.consultora_party_id = _consultora AND c.status <> 'cancelada')
  FROM remessas r
  WHERE public.can_manage_kits(auth.uid()) AND r.direta AND r.status NOT IN ('fechada','cancelada')
    AND EXISTS (SELECT 1 FROM kit_cycles c WHERE c.remessa_id = r.id AND c.consultora_party_id = _consultora
                AND c.status IN ('rascunho','montagem','conferida','expedida','transito','recebida','operacao'))
  ORDER BY r.created_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.maleta_direta_em_andamento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.maleta_direta_em_andamento(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.maleta_direta_abrir_segunda(_consultora uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_rem uuid; v jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_manage_kits(auth.uid()) THEN
    RAISE EXCEPTION 'Sem permissão para abrir maleta direta.' USING errcode = '42501';
  END IF;
  SELECT e.remessa_id INTO v_rem FROM public.maleta_direta_em_andamento(_consultora) e;
  IF v_rem IS NULL THEN RAISE EXCEPTION 'Ela não tem maleta direta em andamento: abra a primeira maleta normalmente.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('maleta_direta:' || _consultora::text));
  PERFORM set_config('lardan.maleta_direta', 'on', true);
  v := public.remessa_abrir_segunda_maleta(v_rem, _consultora, _motivo);
  PERFORM set_config('lardan.maleta_direta', '', true);
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'maleta_direta_abrir_segunda', 'remessas', v_rem::text,
          jsonb_build_object('consultora', _consultora, 'cycle', v->>'cycle_id', 'motivo', btrim(_motivo), 'repetida', coalesce((v->>'repetida')::boolean,false)));
  RETURN v || jsonb_build_object('remessa_id', v_rem);
END $$;
REVOKE ALL ON FUNCTION public.maleta_direta_abrir_segunda(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.maleta_direta_abrir_segunda(uuid, text) TO authenticated;