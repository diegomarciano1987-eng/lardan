-- 0448 — Cheques: só a conciliação lança dinheiro no banco (Daniel, 02/12/2026).
-- Caso S/N-6 (JUV. PEÇAS, R$ 5.000): a liberação do depósito foi conciliada em 03/11 na baixa do título 2026-022365 e,
-- depois, marcar "Compensado" na carteira criou OUTRA entrada de R$ 5.000 no Sicoob (sem título, sem extrato).
-- Sicoob ficou R$ 8.941,20 no Cloud x R$ 3.941,20 no banco.
--
-- Agora:
--   1) marcar "Depositado" ou "Compensado" na carteira NUNCA cria entrada no banco. O dinheiro entra pela conciliação
--      do extrato na baixa do título; quando essa baixa acontece, o cheque depositado ligado ao título vira
--      "Compensado" sozinho;
--   2) compensar à mão só quando o título ligado já está quitado (pela conciliação), ou, para cheque antigo sem título,
--      com motivo. Não existe mais caminho que lance o mesmo dinheiro duas vezes;
--   3) "Desfazer compensação" e "Desfazer depósito", com motivo e auditoria. Se a compensação antiga tinha lançado
--      dinheiro, o desfazer faz o ESTORNO (lançamento contrário na mesma data e conta), sem apagar nada;
--   4) alertas: depositado há mais de 3 dias úteis sem compensar; em mãos com "bom para" vencido;
--   5) correção do S/N-6: estorno só da entrada duplicada. O título 2026-022365 continua quitado, a conciliação não
--      muda e a DRE não muda (entrada avulsa nunca entrou na DRE).
-- Nada é apagado. Roda duas vezes sem erro.

ALTER TABLE public.fin_cheques ADD COLUMN IF NOT EXISTS installment_id uuid REFERENCES public.financial_installments(id);
CREATE INDEX IF NOT EXISTS fin_cheques_installment_idx ON public.fin_cheques (installment_id) WHERE installment_id IS NOT NULL;

-- Dias úteis (seg–sex) entre duas datas, sem contar o primeiro dia.
CREATE OR REPLACE FUNCTION public.fin_dias_uteis_entre(_de date, _ate date)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(count(*), 0)::int FROM generate_series(_de + 1, _ate, interval '1 day') d WHERE extract(isodow FROM d) < 6
$$;

