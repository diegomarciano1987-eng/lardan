-- 0436 — Captação: maleta confirmada pela equipe conclui a candidatura (maleta que só existe no SmallData ou em cadastro duplicado).

CREATE TABLE public.crm_lead_maleta_vinculos (
  lead_id uuid PRIMARY KEY REFERENCES public.leads(id) ON DELETE CASCADE,
  party_id uuid NOT NULL REFERENCES public.parties(id),
  cycle_id uuid REFERENCES public.kit_cycles(id),
  referencia text NOT NULL CHECK (length(btrim(referencia)) BETWEEN 3 AND 120),
  motivo text NOT NULL CHECK (length(btrim(motivo)) >= 10),
  lote text,
  criado_por uuid,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX crm_lead_maleta_vinculos_party_idx ON public.crm_lead_maleta_vinculos (party_id);
CREATE INDEX crm_lead_maleta_vinculos_cycle_idx ON public.crm_lead_maleta_vinculos (cycle_id);
GRANT ALL ON public.crm_lead_maleta_vinculos TO service_role;
ALTER TABLE public.crm_lead_maleta_vinculos ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.crm_lead_maleta_vinculos IS 'Somente servidor: sem políticas de propósito. Escrita por crm_lead_maleta_vincular/desvincular; leitura por crm_lead_maleta.';

CREATE OR REPLACE FUNCTION public.crm_lead_maleta(_l leads)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(
    (SELECT jsonb_build_object('cycle_id', kc.id, 'maleta', k.code, 'situacao', kc.status, 'em', kc.created_at, 'party_id', kc.consultora_party_id)
       FROM public.kit_cycles kc JOIN public.kits k ON k.id = kc.kit_id
      WHERE kc.status::text <> 'cancelada'
        AND (kc.consultora_party_id = _l.party_id
             OR (_l.party_id IS NULL AND nullif(_l.cpf_digits, '') IS NOT NULL
                 AND kc.consultora_party_id IN (SELECT p.id FROM public.parties p WHERE p.doc_digits = _l.cpf_digits)))
      ORDER BY kc.created_at
      LIMIT 1),
    (SELECT jsonb_build_object('cycle_id', v.cycle_id, 'maleta', v.referencia,
                               'situacao', coalesce((SELECT kc.status::text FROM public.kit_cycles kc WHERE kc.id = v.cycle_id), 'confirmada'),
                               'em', v.criado_em, 'party_id', v.party_id, 'vinculo', 'equipe')
       FROM public.crm_lead_maleta_vinculos v WHERE v.lead_id = _l.id))
$function$;

CREATE OR REPLACE FUNCTION public.crm_lead_maleta_vincular_interno(_lead uuid, _party uuid, _cycle uuid, _referencia text, _motivo text, _ator uuid, _lote text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE l leads; v_ref text := nullif(btrim(coalesce(_referencia, '')), ''); v_motivo text := btrim(coalesce(_motivo, ''));
        v_nome text; v_cod text; v_mal text;
BEGIN
  SELECT * INTO l FROM leads WHERE id = _lead FOR UPDATE;
  IF l.id IS NULL THEN RAISE EXCEPTION 'Candidatura não encontrada.'; END IF;
  IF length(v_motivo) < 10 THEN RAISE EXCEPTION 'Escreva como a maleta foi conferida (pelo menos 10 letras).'; END IF;
  IF public.crm_lead_maleta(l) IS NOT NULL THEN RAISE EXCEPTION 'Esta candidatura já está concluída com maleta.'; END IF;
  SELECT p.display_name, p.code INTO v_nome, v_cod FROM parties p
   WHERE p.id = _party AND EXISTS (SELECT 1 FROM consultant_profiles c WHERE c.party_id = p.id);
  IF v_nome IS NULL THEN RAISE EXCEPTION 'O cadastro escolhido não é de consultora.'; END IF;
  IF EXISTS (SELECT 1 FROM party_unificacoes u WHERE u.duplicada_id = _party) THEN
    RAISE EXCEPTION 'Este cadastro foi unido a outro: escolha o cadastro que ficou.';
  END IF;
  IF _cycle IS NOT NULL THEN
    SELECT k.code INTO v_mal FROM kit_cycles kc JOIN kits k ON k.id = kc.kit_id
     WHERE kc.id = _cycle AND kc.consultora_party_id = _party AND kc.status::text <> 'cancelada';
    IF v_mal IS NULL THEN RAISE EXCEPTION 'A maleta informada não é desta consultora ou está cancelada.'; END IF;
    v_ref := v_mal;
  END IF;
  IF v_ref IS NULL OR length(v_ref) < 3 THEN RAISE EXCEPTION 'Informe onde a maleta está registrada.'; END IF;
  INSERT INTO crm_lead_maleta_vinculos (lead_id, party_id, cycle_id, referencia, motivo, lote, criado_por)
  VALUES (_lead, _party, _cycle, left(v_ref, 120), left(v_motivo, 500), _lote, _ator);
  PERFORM public.crm_log(_lead, 'conversao', 'Concluída: maleta confirmada pela equipe',
    v_ref || ' · cadastro [Cód. ' || coalesce(v_cod, '—') || '] ' || v_nome || ' · ' || left(v_motivo, 300),
    jsonb_build_object('party_id', _party, 'cycle_id', _cycle, 'referencia', v_ref, 'lote', _lote), _ator);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (_ator, 'captacao.maleta_vinculada', 'leads', _lead::text,
          jsonb_build_object('party_id', _party, 'cycle_id', _cycle, 'referencia', v_ref, 'motivo', v_motivo, 'lote', _lote));
  RETURN jsonb_build_object('lead', _lead, 'party_id', _party, 'referencia', v_ref);
END $f$;
REVOKE ALL ON FUNCTION public.crm_lead_maleta_vincular_interno(uuid, uuid, uuid, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_lead_maleta_vincular_interno(uuid, uuid, uuid, text, text, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.crm_lead_maleta_vincular(_lead uuid, _party uuid, _cycle uuid, _referencia text, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  PERFORM public.crm_require('candidaturas.edit');
  RETURN public.crm_lead_maleta_vincular_interno(_lead, _party, _cycle, _referencia, _motivo, auth.uid(), NULL);
END $f$;

CREATE OR REPLACE FUNCTION public.crm_lead_maleta_desvincular(_lead uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v crm_lead_maleta_vinculos; v_motivo text := btrim(coalesce(_motivo, ''));
BEGIN
  PERFORM public.crm_require('candidaturas.edit');
  IF length(v_motivo) < 10 THEN RAISE EXCEPTION 'Escreva o motivo (pelo menos 10 letras).'; END IF;
  DELETE FROM crm_lead_maleta_vinculos WHERE lead_id = _lead RETURNING * INTO v;
  IF v.lead_id IS NULL THEN RAISE EXCEPTION 'Esta candidatura não tem maleta confirmada pela equipe.'; END IF;
  PERFORM public.crm_log(_lead, 'conversao', 'Maleta confirmada pela equipe foi desfeita', left(v_motivo, 300),
    jsonb_build_object('party_id', v.party_id, 'referencia', v.referencia), auth.uid());
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'captacao.maleta_desvinculada', 'leads', _lead::text, jsonb_build_object('antes', to_jsonb(v), 'motivo', v_motivo));
  RETURN jsonb_build_object('lead', _lead, 'desfeito', true);
END $f$;
REVOKE ALL ON FUNCTION public.crm_lead_maleta_vincular(uuid, uuid, uuid, text, text), public.crm_lead_maleta_desvincular(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_lead_maleta_vincular(uuid, uuid, uuid, text, text), public.crm_lead_maleta_desvincular(uuid, text) TO authenticated, service_role;