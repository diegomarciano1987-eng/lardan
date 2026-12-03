-- 0458 (Daniel, 03/12/2026)
-- (b) trava: título manual a receber com o mesmo valor de uma cobrança Asaas aberta e sem título da mesma pessoa.
-- (f) busca por valor nas listas de títulos e de pagar/receber (a busca por nome já ignora acento via busca_casa).

CREATE OR REPLACE FUNCTION public.busca_valor_cents(_termo text)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN t ~ '^\d{1,3}(\.\d{3})+(,\d{1,2})?$' OR t ~ '^\d+(,\d{1,2})?$'
      THEN round(replace(replace(t, '.', ''), ',', '.')::numeric * 100)::bigint
    WHEN t ~ '^\d+\.\d{1,2}$' THEN round(t::numeric * 100)::bigint
  END
  FROM (SELECT btrim(regexp_replace(coalesce(_termo, ''), '^\s*R\$\s*', '', 'i')) AS t) x
$$;
REVOKE ALL ON FUNCTION public.busca_valor_cents(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.busca_valor_cents(text) TO authenticated, service_role;

DO $mig$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.fin_pagar_receber'::regproc);
  IF position('0458' IN d) = 0 THEN
    n := replace(d, $a$or public.busca_casa(coalesce(external_id,''), _search))$a$,
                    $a$or public.busca_casa(coalesce(external_id,''), _search)
           or (public.busca_valor_cents(_search) is not null and public.busca_valor_cents(_search) in (valor_cents, saldo_cents)) /* 0458 */)$a$);
    IF n = d THEN RAISE EXCEPTION '0458: busca de fin_pagar_receber não encontrada'; END IF;
    EXECUTE n;
  END IF;
  d := pg_get_functiondef('public.fin_titles_list'::regproc);
  IF position('0458' IN d) = 0 THEN
    n := replace(d, $a$or public.busca_casa(coalesce(p.display_name,''), _search) or public.busca_casa(coalesce(p.legal_name,''), _search))$a$,
                    $a$or public.busca_casa(coalesce(p.display_name,''), _search) or public.busca_casa(coalesce(p.legal_name,''), _search)
           or (public.busca_valor_cents(_search) is not null and (t.valor_cents = public.busca_valor_cents(_search)
               or exists (select 1 from financial_installments i where i.title_id = t.id and i.valor_cents = public.busca_valor_cents(_search)))) /* 0458 */)$a$);
    IF n = d THEN RAISE EXCEPTION '0458: busca de fin_titles_list não encontrada'; END IF;
    EXECUTE n;
  END IF;
END $mig$;

CREATE OR REPLACE FUNCTION public.fin_titulo_manual_asaas_guarda()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record;
BEGIN
  IF NEW.direction <> 'receivable' OR coalesce(NEW.origem, 'manual') <> 'manual' OR NEW.sistema_origem IS NOT NULL
     OR NEW.id_externo IS NOT NULL OR NEW.party_id IS NULL OR NEW.status = 'cancelado' THEN
    RETURN NEW;
  END IF;
  SELECT ch.external_id, ch.value_cents, ch.due_date INTO c
    FROM asaas_charges ch
    JOIN asaas_accounts ac ON ac.id = ch.account_id AND ac.environment = 'producao'
    LEFT JOIN asaas_customers cu ON cu.account_id = ch.account_id AND cu.external_id = ch.customer_external_id
   WHERE ch.external_status IN ('PENDING', 'OVERDUE') AND ch.title_id IS NULL AND ch.installment_id IS NULL
     AND ch.value_cents = NEW.valor_cents AND coalesce(ch.reconcile_status, '') <> 'ignorado'
     AND (ch.party_id = NEW.party_id OR cu.party_id = NEW.party_id)
     AND NOT EXISTS (SELECT 1 FROM asaas_charge_matches mm WHERE mm.charge_id = ch.id AND mm.status = 'confirmado')
   ORDER BY ch.due_date LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Esta pessoa já tem uma cobrança aberta no Asaas de R$ %, com vencimento em %, ainda sem título no Lardan. Vincule essa cobrança em vez de lançar outro título do mesmo valor.',
      translate(to_char(c.value_cents / 100.0, 'FM999,999,990.00'), ',.', '.,'), to_char(c.due_date, 'DD/MM/YYYY')
      USING errcode = 'P0001';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fin_titulo_manual_asaas_guarda() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS fin_titulo_manual_asaas_guarda ON public.financial_titles;
CREATE TRIGGER fin_titulo_manual_asaas_guarda BEFORE INSERT ON public.financial_titles
  FOR EACH ROW EXECUTE FUNCTION public.fin_titulo_manual_asaas_guarda();

-- 0457: política da tabela de uniões com auth.uid() avaliado uma vez por consulta
DROP POLICY IF EXISTS "Equipe de maletas vê uniões de remessa" ON public.remessa_unioes;
CREATE POLICY "Equipe de maletas vê uniões de remessa" ON public.remessa_unioes
  FOR SELECT TO authenticated USING ((SELECT public.can_manage_kits((SELECT auth.uid()))));