-- Movimento avulso que uma compensação ANTIGA lançou (antes da 0448), ainda sem estorno.
CREATE OR REPLACE FUNCTION public.fin_cheque_entrada_avulsa(_cheque uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT m.id FROM fin_cheques c
    JOIN financial_account_movements m ON m.financial_account_id = c.deposito_account_id
   WHERE c.id = _cheque AND m.settlement_id IS NULL AND m.transfer_id IS NULL AND m.kind = 'entrada'
     AND m.valor_cents = c.valor_cents AND m.descricao = 'Cheque compensado nº ' || c.numero || ' · ' || c.emitente_nome
     AND NOT EXISTS (SELECT 1 FROM financial_account_movements e
                      WHERE e.financial_account_id = m.financial_account_id AND e.settlement_id IS NULL AND e.transfer_id IS NULL
                        AND e.valor_cents = -m.valor_cents AND e.descricao LIKE 'Estorno da entrada do cheque nº ' || c.numero || ' %')
   ORDER BY m.created_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.fin_cheque_entrada_avulsa(uuid) FROM PUBLIC, anon, authenticated;

-- ─────────────── mudar status: nenhum status lança dinheiro ───────────────
CREATE OR REPLACE FUNCTION public.fin_cheque_mudar(_id uuid, _para text, _payload jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare c fin_cheques%rowtype; ok boolean; v_data date; v_inst uuid; v_conta uuid;
begin
  if not has_capability(auth.uid(),'finance.bank.manage') then raise exception 'Sem permissão para movimentar cheques'; end if;
  select * into c from fin_cheques where id = _id for update;
  if not found then raise exception 'Cheque não encontrado'; end if;
  ok := (c.status,_para) in (('em_maos','repassado'),('em_maos','depositado'),('em_maos','devolvido'),('em_maos','cancelado'),
        ('depositado','compensado'),('depositado','devolvido'),('repassado','devolvido'),('devolvido','em_maos'));
  if not ok then raise exception 'Mudança não permitida: de % para %', c.status, _para; end if;
  if _para = 'repassado' and nullif(_payload->>'party_id','') is null and coalesce(trim(_payload->>'nome'),'') = '' then
    raise exception 'Informe para quem o cheque foi passado'; end if;
  if _para = 'depositado' and nullif(_payload->>'account_id','') is null then raise exception 'Informe a conta do depósito'; end if;
  if _para in ('devolvido','cancelado') and coalesce(trim(_payload->>'motivo'),'') = '' then raise exception 'Informe o motivo'; end if;
  -- 0448: ligar à parcela que o cheque paga (opcional aqui; obrigatório para compensar à mão com título)
  v_inst := coalesce(nullif(_payload->>'installment_id','')::uuid, c.installment_id);
  if _para = 'compensado' then
    v_data := coalesce(nullif(_payload->>'data','')::date, (now() at time zone 'America/Sao_Paulo')::date);
    v_conta := coalesce(nullif(_payload->>'account_id','')::uuid, c.deposito_account_id);
    if v_conta is null then raise exception 'Informe a conta onde o cheque compensou'; end if;
    -- 0448: compensar NÃO lança dinheiro. O dinheiro entra pela conciliação do extrato na baixa do título.
    if v_inst is not null then
      if public.fin_installment_saldo(v_inst) > 0 then
        raise exception 'O título deste cheque ainda está em aberto. Concilie a liberação do depósito na Mesa, na baixa do título: o cheque vira Compensado sozinho.';
      end if;
    elsif coalesce(trim(_payload->>'motivo'),'') = '' then
      raise exception 'Cheque sem título: informe o título que ele pagou ou, se for cheque antigo, o motivo. Compensar não lança dinheiro no banco.';
    end if;
    _payload := _payload || jsonb_build_object('data', v_data, 'account_id', v_conta, 'sem_lancamento', true);
  end if;
  update fin_cheques set status = _para, updated_at = now(), installment_id = v_inst,
    repassado_para_party_id = case when _para='repassado' then nullif(_payload->>'party_id','')::uuid else repassado_para_party_id end,
    repassado_para_nome = case when _para='repassado' then nullif(trim(_payload->>'nome'),'') else repassado_para_nome end,
    deposito_account_id = case when _para in ('depositado','compensado') then coalesce(nullif(_payload->>'account_id','')::uuid, deposito_account_id) else deposito_account_id end
  where id = _id;
  insert into fin_cheque_eventos (cheque_id,de,para,motivo,detalhe,created_by)
    values (_id,c.status,_para,nullif(trim(_payload->>'motivo'),''),_payload,auth.uid());
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
    values (auth.uid(),'cheque.'||_para,'fin_cheques',_id::text,jsonb_build_object('de',c.status,'para',_para,'detalhe',_payload));
end $function$;

-- ─────────────── desfazer compensação / depósito ───────────────
CREATE OR REPLACE FUNCTION public.fin_cheque_desfazer(_id uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); c fin_cheques; m financial_account_movements; ev jsonb; sid uuid; para text; est uuid; rev uuid;
BEGIN
  IF NOT public.has_capability(uid, 'finance.bank.manage') THEN RAISE EXCEPTION 'Sem permissão para movimentar cheques'; END IF;
  IF coalesce(btrim(_motivo), '') = '' THEN RAISE EXCEPTION 'Informe o motivo'; END IF;
  SELECT * INTO c FROM fin_cheques WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cheque não encontrado'; END IF;
  IF c.status = 'compensado' THEN
    para := 'depositado';
    -- compensação antiga que lançou dinheiro sozinha?
    SELECT e.detalhe INTO ev FROM fin_cheque_eventos e WHERE e.cheque_id = c.id AND e.para = 'compensado' ORDER BY e.created_at DESC LIMIT 1;
    sid := nullif(ev #>> '{baixa,settlement_id}', '')::uuid;
    IF sid IS NULL THEN sid := nullif(ev #>> '{baixa,id}', '')::uuid; END IF;
    IF sid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM financial_settlements WHERE reversed_of = sid) THEN
      rev := public.fin_settlement_reverse(sid, 'Desfazer compensação do cheque nº ' || c.numero || ': ' || btrim(_motivo));
    ELSE
      SELECT * INTO m FROM financial_account_movements WHERE id = public.fin_cheque_entrada_avulsa(c.id);
      IF m.id IS NOT NULL THEN
        INSERT INTO financial_account_movements (financial_account_id, kind, data, valor_cents, descricao, created_by)
        VALUES (m.financial_account_id, 'ajuste', m.data, -m.valor_cents,
                'Estorno da entrada do cheque nº ' || c.numero || ' (compensação desfeita): ' || btrim(_motivo), uid)
        RETURNING id INTO est;
      END IF;
    END IF;
  ELSIF c.status = 'depositado' THEN
    para := 'em_maos';
  ELSE
    RAISE EXCEPTION 'Só dá para desfazer cheque Compensado (volta a Depositado) ou Depositado (volta a Em mãos).';
  END IF;
  UPDATE fin_cheques SET status = para, updated_at = now(),
         deposito_account_id = CASE WHEN para = 'em_maos' THEN NULL ELSE deposito_account_id END
   WHERE id = _id;
  INSERT INTO fin_cheque_eventos (cheque_id, de, para, motivo, detalhe, created_by)
  VALUES (_id, c.status, para, btrim(_motivo), jsonb_build_object('desfeito', true, 'estorno_movimento', est, 'estorno_baixa', rev), uid);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, CASE WHEN c.status = 'compensado' THEN 'cheque.desfazer_compensacao' ELSE 'cheque.desfazer_deposito' END, 'fin_cheques', _id::text,
          jsonb_build_object('de', c.status, 'para', para, 'motivo', btrim(_motivo), 'estorno_movimento', est, 'estorno_baixa', rev,
                             'valor_cents', c.valor_cents, 'numero', c.numero));
  RETURN jsonb_build_object('status', para, 'estorno_movimento', est, 'estorno_baixa', rev);
END $$;
REVOKE ALL ON FUNCTION public.fin_cheque_desfazer(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fin_cheque_desfazer(uuid, text) TO authenticated;

-- ─────────────── a conciliação compensa o cheque sozinha ───────────────
-- Quando uma baixa (não estorno) quita a parcela ligada a um cheque DEPOSITADO, o cheque vira Compensado.
CREATE OR REPLACE FUNCTION public.fin_cheque_compensa_pela_baixa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s financial_settlements; q record;
BEGIN
  SELECT * INTO s FROM financial_settlements WHERE id = NEW.settlement_id;
  IF s.id IS NULL OR coalesce(s.is_reversal, false) OR s.direction <> 'receivable' THEN RETURN NEW; END IF;
  IF public.fin_installment_saldo(NEW.installment_id) > 0 THEN RETURN NEW; END IF;
  FOR q IN SELECT * FROM fin_cheques WHERE installment_id = NEW.installment_id AND status = 'depositado' FOR UPDATE LOOP
    UPDATE fin_cheques SET status = 'compensado', updated_at = now(),
           deposito_account_id = coalesce(deposito_account_id, s.financial_account_id) WHERE id = q.id;
    INSERT INTO fin_cheque_eventos (cheque_id, de, para, motivo, detalhe, created_by)
    VALUES (q.id, 'depositado', 'compensado', 'Compensado pela conciliação (baixa do título)',
            jsonb_build_object('automatico', true, 'settlement_id', s.id, 'data', s.data, 'account_id', s.financial_account_id, 'sem_lancamento', true),
            auth.uid());
    INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (auth.uid(), 'cheque.compensado', 'fin_cheques', q.id::text,
            jsonb_build_object('de', 'depositado', 'para', 'compensado', 'automatico', true, 'settlement_id', s.id));
  END LOOP;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_fin_cheque_compensa_pela_baixa ON public.financial_allocations;
CREATE TRIGGER zz_fin_cheque_compensa_pela_baixa AFTER INSERT ON public.financial_allocations
  FOR EACH ROW EXECUTE FUNCTION public.fin_cheque_compensa_pela_baixa();

-- ─────────────── carteira: título, alertas e o que dá para desfazer ───────────────
CREATE OR REPLACE FUNCTION public.fin_cheques_lista(_status text DEFAULT NULL::text, _q text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not has_capability(auth.uid(),'finance.bank.view') then raise exception 'Sem permissão'; end if;
  return jsonb_build_object(
    'resumo', (select coalesce(jsonb_object_agg(status, jsonb_build_object('qtd',n,'total_cents',t)),'{}'::jsonb)
               from (select status, count(*) n, sum(valor_cents) t from fin_cheques group by status) s),
    'alertas', jsonb_build_object(
      'deposito_parado', (select count(*) from fin_cheques c where c.status = 'depositado' and public.fin_dias_uteis_entre(
                            coalesce((select max((e.created_at at time zone 'America/Sao_Paulo')::date) from fin_cheque_eventos e where e.cheque_id = c.id and e.para = 'depositado'), c.bom_para), hoje) > 3),
      'bom_para_vencido', (select count(*) from fin_cheques c where c.status = 'em_maos' and c.bom_para < hoje),
      'entrada_duplicada', (select count(*) from fin_cheques c where c.status = 'compensado' and public.fin_cheque_entrada_avulsa(c.id) is not null)),
    'linhas', (select coalesce(jsonb_agg(x order by x->>'bom_para'),'[]'::jsonb) from (
      select jsonb_build_object('id',c.id,'numero',c.numero,'banco',c.banco,'agencia',c.agencia,'conta',c.conta,
        'emitente_nome',c.emitente_nome,
        'emitente_doc', case when c.emitente_doc is null then null else '•••'||right(c.emitente_doc,4) end,
        'recebido_de', coalesce(p1.display_name,p1.legal_name),
        'valor_cents',c.valor_cents,'bom_para',c.bom_para,'recebido_em',c.recebido_em,'status',c.status,
        'repassado_para', coalesce(p2.display_name,p2.legal_name,c.repassado_para_nome),
        'conta_deposito', a.nome, 'observacao', c.observacao,
        'installment_id', c.installment_id, 'titulo', t.numero,
        'titulo_quitado', case when c.installment_id is null then null else public.fin_installment_saldo(c.installment_id) <= 0 end,
        'alerta', case
            when c.status = 'compensado' and public.fin_cheque_entrada_avulsa(c.id) is not null
              then 'A compensação lançou uma entrada sem título no banco. Se o depósito já foi conciliado no título, desfaça a compensação para estornar a duplicidade.'
            when c.status = 'depositado' and public.fin_dias_uteis_entre(dep.em, hoje) > 3
              then 'Depositado há ' || public.fin_dias_uteis_entre(dep.em, hoje) || ' dias úteis e ainda sem liberação no extrato.'
            when c.status = 'em_maos' and c.bom_para < hoje then 'Bom para vencido em ' || to_char(c.bom_para, 'DD/MM') || ': deposite ou repasse.'
          end,
        'pode_desfazer', c.status in ('compensado','depositado'),
        'eventos',(select coalesce(jsonb_agg(jsonb_build_object('de',e.de,'para',e.para,'motivo',e.motivo,'quando',e.created_at) order by e.created_at),'[]') from fin_cheque_eventos e where e.cheque_id=c.id)) x
      from fin_cheques c
      left join parties p1 on p1.id=c.recebido_de_party_id
      left join parties p2 on p2.id=c.repassado_para_party_id
      left join financial_accounts a on a.id=c.deposito_account_id
      left join financial_installments fi on fi.id = c.installment_id
      left join financial_titles t on t.id = fi.title_id
      left join lateral (select coalesce(max((e.created_at at time zone 'America/Sao_Paulo')::date), c.bom_para) em
                           from fin_cheque_eventos e where e.cheque_id = c.id and e.para = 'depositado') dep on true
      where (_status is null or c.status=_status)
        and (_q is null or public.busca_casa(c.numero, _q) or public.busca_casa(c.emitente_nome, _q) or public.busca_casa(coalesce(p2.display_name,c.repassado_para_nome,''), _q))
      limit 500) q));
end $function$;

-- ─────────────── ligar a compensação antiga à baixa do título (estorna só a entrada duplicada) ───────────────
-- Para cheque COMPENSADO cuja compensação antiga lançou entrada avulsa, quando o mesmo dinheiro já entrou pela
-- conciliação na baixa do título: lançamento contrário da entrada avulsa (mesma data e conta), o cheque fica
-- Compensado e ligado à parcela. Título, conciliação e DRE não mudam.
CREATE OR REPLACE FUNCTION public.fin_cheque_ligar_baixa_nucleo(_cheque uuid, _installment uuid, _motivo text, _ator uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c fin_cheques; mov uuid; m financial_account_movements; est uuid; tit text;
BEGIN
  IF coalesce(btrim(_motivo), '') = '' THEN RAISE EXCEPTION 'Informe o motivo'; END IF;
  SELECT * INTO c FROM fin_cheques WHERE id = _cheque FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cheque não encontrado'; END IF;
  IF c.status <> 'compensado' THEN RAISE EXCEPTION 'Só para cheque Compensado.'; END IF;
  mov := public.fin_cheque_entrada_avulsa(c.id);
  IF mov IS NULL THEN RAISE EXCEPTION 'Este cheque não tem entrada avulsa a estornar (já foi corrigido ou entrou pela baixa do título).'; END IF;
  SELECT * INTO m FROM financial_account_movements WHERE id = mov;
  IF public.fin_installment_saldo(_installment) > 0 THEN RAISE EXCEPTION 'O título ainda está em aberto: a entrada do cheque é o único dinheiro dele. Não estorne.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM financial_allocations al JOIN financial_settlements s ON s.id = al.settlement_id
                  WHERE al.installment_id = _installment AND NOT coalesce(s.is_reversal, false)
                    AND NOT EXISTS (SELECT 1 FROM financial_settlements r WHERE r.reversed_of = s.id)
                    AND s.financial_account_id = m.financial_account_id AND al.valor_cents = c.valor_cents) THEN
    RAISE EXCEPTION 'O título não foi baixado com o valor do cheque na mesma conta do depósito. Confira antes de estornar.';
  END IF;
  SELECT t.numero INTO tit FROM financial_installments i JOIN financial_titles t ON t.id = i.title_id WHERE i.id = _installment;
  INSERT INTO financial_account_movements (financial_account_id, kind, data, valor_cents, descricao, created_by)
  VALUES (m.financial_account_id, 'ajuste', m.data, -m.valor_cents,
          'Estorno da entrada do cheque nº ' || c.numero || ' (duplicada): o dinheiro entrou pela conciliação na baixa do título ' || coalesce(tit, ''), _ator)
  RETURNING id INTO est;
  UPDATE fin_cheques SET installment_id = _installment, updated_at = now() WHERE id = c.id;
  INSERT INTO fin_cheque_eventos (cheque_id, de, para, motivo, detalhe, created_by)
  VALUES (c.id, 'compensado', 'compensado', btrim(_motivo),
          jsonb_build_object('estorno_de', mov, 'estorno', est, 'titulo', tit, 'installment_id', _installment), _ator);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (_ator, 'cheque.estorno_entrada_duplicada', 'fin_cheques', c.id::text,
          jsonb_build_object('numero', c.numero, 'valor_cents', c.valor_cents, 'movimento_estornado', mov, 'estorno', est,
                             'titulo', tit, 'motivo', btrim(_motivo)));
  RETURN jsonb_build_object('estorno', est, 'movimento_estornado', mov, 'titulo', tit, 'data', m.data, 'valor_cents', c.valor_cents);
END $$;
REVOKE ALL ON FUNCTION public.fin_cheque_ligar_baixa_nucleo(uuid, uuid, text, uuid) FROM PUBLIC, anon, authenticated;

-- Para a equipe: informa o número do título que o cheque pagou.
CREATE OR REPLACE FUNCTION public.fin_cheque_ligar_baixa(_cheque uuid, _titulo text, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE inst uuid; v uuid;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'finance.bank.manage') THEN RAISE EXCEPTION 'Sem permissão para movimentar cheques'; END IF;
  SELECT valor_cents INTO v FROM fin_cheques WHERE id = _cheque;
  SELECT i.id INTO inst FROM financial_titles t JOIN financial_installments i ON i.title_id = t.id
   WHERE t.numero = btrim(_titulo) AND t.status <> 'cancelado' AND public.fin_installment_saldo(i.id) <= 0
   ORDER BY i.numero LIMIT 1;
  IF inst IS NULL THEN RAISE EXCEPTION 'Título % não encontrado ou ainda em aberto.', btrim(_titulo); END IF;
  RETURN public.fin_cheque_ligar_baixa_nucleo(_cheque, inst, _motivo, auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.fin_cheque_ligar_baixa(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fin_cheque_ligar_baixa(uuid, text, text) TO authenticated;

-- ─────────────── correção do S/N-6 (02/12/2026) ───────────────
-- Só age se encontrar exatamente o caso descrito; senão avisa e não faz nada (a equipe usa a carteira de cheques).
DO $fix$
DECLARE n int; ch uuid; inst uuid; r jsonb;
BEGIN
  SELECT count(*) INTO n FROM fin_cheques WHERE numero = 'S/N-6' AND valor_cents = 500000 AND status = 'compensado';
  IF n <> 1 THEN RAISE NOTICE '0448: cheque S/N-6 compensado de R$ 5.000 não encontrado (ou mais de um): nada feito'; RETURN; END IF;
  SELECT id INTO ch FROM fin_cheques WHERE numero = 'S/N-6' AND valor_cents = 500000 AND status = 'compensado';
  IF public.fin_cheque_entrada_avulsa(ch) IS NULL THEN RAISE NOTICE '0448: S/N-6 já corrigido: nada feito'; RETURN; END IF;
  SELECT i.id INTO inst FROM financial_titles t JOIN financial_installments i ON i.title_id = t.id
   WHERE t.numero = '2026-022365' AND t.status <> 'cancelado' AND public.fin_installment_saldo(i.id) <= 0 ORDER BY i.numero LIMIT 1;
  IF inst IS NULL THEN RAISE NOTICE '0448: título 2026-022365 não está quitado: nada feito'; RETURN; END IF;
  r := public.fin_cheque_ligar_baixa_nucleo(ch, inst,
         'Estorno da entrada duplicada pedido pelo Daniel (02/12): o depósito foi conciliado em 03/11 na baixa do título 2026-022365', NULL);
  RAISE NOTICE '0448: S/N-6 corrigido: %', r;
END $fix$;