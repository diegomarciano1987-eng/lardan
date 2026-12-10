-- 0506 (Daniel, 10/12/2026) — Mês fechado trava só o que acontece DENTRO dele.
--  1. Dívida criada hoje a partir de fatura do Asaas emitida em mês fechado nasce no mês aberto
--     (vencimento original mantido) e o histórico guarda a emissão original.
--  2. Baixa continua valendo pela data do pagamento; título antigo de mês fechado não impede a baixa.
--  3. Mensagens da trava dizem QUAL data travou e QUAL título.

CREATE OR REPLACE FUNCTION public.fin_periodo_data_aberta(_data date, _ent uuid)
RETURNS date LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; n int := 0;
BEGIN
  IF _data IS NULL OR NOT public.fin_periodo_fechado(_data, _ent) THEN RETURN _data; END IF;
  WHILE public.fin_periodo_fechado(v, _ent) AND n < 36 LOOP
    v := (date_trunc('month', v) + interval '1 month')::date; n := n + 1;
  END LOOP;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION public.fin_periodo_nota(_data date, _ent uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE WHEN _data IS NOT NULL AND public.fin_periodo_fechado(_data, _ent)
    THEN ' · Emissão original ' || to_char(_data, 'DD/MM/YYYY') || ', criada em mês aberto porque ' || to_char(_data, 'MM/YYYY') || ' estava fechado.'
    ELSE '' END;
$$;

-- Registra no histórico do título a emissão original, uma vez só.
CREATE OR REPLACE FUNCTION public.fin_periodo_emissao_ajustada(_title uuid, _original date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t record;
BEGIN
  SELECT id, emissao, competencia, business_entity_id INTO t FROM financial_titles WHERE id = _title;
  IF t.id IS NULL OR _original IS NULL OR NOT public.fin_periodo_fechado(_original, t.business_entity_id) THEN RETURN; END IF;
  IF date_trunc('month', coalesce(t.competencia, t.emissao)) = date_trunc('month', _original) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM financial_title_events WHERE title_id = _title AND evento = 'emissao_mes_aberto') THEN RETURN; END IF;
  INSERT INTO financial_title_events (title_id, evento, motivo, payload, actor_id)
  VALUES (_title, 'emissao_mes_aberto',
          'Emissão original ' || to_char(_original, 'DD/MM/YYYY') || ', criada em mês aberto porque ' || to_char(_original, 'MM/YYYY') || ' estava fechado.',
          jsonb_build_object('emissao_original', _original, 'emissao_usada', t.emissao, 'competencia_usada', t.competencia), auth.uid());
END $$;

REVOKE ALL ON FUNCTION public.fin_periodo_data_aberta(date, uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.fin_periodo_nota(date, uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.fin_periodo_emissao_ajustada(uuid, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fin_periodo_data_aberta(date, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fin_periodo_nota(date, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fin_periodo_emissao_ajustada(uuid, date) TO service_role;

-- Quem é o título, para a mensagem.
CREATE OR REPLACE FUNCTION public.fin_periodo_rotulo(_numero text, _descricao text, _party uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT 'título ' || coalesce(nullif(_numero, ''), 'novo')
      || coalesce(' de ' || (SELECT display_name FROM parties WHERE id = _party), '')
      || coalesce(' (' || left(nullif(trim(_descricao), ''), 60) || ')', '');
$$;
REVOKE ALL ON FUNCTION public.fin_periodo_rotulo(text, text, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fin_periodo_guard_title()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare v_d date; v_qual text; v_oque text;
begin
  if tg_op = 'INSERT' then
    v_d := coalesce(new.competencia, new.emissao);
    if public.fin_periodo_fechado(v_d, new.business_entity_id) then
      v_qual := case when new.competencia is not null then 'competência' else 'emissão' end;
      raise exception 'Período fechado: % não aceita novos lançamentos. Travou a % (%) do %. Use uma data de mês aberto ou reabra o mês.',
        to_char(v_d,'MM/YYYY'), v_qual, to_char(v_d,'DD/MM/YYYY'),
        public.fin_periodo_rotulo(new.numero::text, new.descricao, new.party_id);
    end if;
  elsif (new.valor_cents, new.competencia, new.emissao, new.chart_account_id, new.cost_center_id, new.status, new.business_entity_id)
        is distinct from (old.valor_cents, old.competencia, old.emissao, old.chart_account_id, old.cost_center_id, old.status, old.business_entity_id) then
    if public.fin_periodo_fechado(coalesce(old.competencia, old.emissao), old.business_entity_id) then
      v_d := coalesce(old.competencia, old.emissao);
      v_qual := case when old.competencia is not null then 'competência' else 'emissão' end;
    elsif public.fin_periodo_fechado(coalesce(new.competencia, new.emissao), new.business_entity_id) then
      v_d := coalesce(new.competencia, new.emissao);
      v_qual := case when new.competencia is not null then 'nova competência' else 'nova emissão' end;
    end if;
    if v_d is not null then
      v_oque := case
        when new.status is distinct from old.status and new.status::text = 'cancelado' then 'cancelamento'
        when new.status is distinct from old.status then 'mudança de situação'
        when new.valor_cents is distinct from old.valor_cents then 'mudança de valor'
        when (new.chart_account_id, new.cost_center_id) is distinct from (old.chart_account_id, old.cost_center_id) then 'reclassificação'
        else 'mudança de data' end;
      raise exception 'Período fechado: alteração ou reclassificação bloqueada em %. O % tem % em %, mês fechado, e o que foi tentado é %. Reabra o mês para alterar.',
        to_char(v_d,'MM/YYYY'), public.fin_periodo_rotulo(old.numero::text, old.descricao, old.party_id), v_qual, to_char(v_d,'DD/MM/YYYY'), v_oque;
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fin_periodo_guard_installment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare t record; v_d date; v_qual text;
begin
  select business_entity_id, emissao, competencia, numero::text numero, descricao, party_id into t from public.financial_titles where id = new.title_id;
  if tg_op = 'INSERT' then
    v_d := coalesce(new.competencia, t.competencia, t.emissao);
    if public.fin_periodo_fechado(v_d, t.business_entity_id) then
      v_qual := case when new.competencia is not null then 'competência da parcela' when t.competencia is not null then 'competência do título' else 'emissão do título' end;
      raise exception 'Período fechado: % não aceita novas parcelas. Travou a % (%) do %.',
        to_char(v_d,'MM/YYYY'), v_qual, to_char(v_d,'DD/MM/YYYY'), public.fin_periodo_rotulo(t.numero, t.descricao, t.party_id);
    end if;
  elsif (new.valor_cents, new.competencia) is distinct from (old.valor_cents, old.competencia) then
    if public.fin_periodo_fechado(coalesce(old.competencia, t.competencia, t.emissao), t.business_entity_id) then
      v_d := coalesce(old.competencia, t.competencia, t.emissao);
    elsif public.fin_periodo_fechado(coalesce(new.competencia, t.competencia, t.emissao), t.business_entity_id) then
      v_d := coalesce(new.competencia, t.competencia, t.emissao);
    end if;
    if v_d is not null then
      raise exception 'Período fechado: alteração de parcela bloqueada. A parcela % do % tem competência em %, mês fechado (%). Reabra o mês para alterar.',
        new.numero, public.fin_periodo_rotulo(t.numero, t.descricao, t.party_id), to_char(v_d,'DD/MM/YYYY'), to_char(v_d,'MM/YYYY');
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.fin_periodo_guard_settlement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
begin
  if public.fin_periodo_fechado(new.data, null) then
    raise exception 'Período fechado: baixa com data em % bloqueada. Travou a data do pagamento (%)%. Use a data em que o dinheiro entrou, em mês aberto, ou reabra o mês.',
      to_char(new.data,'MM/YYYY'), to_char(new.data,'DD/MM/YYYY'), coalesce(' — ' || nullif(left(new.referencia, 80), ''), '');
  end if;
  return new;
end $function$;

-- As duas portas que criam a dívida a partir da fatura do Asaas passam a usar o mês aberto.
DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.asaas_cobranca_titulo_criar(uuid, text, boolean)'::regprocedure);
  n := replace(d, $a$'emissao', v_emis::text, 'competencia', v_emis::text,$a$,
                  $a$'emissao', public.fin_periodo_data_aberta(v_emis, v_emp)::text, 'competencia', public.fin_periodo_data_aberta(v_emis, v_emp)::text,$a$);
  IF n = d THEN RAISE EXCEPTION '0506: emissão não encontrada em asaas_cobranca_titulo_criar'; END IF; d := n;
  n := replace(d, $a$Motivo: ' || trim(_motivo),$a$, $a$Motivo: ' || trim(_motivo) || public.fin_periodo_nota(v_emis, v_emp),$a$);
  IF n = d THEN RAISE EXCEPTION '0506: observação não encontrada em asaas_cobranca_titulo_criar'; END IF; d := n;
  n := replace(d, $a$  PERFORM public.asaas_vincular_interno(c.id, v_tit, v_inst,$a$,
                  $a$  PERFORM public.fin_periodo_emissao_ajustada(v_tit, v_emis);
  PERFORM public.asaas_vincular_interno(c.id, v_tit, v_inst,$a$);
  IF n = d THEN RAISE EXCEPTION '0506: vínculo não encontrado em asaas_cobranca_titulo_criar'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.asaas_pago_outra_forma(uuid, uuid, date, bigint, text, text, text)'::regprocedure);
  n := replace(d, $a$'emissao', coalesce(v_ref, c.due_date)::text,'competencia', coalesce(v_ref, c.due_date)::text,$a$,
                  $a$'emissao', public.fin_periodo_data_aberta(coalesce(v_ref, c.due_date), v_emp)::text,'competencia', public.fin_periodo_data_aberta(coalesce(v_ref, c.due_date), v_emp)::text,$a$);
  IF n = d THEN RAISE EXCEPTION '0506: emissão não encontrada em asaas_pago_outra_forma'; END IF; d := n;
  n := replace(d, $a$criado na baixa "pago por outra forma" (0360)',$a$,
                  $a$criado na baixa "pago por outra forma" (0360)' || public.fin_periodo_nota(coalesce(v_ref, c.due_date), v_emp),$a$);
  IF n = d THEN RAISE EXCEPTION '0506: observação não encontrada em asaas_pago_outra_forma'; END IF; d := n;
  n := replace(d, $a$    PERFORM public.asaas_vincular_interno(c.id, v_tit, parcela,$a$,
                  $a$    PERFORM public.fin_periodo_emissao_ajustada(v_tit, coalesce(v_ref, c.due_date));
    PERFORM public.asaas_vincular_interno(c.id, v_tit, parcela,$a$);
  IF n = d THEN RAISE EXCEPTION '0506: vínculo não encontrado em asaas_pago_outra_forma'; END IF;
  EXECUTE n;
END $patch$;