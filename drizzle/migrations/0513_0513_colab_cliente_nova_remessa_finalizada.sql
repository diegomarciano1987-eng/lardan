-- 0513 (Diego, 10/12/2026): colaboradora de carteira inclui cliente nova (sem praça e sem representante)
-- numa remessa que ela cuida, mesmo finalizada. Quem já tem praça ou outro representante continua fora.
CREATE OR REPLACE FUNCTION public.remessa_consultoras_sem_praca_busca(_remessa uuid, _search text)
 RETURNS TABLE(party_id uuid, display_name text, representante text, code text, cpf text, praca text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE _uid uuid := auth.uid(); _rest boolean; r public.remessas;
  _reps uuid[]; _pracas uuid[]; _diretas uuid[];
  _t text := btrim(coalesce(_search,'')); _d text; _tok text[]; _rem_ok boolean := false;
BEGIN
  IF _uid IS NULL OR length(_t) < 2 OR NOT public.can_manage_kits(_uid) THEN RETURN; END IF;
  SELECT * INTO r FROM public.remessas WHERE id = _remessa;
  IF r.id IS NULL THEN RETURN; END IF;
  _rest := public.colab_restrita();
  IF _rest THEN
    _reps := coalesce(public.colab_reps(), '{}'); _pracas := coalesce(public.colab_pracas_extra(), '{}');
    _diretas := coalesce(public.colab_direta_party_ids(), '{}');
    _rem_ok := public.colab_rem_ok(r.id); -- 0513: cliente nova, ainda sem praça nem representante
  END IF;
  _d := regexp_replace(_t, '\D', '', 'g');
  _tok := ARRAY(SELECT x FROM unnest(string_to_array(public.cidade_norm(_t), ' ')) x WHERE x <> '');
  RETURN QUERY
  SELECT cp.party_id, pa.display_name, rp.display_name, pa.code, public.cpf_mascarado(pa.doc), pr.nome
    FROM public.consultant_profiles cp
    JOIN public.parties pa ON pa.id = cp.party_id AND pa.status NOT IN ('desligado','bloqueado','rascunho')
    LEFT JOIN public.parties rp ON rp.id = cp.representative_party_id
    LEFT JOIN public.cob_pracas pr ON pr.id = cp.praca_id
   WHERE cp.praca_id IS DISTINCT FROM r.praca_id
     AND (NOT _rest OR (cp.praca_id IS NULL AND (cp.representative_party_id IS NULL OR r.representante_party_id IS NULL
                         OR cp.representative_party_id = r.representante_party_id)
                    AND (cp.representative_party_id = ANY(_reps) OR cp.praca_id = ANY(_pracas) OR cp.party_id = ANY(_diretas)
                         OR (_rem_ok AND cp.representative_party_id IS NULL))))
     AND NOT EXISTS (SELECT 1 FROM public.party_unificacoes u WHERE u.duplicada_id = pa.id)
     AND ((pa.code IS NOT NULL AND upper(pa.code) LIKE upper(_t) || '%')
       OR NOT EXISTS (SELECT 1 FROM unnest(_tok) x WHERE public.cidade_norm(coalesce(pa.display_name,'') || ' ' || coalesce(pa.code,'')) NOT LIKE '%' || x || '%')
       OR EXISTS (SELECT 1 FROM public.party_codigos_legados l WHERE l.party_id = pa.id AND upper(l.codigo) LIKE upper(_t) || '%')
       OR EXISTS (SELECT 1 FROM public.party_codigo_historico h WHERE h.party_id = pa.id AND upper(h.code_antigo) LIKE upper(_t) || '%')
       OR (length(_d) >= 3 AND (regexp_replace(coalesce(pa.doc,''), '\D', '', 'g') LIKE _d || '%'
            OR (length(_d) >= 6 AND regexp_replace(coalesce(pa.doc,''), '\D', '', 'g') LIKE '%' || _d || '%'))))
   ORDER BY (upper(coalesce(pa.code,'')) = upper(_t)) DESC, (cp.praca_id IS NULL) DESC, pa.display_name
   LIMIT 30;
END $function$;

CREATE OR REPLACE FUNCTION public.remessa_vincular_consultora(_remessa uuid, _consultora uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r remessas; cp consultant_profiles; livre boolean := NOT public.colab_restrita();
BEGIN
  IF NOT public.can_manage_kits(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão.' USING errcode='42501'; END IF;
  SELECT * INTO r FROM remessas WHERE id = _remessa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Remessa não encontrada.'; END IF;
  IF r.status = 'cancelada' THEN RAISE EXCEPTION 'Esta remessa está cancelada.'; END IF; -- 0477: finalizada aceita maleta nova
  SELECT * INTO cp FROM consultant_profiles WHERE party_id = _consultora FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cadastro de consultora não encontrado.'; END IF;
  -- 0513: cliente nova (sem praça e sem representante) entra pela colaboradora que cuida desta remessa
  IF NOT public.colab_party_ok(_consultora)
     AND NOT (cp.praca_id IS NULL AND cp.representative_party_id IS NULL AND public.colab_rem_ok(_remessa)) THEN
    RAISE EXCEPTION 'Consultora fora da carteira.' USING errcode='42501';
  END IF;
  IF cp.praca_id = r.praca_id THEN RETURN jsonb_build_object('repetida', true); END IF;
  IF NOT livre THEN
    IF cp.praca_id IS NOT NULL THEN RAISE EXCEPTION 'Esta consultora já pertence a outra praça. Mude no cadastro dela.'; END IF;
    IF cp.representative_party_id IS NOT NULL AND cp.representative_party_id IS DISTINCT FROM r.representante_party_id THEN
      RAISE EXCEPTION 'Esta consultora é de outro representante.';
    END IF;
  END IF;
  UPDATE consultant_profiles SET praca_id = r.praca_id,
    representative_party_id = coalesce(representative_party_id, r.representante_party_id), updated_at = now()
   WHERE party_id = _consultora;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'remessa_vincular_consultora', 'consultant_profiles', _consultora::text,
    jsonb_build_object('remessa', r.numero, 'praca', r.praca_id, 'praca_antes', cp.praca_id,
      'representante_antes', cp.representative_party_id, 'acesso_livre', livre,
      'remessa_finalizada', r.status = 'fechada', 'cliente_nova', cp.praca_id IS NULL AND cp.representative_party_id IS NULL));
  RETURN jsonb_build_object('repetida', false);
END $function$;