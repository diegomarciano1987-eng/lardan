-- 0523 (Diego, 10/12/2026) — salvar a ficha da consultora depois da 0522.
-- Com a leitura por coluna, o "salvar" direto na tabela não consegue mais gravar os campos de repasse.
-- A gravação passa por esta rotina: mesmas permissões de antes (registry.manage + carteira da colaboradora),
-- e a trava consultant_finance_guard continua exigindo registry.finance.view para mudar dados de repasse.
CREATE OR REPLACE FUNCTION public.consultant_profile_salvar(_party uuid, _dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.consultant_profiles; d jsonb := coalesce(_dados, '{}'::jsonb);
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_capability(auth.uid(), 'registry.manage') THEN
    RAISE EXCEPTION 'Sem permissão para alterar o cadastro.' USING errcode = '42501';
  END IF;
  IF public.colab_restrita() AND NOT (_party = ANY (public.colab_party_ids()::uuid[])) THEN
    RAISE EXCEPTION 'Esta pessoa não está na sua carteira.' USING errcode = '42501';
  END IF;
  r := jsonb_populate_record(NULL::public.consultant_profiles, d);
  INSERT INTO public.consultant_profiles (party_id) VALUES (_party) ON CONFLICT (party_id) DO NOTHING;
  UPDATE public.consultant_profiles c SET
    origin             = CASE WHEN d ? 'origin'             THEN r.origin             ELSE c.origin END,
    joined_at          = CASE WHEN d ? 'joined_at'          THEN r.joined_at          ELSE c.joined_at END,
    region             = CASE WHEN d ? 'region'             THEN r.region             ELSE c.region END,
    wallet             = CASE WHEN d ? 'wallet'             THEN r.wallet             ELSE c.wallet END,
    level              = CASE WHEN d ? 'level'              THEN r.level              ELSE c.level END,
    goal_cents         = CASE WHEN d ? 'goal_cents'         THEN r.goal_cents         ELSE c.goal_cents END,
    cycle              = CASE WHEN d ? 'cycle'              THEN r.cycle              ELSE c.cycle END,
    sale_profile       = CASE WHEN d ? 'sale_profile'       THEN r.sale_profile       ELSE c.sale_profile END,
    experience         = CASE WHEN d ? 'experience'         THEN r.experience         ELSE c.experience END,
    audience           = CASE WHEN d ? 'audience'           THEN r.audience           ELSE c.audience END,
    availability       = CASE WHEN d ? 'availability'       THEN r.availability       ELSE c.availability END,
    block_reason       = CASE WHEN d ? 'block_reason'       THEN r.block_reason       ELSE c.block_reason END,
    pix_key_type       = CASE WHEN d ? 'pix_key_type'       THEN r.pix_key_type       ELSE c.pix_key_type END,
    pix_key            = CASE WHEN d ? 'pix_key'            THEN r.pix_key            ELSE c.pix_key END,
    pix_holder         = CASE WHEN d ? 'pix_holder'         THEN r.pix_holder         ELSE c.pix_holder END,
    pix_holder_doc     = CASE WHEN d ? 'pix_holder_doc'     THEN r.pix_holder_doc     ELSE c.pix_holder_doc END,
    bank_info          = CASE WHEN d ? 'bank_info'          THEN r.bank_info          ELSE c.bank_info END,
    credit_limit_cents = CASE WHEN d ? 'credit_limit_cents' THEN r.credit_limit_cents ELSE c.credit_limit_cents END,
    financial_status   = CASE WHEN d ? 'financial_status'   THEN r.financial_status   ELSE c.financial_status END,
    restricted_notes   = CASE WHEN d ? 'restricted_notes'   THEN r.restricted_notes   ELSE c.restricted_notes END
  WHERE c.party_id = _party;
  RETURN jsonb_build_object('ok', true);
END $$;
REVOKE ALL ON FUNCTION public.consultant_profile_salvar(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultant_profile_salvar(uuid, jsonb) TO authenticated;