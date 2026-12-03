-- 0459 (Daniel, 03/12/2026) — (c) cobranças Asaas visíveis na ficha da consultora (somente leitura).
CREATE OR REPLACE FUNCTION public.consultora_cobrancas_asaas(_party uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ps uuid[]; r jsonb;
BEGIN
  IF NOT (public.cob_pode(auth.uid()) OR public.has_capability(auth.uid(), 'registry.finance.view')) THEN
    RAISE EXCEPTION 'Sem acesso ao financeiro desta pessoa.' USING errcode = '42501';
  END IF;
  ps := coalesce(public.party_e_unificadas(_party), ARRAY[]::uuid[]) || _party;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.aberta DESC, x.vencimento DESC NULLS LAST, x.external_id), '[]'::jsonb) INTO r
  FROM (
    SELECT c.id, c.external_id, c.value_cents AS valor_cents, c.due_date AS vencimento, c.payment_date AS pago_em,
           c.external_status AS status, c.billing_type AS forma, c.invoice_url,
           t.id AS title_id, t.numero AS titulo, t.status::text AS titulo_status, coalesce(c.installment_id, NULL) AS installment_id,
           c.external_status IN ('PENDING', 'OVERDUE') AS aberta,
           EXISTS (SELECT 1 FROM asaas_charge_intents i WHERE i.acordo_simulacao_id IS NOT NULL
                     AND (i.charge_id = c.id OR (i.account_id = c.account_id AND i.external_id = c.external_id))) AS acordo
      FROM asaas_charges c
      JOIN asaas_accounts ac ON ac.id = c.account_id AND ac.environment = 'producao'
      LEFT JOIN asaas_customers cu ON cu.account_id = c.account_id AND cu.external_id = c.customer_external_id
      LEFT JOIN financial_installments fi ON fi.id = c.installment_id
      LEFT JOIN financial_titles t ON t.id = coalesce(c.title_id, fi.title_id)
     WHERE (c.party_id = ANY (ps) OR cu.party_id = ANY (ps) OR t.party_id = ANY (ps))
       AND coalesce(c.external_status, '') <> 'DELETED'
     ORDER BY (c.external_status IN ('PENDING', 'OVERDUE')) DESC, c.due_date DESC NULLS LAST
     LIMIT 200) x;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.consultora_cobrancas_asaas(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultora_cobrancas_asaas(uuid) TO authenticated, service_role;