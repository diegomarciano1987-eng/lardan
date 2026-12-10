-- 0507 (Diego, 10/12/2026) — Acerto: "Cartão de crédito" na maquininha no lugar do link de cartão do Asaas.
--  O representante leva a maquininha: informa só o valor passado e as parcelas. Nada entra como dinheiro recebido:
--  o valor fica RESERVADO no acerto (como o cheque em custódia) até o financeiro conciliar com o extrato da Rede.
--  A conciliação da parcela libera a reserva; estorno da conciliação devolve a reserva.

CREATE TABLE public.acerto_cartoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  installment_id uuid NOT NULL REFERENCES public.financial_installments(id),
  cycle_id uuid NOT NULL,
  party_id uuid,
  valor_cents bigint NOT NULL CHECK (valor_cents > 0),
  parcelas int NOT NULL CHECK (parcelas BETWEEN 1 AND 12),
  comprovante text,
  observacao text,
  conciliado_cents bigint NOT NULL DEFAULT 0 CHECK (conciliado_cents >= 0),
  status text NOT NULL DEFAULT 'a_conciliar' CHECK (status IN ('a_conciliar', 'conciliado', 'cancelado')),
  chave uuid NOT NULL UNIQUE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelado_por uuid, cancelado_em timestamptz, cancelado_motivo text,
  CHECK (conciliado_cents <= valor_cents)
);
CREATE INDEX acerto_cartoes_installment_idx ON public.acerto_cartoes (installment_id);
REVOKE ALL ON public.acerto_cartoes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.acerto_cartoes TO service_role;
ALTER TABLE public.acerto_cartoes ENABLE ROW LEVEL SECURITY;

-- Quanto de cada conciliação abateu de cada cartão (para devolver no estorno). Só inserção.
CREATE TABLE public.acerto_cartao_baixas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cartao_id uuid NOT NULL REFERENCES public.acerto_cartoes(id),
  settlement_id uuid NOT NULL,
  valor_cents bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX acerto_cartao_baixas_cartao_idx ON public.acerto_cartao_baixas (cartao_id);
