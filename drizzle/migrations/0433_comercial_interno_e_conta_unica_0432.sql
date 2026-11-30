ALTER TABLE public.remessas ADD COLUMN IF NOT EXISTS comercial_interno boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.remessa_maleta_comercial_interno(_cycle uuid, _data_acerto date, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); c kit_cycles; r_old remessas; v_num int; v_nova uuid; res jsonb; v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF uid IS NULL OR NOT (public.can_manage_kits(uid) OR public.has_role(uid, 'master')) THEN
    RAISE EXCEPTION 'Sem permissão para mudar a remessa da maleta.' USING errcode = '42501'; END IF;
  IF length(btrim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Informe o motivo (mínimo 5 letras).'; END IF;
  IF _data_acerto IS NULL THEN RAISE EXCEPTION 'Escolha a data do acerto.'; END IF;
  IF _data_acerto < v_hoje THEN RAISE EXCEPTION 'A data do acerto não pode ser antes de hoje.'; END IF;
  SELECT * INTO c FROM kit_cycles WHERE id = _cycle FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Maleta não encontrada.'; END IF;
  SELECT * INTO r_old FROM remessas WHERE id = c.remessa_id;
  IF r_old.direta AND r_old.representante_party_id IS NULL THEN
    RAISE EXCEPTION 'Esta maleta já está sem representante (remessa %).', r_old.numero; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('remessa_numero'));
  SELECT coalesce(max(numero),0) + 1 INTO v_num FROM remessas;
  PERFORM set_config('lardan.maleta_direta', 'on', true);
  INSERT INTO remessas (numero, praca_id, representante_party_id, origin_location_id, data_emissao, data_acerto, status, observacoes,
                        created_by, tipo_envio, direta, responsavel_user_id, comercial_interno)
  VALUES (v_num, r_old.praca_id, NULL, r_old.origin_location_id, v_hoje, _data_acerto, 'montagem',
          'Comercial Interno (veio da remessa ' || coalesce(r_old.numero::text,'—') || ')', uid, coalesce(r_old.tipo_envio,'pessoal'), true, uid, true)
  RETURNING id INTO v_nova;
  PERFORM set_config('lardan.maleta_direta', '', true);
  res := public.remessa_maleta_mudar_remessa(_cycle, v_nova, _motivo);
  IF c.received_at IS NOT NULL THEN
    UPDATE kit_cycles SET due_at = ((_data_acerto + time '18:00') AT TIME ZONE 'America/Sao_Paulo'), updated_by = uid WHERE id = _cycle;
  END IF;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'maleta.comercial_interno', 'kit_cycles', _cycle::text,
          jsonb_build_object('remessa_antiga', r_old.numero, 'remessa_nova', v_num, 'remessa_nova_id', v_nova,
                             'data_acerto', _data_acerto, 'motivo', btrim(_motivo)));
  RETURN res || jsonb_build_object('remessa', v_num, 'data_acerto', _data_acerto);
