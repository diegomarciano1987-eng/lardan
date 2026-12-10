-- 0522 (Diego, 10/12/2026) — três apontamentos de segurança.
-- 1) Dados de repasse da consultora (PIX, conta, limite, situação financeira, observações restritas):
--    leitura direta da tabela deixa de existir para essas colunas; quem pode ver recebe por get_party_full.
-- 2) Toda escrita no acerto exige a sessão com o código do autenticador quando a conta tem autenticador.
-- 3) O registro "candidatura.reprovada_representante" só nasce pela rotina oficial; ninguém o insere direto.

-- 1) Permissão por coluna em consultant_profiles. COLUNA NOVA precisa de GRANT SELECT próprio.
REVOKE SELECT ON public.consultant_profiles FROM authenticated;
GRANT SELECT (party_id, origin, joined_at, representative_party_id, sponsor_party_id, region, wallet, level,
              goal_cents, cycle, sale_profile, experience, audience, availability, block_reason,
              created_at, updated_at, referral_code, sponsor_set_at, sponsor_origin, praca_id)
  ON public.consultant_profiles TO authenticated;

-- 2) Segundo fator conferido no banco.
CREATE OR REPLACE FUNCTION public.access_segundo_fator_sessao_ok()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE tem boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN true; END IF;
  IF coalesce(auth.jwt()->>'aal','') = 'aal2' THEN RETURN true; END IF;
  IF to_regclass('auth.mfa_factors') IS NULL THEN RETURN true; END IF;
  EXECUTE 'SELECT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = $1 AND f.status::text = ''verified'')' INTO tem USING auth.uid();
  RETURN NOT coalesce(tem, false);
END $$;
REVOKE ALL ON FUNCTION public.access_segundo_fator_sessao_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.access_segundo_fator_sessao_ok() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.acerto_pode(_cycle uuid, _escrever boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (NOT _escrever OR public.access_segundo_fator_sessao_ok()) AND (
 (public.has_capability(auth.uid(), 'kit.manage') AND public.kit_cycle_in_scope(_cycle))
 OR EXISTS (SELECT 1 FROM kit_cycles c JOIN consultant_profiles cp ON cp.party_id = c.consultora_party_id WHERE c.id = _cycle AND cp.representative_party_id IS NOT NULL AND public.rep_portal_pode(cp.representative_party_id))
 OR (NOT _escrever AND (public.has_capability(auth.uid(), 'kit.view.all') OR public.cob_pode(auth.uid())) AND public.kit_cycle_in_scope(_cycle)))
$function$;

-- 3) Histórico: a marca da reprovação pelo representante não pode ser inserida direto.
DROP POLICY IF EXISTS audit_insert ON public.audit_logs;
CREATE POLICY audit_insert ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (actor_id = (SELECT auth.uid()) AND action <> 'candidatura.reprovada_representante');