CREATE INDEX acerto_cartao_baixas_settlement_idx ON public.acerto_cartao_baixas (settlement_id);
REVOKE ALL ON public.acerto_cartao_baixas FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.acerto_cartao_baixas TO service_role;
ALTER TABLE public.acerto_cartao_baixas ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.acerto_cartao_reservado(_inst uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(sum(valor_cents - conciliado_cents), 0)::bigint FROM public.acerto_cartoes WHERE installment_id = _inst AND status = 'a_conciliar';
$$;

-- Tudo que já está lançado e ainda não baixou: cheques em custódia + cartão na maquininha a conciliar.
CREATE OR REPLACE FUNCTION public.acerto_reservado(_inst uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT (coalesce((SELECT sum(valor_cents) FROM public.fin_cheques WHERE installment_id = _inst AND status IN ('em_maos', 'depositado')), 0)
        + public.acerto_cartao_reservado(_inst))::bigint;
$$;

CREATE OR REPLACE FUNCTION public.acerto_cartao_registrar(_installment uuid, _valor_cents bigint, _parcelas int, _chave uuid, _payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); c uuid; i financial_installments; t financial_titles; ja acerto_cartoes; livre bigint; v_id uuid; aviso boolean;
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  c := public.acerto_parcela(_installment);
  SELECT * INTO i FROM financial_installments WHERE id = _installment FOR UPDATE;
  IF _chave IS NULL THEN RAISE EXCEPTION 'Identificação do lançamento ausente.'; END IF;
  SELECT * INTO ja FROM acerto_cartoes WHERE chave = _chave;
  IF ja.id IS NOT NULL THEN
    IF ja.installment_id <> _installment OR ja.valor_cents <> _valor_cents OR ja.parcelas <> _parcelas THEN RAISE EXCEPTION 'Esta identificação já foi usada em outro lançamento.'; END IF;
    RETURN jsonb_build_object('id', ja.id, 'repetido', true, 'falta_cents', greatest(public.fin_installment_saldo(_installment) - public.acerto_reservado(_installment), 0));
  END IF;
  IF coalesce(_valor_cents, 0) <= 0 THEN RAISE EXCEPTION 'Digite o valor passado na maquininha.'; END IF;
  IF _parcelas IS NULL OR _parcelas < 1 OR _parcelas > 12 THEN RAISE EXCEPTION 'Cartão: de 1 a 12 parcelas.'; END IF;
  livre := public.fin_installment_saldo(_installment) - public.acerto_reservado(_installment);
  IF _valor_cents > livre THEN RAISE EXCEPTION 'O valor do cartão passa do que falta lançar no acerto (%).', replace(to_char(greatest(livre, 0) / 100.0, 'FM999999990.00'), '.', ','); END IF;
  SELECT * INTO t FROM financial_titles WHERE id = i.title_id;
  INSERT INTO acerto_cartoes (installment_id, cycle_id, party_id, valor_cents, parcelas, comprovante, observacao, chave, created_by)
  VALUES (_installment, c, t.party_id, _valor_cents, _parcelas, nullif(btrim(_payload->>'comprovante'), ''), nullif(btrim(_payload->>'observacao'), ''), _chave, uid) RETURNING id INTO v_id;
  INSERT INTO financial_title_events (title_id, evento, motivo, payload, actor_id)
  VALUES (i.title_id, 'cartao_maquininha', 'Cartão de crédito passado na maquininha no acerto; aguarda conciliação com o extrato',
    jsonb_build_object('installment_id', _installment, 'cartao_id', v_id, 'valor_cents', _valor_cents, 'parcelas', _parcelas, 'comprovante', nullif(btrim(_payload->>'comprovante'), '')), uid);
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (uid, 'acerto.cartao_maquininha', 'acerto_cartoes', v_id::text,
    jsonb_build_object('installment_id', _installment, 'cycle_id', c, 'valor_cents', _valor_cents, 'parcelas', _parcelas));
  aviso := EXISTS (SELECT 1 FROM asaas_charges ch WHERE ch.installment_id = _installment AND ch.external_status IN ('PENDING', 'OVERDUE'));
  IF aviso THEN INSERT INTO cob_tarefas (party_id, titulo, vence_em, autor_id, installment_ids, origem)
    VALUES (t.party_id, 'Cancelar o link do Asaas: acerto recebido no cartão (maquininha)', hoje, uid, ARRAY[_installment], 'manual'); END IF;
  RETURN jsonb_build_object('id', v_id, 'repetido', false, 'aviso_asaas', aviso, 'falta_cents', greatest(livre - _valor_cents, 0));
END $$;

CREATE OR REPLACE FUNCTION public.acerto_cartao_cancelar(_id uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE k acerto_cartoes; c uuid;
BEGIN
  SELECT * INTO k FROM acerto_cartoes WHERE id = _id FOR UPDATE;
  IF k.id IS NULL THEN RAISE EXCEPTION 'Lançamento de cartão não encontrado.'; END IF;
  c := public.acerto_parcela(k.installment_id);
  IF coalesce(btrim(_motivo), '') = '' THEN RAISE EXCEPTION 'Informe o motivo.'; END IF;
  IF k.status <> 'a_conciliar' OR k.conciliado_cents > 0 THEN RAISE EXCEPTION 'Este cartão já foi conciliado (inteiro ou em parte) e não pode ser retirado.'; END IF;
  UPDATE acerto_cartoes SET status = 'cancelado', cancelado_por = auth.uid(), cancelado_em = now(), cancelado_motivo = btrim(_motivo) WHERE id = _id;
  INSERT INTO financial_title_events (title_id, evento, motivo, payload, actor_id)
  SELECT i.title_id, 'cartao_maquininha_retirado', btrim(_motivo), jsonb_build_object('installment_id', i.id, 'cartao_id', k.id, 'valor_cents', k.valor_cents, 'parcelas', k.parcelas), auth.uid()
    FROM financial_installments i WHERE i.id = k.installment_id;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'acerto.cartao_maquininha_retirado', 'acerto_cartoes', _id::text,
    jsonb_build_object('installment_id', k.installment_id, 'cycle_id', c, 'valor_cents', k.valor_cents, 'motivo', btrim(_motivo)));
  RETURN jsonb_build_object('id', _id, 'falta_cents', greatest(public.fin_installment_saldo(k.installment_id) - public.acerto_reservado(k.installment_id), 0));
END $$;

-- Conciliação do extrato que baixa a parcela do acerto libera a reserva do cartão (mais antigo primeiro).
CREATE OR REPLACE FUNCTION public.acerto_cartao_conciliar_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE al record; k record; resto bigint; usa bigint;
BEGIN
  IF NEW.settlement_id IS NULL THEN RETURN NEW; END IF;
  FOR al IN SELECT a.installment_id, a.valor_cents FROM financial_allocations a JOIN financial_settlements s ON s.id = a.settlement_id
             WHERE a.settlement_id = NEW.settlement_id AND s.direction = 'receivable' AND NOT coalesce(s.is_reversal, false)
               AND EXISTS (SELECT 1 FROM acerto_cartoes q WHERE q.installment_id = a.installment_id AND q.status = 'a_conciliar') LOOP
    -- a mesma baixa já compensou um cheque desta parcela: não é o cartão
    IF EXISTS (SELECT 1 FROM fin_cheque_eventos e JOIN fin_cheques q ON q.id = e.cheque_id
                WHERE q.installment_id = al.installment_id AND e.detalhe->>'settlement_id' = NEW.settlement_id::text) THEN CONTINUE; END IF;
    resto := al.valor_cents;
    FOR k IN SELECT * FROM acerto_cartoes WHERE installment_id = al.installment_id AND status = 'a_conciliar' ORDER BY created_at, id FOR UPDATE LOOP
      EXIT WHEN resto <= 0;
      usa := least(resto, k.valor_cents - k.conciliado_cents);
      CONTINUE WHEN usa <= 0;
      UPDATE acerto_cartoes SET conciliado_cents = conciliado_cents + usa, status = CASE WHEN conciliado_cents + usa >= valor_cents THEN 'conciliado' ELSE 'a_conciliar' END WHERE id = k.id;
      INSERT INTO acerto_cartao_baixas (cartao_id, settlement_id, valor_cents) VALUES (k.id, NEW.settlement_id, usa);
      INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'acerto.cartao_maquininha_conciliado', 'acerto_cartoes', k.id::text,
        jsonb_build_object('settlement_id', NEW.settlement_id, 'valor_cents', usa));
      resto := resto - usa;
    END LOOP;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_acerto_cartao_conciliar AFTER INSERT ON public.financial_reconciliations
  FOR EACH ROW EXECUTE FUNCTION public.acerto_cartao_conciliar_trg();

-- Estorno da conciliação devolve a reserva do cartão.
CREATE OR REPLACE FUNCTION public.acerto_cartao_estorno_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s financial_settlements; b record;
BEGIN
  SELECT * INTO s FROM financial_settlements WHERE id = NEW.settlement_id;
  IF s.id IS NULL OR NOT coalesce(s.is_reversal, false) OR s.reversed_of IS NULL THEN RETURN NEW; END IF;
  FOR b IN SELECT x.cartao_id, sum(x.valor_cents) v FROM acerto_cartao_baixas x JOIN acerto_cartoes q ON q.id = x.cartao_id
            WHERE x.settlement_id = s.reversed_of AND q.installment_id = NEW.installment_id GROUP BY x.cartao_id HAVING sum(x.valor_cents) > 0 LOOP
    UPDATE acerto_cartoes SET conciliado_cents = greatest(conciliado_cents - b.v, 0), status = CASE WHEN status = 'cancelado' THEN status ELSE 'a_conciliar' END WHERE id = b.cartao_id;
    INSERT INTO acerto_cartao_baixas (cartao_id, settlement_id, valor_cents) VALUES (b.cartao_id, s.reversed_of, -b.v);
    INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload) VALUES (auth.uid(), 'acerto.cartao_maquininha_conciliacao_estornada', 'acerto_cartoes', b.cartao_id::text,
      jsonb_build_object('settlement_id', s.reversed_of, 'estorno_id', s.id, 'valor_cents', b.v));
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER zzz_acerto_cartao_estorno AFTER INSERT ON public.financial_allocations
  FOR EACH ROW EXECUTE FUNCTION public.acerto_cartao_estorno_trg();