END $$;
REVOKE ALL ON FUNCTION public.remessa_maleta_comercial_interno(uuid, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.remessa_maleta_comercial_interno(uuid, date, text) TO authenticated, service_role;

ALTER TABLE public.financial_accounts ADD COLUMN IF NOT EXISTS conta_principal_id uuid REFERENCES public.financial_accounts(id);
UPDATE public.financial_accounts SET conta_principal_id = '3a0a6557-8878-4cb0-aa8d-faec007a5277', is_active = false, updated_at = now()
 WHERE id = 'dd7abeca-5057-489c-97a6-d6edeec556f8';
UPDATE public.financial_accounts SET conta_principal_id = '5ac420ec-6702-403f-9c9f-a38a8b8003e1', is_active = false, updated_at = now()
 WHERE id = '2d6eac0b-4bc0-4a76-95e4-7b3beae65d3b';
INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
VALUES ('934884cf-48c0-42ed-bb8f-d0f6ec330d7f', 'fin.conta.agrupada', 'financial_accounts', 'dd7abeca-5057-489c-97a6-d6edeec556f8', '{"principal":"3a0a6557-8878-4cb0-aa8d-faec007a5277","motivo":"Diego 30/11: saldo único corrente + aplicação"}'),
       ('934884cf-48c0-42ed-bb8f-d0f6ec330d7f', 'fin.conta.agrupada', 'financial_accounts', '2d6eac0b-4bc0-4a76-95e4-7b3beae65d3b', '{"principal":"5ac420ec-6702-403f-9c9f-a38a8b8003e1","motivo":"Diego 30/11: saldo único corrente + aplicação"}');

CREATE OR REPLACE FUNCTION public.fin_varredura_automatica(_historico text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(_historico, '') ~* '((aplica[cç][aã]o|resgate).*(conta ?max|autom|fdo))|(cancelamento aplica[cç][aã]o conta ?max)'
$$;

CREATE OR REPLACE FUNCTION public.fin_varredura_linha_trg() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status = 'pendente' AND public.fin_varredura_automatica(NEW.historico)
     AND EXISTS (SELECT 1 FROM financial_accounts a WHERE a.conta_principal_id = NEW.financial_account_id) THEN
    NEW.status := 'ignorada';
    NEW.flag_reason := 'Saldo único: aplicação/resgate automático do banco (informativo, sem transferência)';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS a_fin_varredura_linha ON public.financial_statement_lines;
CREATE TRIGGER a_fin_varredura_linha BEFORE INSERT ON public.financial_statement_lines
  FOR EACH ROW EXECUTE FUNCTION public.fin_varredura_linha_trg();

UPDATE public.financial_statement_lines l SET status = 'ignorada',
       flag_reason = 'Saldo único: aplicação/resgate automático do banco (informativo, sem transferência)', updated_at = now()
 WHERE l.status = 'pendente' AND public.fin_varredura_automatica(l.historico)
   AND EXISTS (SELECT 1 FROM financial_accounts a WHERE a.conta_principal_id = l.financial_account_id);

CREATE OR REPLACE FUNCTION public.fin_accounts_overview()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
declare r jsonb; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not has_capability(auth.uid(),'finance.bank.view') then raise exception 'Sem permissão'; end if;
  select coalesce(jsonb_agg(x order by x->>'nome'), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'id', a.id, 'nome', a.nome, 'kind', a.kind, 'banco', a.banco, 'is_active', a.is_active,
      'saldo_cents', case when a.conta_principal_id is not null then 0 else
          fin_saldo_conta(a.id, v_hoje) + coalesce((select sum(fin_saldo_conta(f.id, v_hoje)) from financial_accounts f where f.conta_principal_id = a.id),0) end,
      'previsto_futuro_cents', case when a.conta_principal_id is not null then 0 else
          coalesce((select sum(m.valor_cents) from financial_account_movements m join financial_accounts f on f.id = m.financial_account_id
                     where (f.id = a.id or f.conta_principal_id = a.id) and m.data > v_hoje),0) end,
      'data_corte', v_hoje,
      'ultimo_movimento', (select max(m.data)::text from financial_account_movements m
                            where m.financial_account_id = a.id and m.data <= v_hoje),
      'agrupada_em', a.conta_principal_id,
      'agrupada_em_nome', (select p.nome from financial_accounts p where p.id = a.conta_principal_id),
      'saldo_proprio_cents', fin_saldo_conta(a.id, v_hoje),
      'composicao', case when exists (select 1 from financial_accounts f where f.conta_principal_id = a.id) then
         (select jsonb_build_object('corrente_cents', fin_saldo_conta(a.id, v_hoje) + v.s,
                                    'aplicado_cents', coalesce((select sum(fin_saldo_conta(f.id, v_hoje)) from financial_accounts f where f.conta_principal_id = a.id),0) - v.s)
            from (select coalesce(sum(l.valor_cents),0) s from financial_statement_lines l
                   where l.financial_account_id = a.id and l.status = 'ignorada' and l.data <= v_hoje
                     and l.flag_reason like 'Saldo único:%') v) end
    ) as x
    from financial_accounts a where not a.is_homologacao and a.excluida_em is null
  ) s;
  return r;
end $function$;