REVOKE ALL ON FUNCTION public.acerto_cartao_reservado(uuid), public.acerto_reservado(uuid), public.acerto_cartao_conciliar_trg(), public.acerto_cartao_estorno_trg() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acerto_cartao_reservado(uuid), public.acerto_reservado(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.acerto_cartao_registrar(uuid, bigint, int, uuid, jsonb), public.acerto_cartao_cancelar(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_cartao_registrar(uuid, bigint, int, uuid, jsonb), public.acerto_cartao_cancelar(uuid, text) TO authenticated, service_role;

-- As contas que descontavam só o cheque em custódia passam a descontar também o cartão a conciliar.
DO $patch$
DECLARE d text; n text; r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.asaas_saldo_cobravel(uuid)', $a$coalesce((SELECT sum(valor_cents) FROM public.fin_cheques WHERE installment_id=_inst AND status IN ('em_maos','depositado')),0)$a$, $a$public.acerto_reservado(_inst)$a$),
    ('public.acerto_cheque_registrar(uuid, jsonb)', $a$coalesce((SELECT sum(q.valor_cents) FROM fin_cheques q WHERE q.installment_id = _installment AND q.status IN ('em_maos', 'depositado')), 0)$a$, $a$public.acerto_reservado(_installment)$a$),
    ('public.acerto_cheque_registrar(uuid, jsonb)', $a$(já descontados os cheques em custódia)$a$, $a$(já descontados os cheques em custódia e o cartão a conciliar)$a$),
    ('public.acerto_parte_registrar(uuid, text, bigint, uuid, jsonb)', $a$coalesce((SELECT sum(valor_cents) FROM fin_cheques WHERE installment_id=_installment AND status IN ('em_maos','depositado')),0)$a$, $a$public.acerto_reservado(_installment)$a$),
    ('public.acerto_pagamento_saldos(uuid)', $a$'pix_cents',greatest(saldo-custodia,0)$a$, $a$'cartao_cents',public.acerto_cartao_reservado(_installment),'pix_cents',greatest(saldo-custodia-public.acerto_cartao_reservado(_installment),0)$a$),
    ('public.acerto_forma_recebimento(uuid, uuid, bigint)', $a$    WHEN EXISTS (SELECT 1 FROM fin_cheques q WHERE q.installment_id = _installment AND q.status IN ('compensado', 'depositado')$a$,
       $a$    WHEN EXISTS (SELECT 1 FROM acerto_cartao_baixas b JOIN acerto_cartoes k ON k.id = b.cartao_id WHERE b.settlement_id = s.id AND k.installment_id = _installment GROUP BY b.cartao_id HAVING sum(b.valor_cents) > 0) THEN 'cartao'
    WHEN EXISTS (SELECT 1 FROM fin_cheques q WHERE q.installment_id = _installment AND q.status IN ('compensado', 'depositado')$a$),
    ('public.acerto_conferido(uuid)', $a$ORDER BY q.created_at) FROM fin_cheques q WHERE q.installment_id = inst), '[]'::jsonb));$a$,
       $a$ORDER BY q.created_at) FROM fin_cheques q WHERE q.installment_id = inst), '[]'::jsonb),
 'cartoes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', k.id, 'valor_cents', k.valor_cents, 'parcelas', k.parcelas, 'conciliado_cents', k.conciliado_cents, 'situacao', k.status, 'comprovante', k.comprovante, 'em', k.created_at,
   'por', (SELECT display_name FROM parties WHERE id = (SELECT party_id FROM profiles WHERE id = k.created_by))) ORDER BY k.created_at) FROM acerto_cartoes k WHERE k.installment_id = inst AND k.status <> 'cancelado'), '[]'::jsonb));$a$)
  ) v(fn, de, para) LOOP
    d := pg_get_functiondef(r.fn::regprocedure);
    n := replace(d, r.de, r.para);
    IF n = d THEN RAISE EXCEPTION '0507: trecho não encontrado em %', r.fn; END IF;
    EXECUTE n;
  END LOOP;
  FOR r IN SELECT p.oid FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'asaas_cobranca_preparar_nucleo' LOOP
    d := pg_get_functiondef(r.oid);
    n := replace(d, $a$coalesce((SELECT sum(valor_cents) FROM public.fin_cheques WHERE installment_id=i.id AND status IN ('em_maos','depositado')),0)$a$, $a$public.acerto_reservado(i.id)$a$);
    IF n = d THEN RAISE EXCEPTION '0507: custódia não encontrada em asaas_cobranca_preparar_nucleo'; END IF;
    n := replace(n, $a$o restante está reservado em cheque ou já foi recebido.$a$, $a$o restante está reservado em cheque ou cartão, ou já foi recebido.$a$);
    EXECUTE n;
  END LOOP;
END $patch$;