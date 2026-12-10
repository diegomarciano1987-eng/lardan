-- 0502 (Diego, 10/12/2026): REMARCAR PEÇA. No fim do acerto, peça que voltou no bip pode ficar com a consultora:
-- não é venda, não volta para a Lardan e entra na maleta nova dela como peça "remarcada" (pelo mesmo preço da etiqueta).
-- Sem maleta nova na hora, fica guardada e entra sozinha na próxima maleta dela.

ALTER TABLE public.kit_movements DROP CONSTRAINT IF EXISTS kit_movements_entrega_via_check;
ALTER TABLE public.kit_movements ADD CONSTRAINT kit_movements_entrega_via_check
  CHECK (entrega_via IS NULL OR entrega_via IN ('representante', 'retirada', 'correios', 'extra', 'remarcada'));

CREATE TABLE public.kit_remarcacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origem_cycle_id uuid NOT NULL REFERENCES public.kit_cycles(id),
  pre_baixa_id uuid NOT NULL REFERENCES public.kit_pre_baixas(id),
  consultora_party_id uuid NOT NULL REFERENCES public.parties(id),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id),
  quantidade integer NOT NULL CHECK (quantidade > 0),
  preco_cents integer NOT NULL CHECK (preco_cents >= 0),
  status text NOT NULL DEFAULT 'aguardando_maleta' CHECK (status IN ('aguardando_maleta', 'na_maleta', 'cancelada')),
  destino_cycle_id uuid REFERENCES public.kit_cycles(id),
  movement_id uuid REFERENCES public.kit_movements(id),
  lote uuid NOT NULL,
  observacao text,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  aplicada_em timestamptz,
  cancelada_em timestamptz,
  cancelada_por uuid,
  cancelada_motivo text,
  ultimo_erro text
);
CREATE INDEX kit_remarcacoes_pre_baixa_idx ON public.kit_remarcacoes (pre_baixa_id);
CREATE INDEX kit_remarcacoes_origem_idx ON public.kit_remarcacoes (origem_cycle_id);
CREATE INDEX kit_remarcacoes_destino_idx ON public.kit_remarcacoes (destino_cycle_id) WHERE destino_cycle_id IS NOT NULL;
CREATE INDEX kit_remarcacoes_espera_idx ON public.kit_remarcacoes (consultora_party_id) WHERE status = 'aguardando_maleta';
CREATE INDEX kit_remarcacoes_variant_idx ON public.kit_remarcacoes (variant_id);
CREATE INDEX kit_remarcacoes_movement_idx ON public.kit_remarcacoes (movement_id) WHERE movement_id IS NOT NULL;
GRANT ALL ON public.kit_remarcacoes TO service_role;
ALTER TABLE public.kit_remarcacoes ENABLE ROW LEVEL SECURITY;
-- sem políticas: leitura e escrita só pelas rotinas abaixo

-- quantas peças de uma pré-baixa ficaram com a consultora (remarcadas): a conferência conta como lidas
CREATE OR REPLACE FUNCTION public.remarcadas_qtd(_pre_baixa uuid, _variant uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce(sum(r.quantidade), 0)::int FROM kit_remarcacoes r
   WHERE r.pre_baixa_id = _pre_baixa AND r.variant_id = _variant AND r.status <> 'cancelada'
$function$;

-- maleta em que as remarcadas da consultora entram: a mais nova dela que aceita peça extra e não é do acerto de origem
CREATE OR REPLACE FUNCTION public.remarcacao_destino(_consultora uuid, _fora uuid[])
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT c.id FROM kit_cycles c
   WHERE c.consultora_party_id = _consultora AND c.status IN ('conferida', 'expedida', 'transito', 'recebida', 'operacao')
     AND NOT (c.id = ANY (coalesce(_fora, ARRAY[]::uuid[])))
     AND NOT EXISTS (SELECT 1 FROM kit_pre_baixas pb WHERE pb.cycle_id = c.id AND pb.status <> 'aberta')
   ORDER BY c.created_at DESC LIMIT 1
$function$;

-- põe as remarcadas que estão aguardando dentro da maleta de destino (mesmo caminho da peça extra, forma "remarcada")
CREATE OR REPLACE FUNCTION public.remarcacao_aplicar(_consultora uuid, _destino uuid, _ator uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c kit_cycles; g record; r record; loc uuid; mov uuid; transfer uuid; n int; idx int; total int := 0; soma int;
  destinatario uuid; itens jsonb;
BEGIN
  SELECT * INTO c FROM kit_cycles WHERE id = _destino FOR UPDATE;
  IF c.id IS NULL OR c.consultora_party_id IS DISTINCT FROM _consultora
     OR c.status NOT IN ('conferida', 'expedida', 'transito', 'recebida', 'operacao') THEN RETURN 0; END IF;
  IF EXISTS (SELECT 1 FROM kit_pre_baixas pb WHERE pb.cycle_id = _destino AND pb.status <> 'aberta') THEN RETURN 0; END IF;
  loc := public.kit_location_ensure(c.kit_id);
  destinatario := coalesce(c.custodian_party_id, c.consultora_party_id);
  -- um lançamento por maleta de origem (o depósito de origem é o da maleta antiga, para onde a conferência devolve)
  FOR g IN
    SELECT r0.origem_cycle_id, oc.origin_location_id AS origem, ok.code AS maleta
      FROM kit_remarcacoes r0 JOIN kit_cycles oc ON oc.id = r0.origem_cycle_id JOIN kits ok ON ok.id = oc.kit_id
     WHERE r0.consultora_party_id = _consultora AND r0.status = 'aguardando_maleta' AND r0.origem_cycle_id <> _destino
     GROUP BY 1, 2, 3
  LOOP
    IF g.origem IS NULL THEN CONTINUE; END IF;
    SELECT jsonb_agg(jsonb_build_object('variant_id', x.variant_id, 'quantity', x.q) ORDER BY x.variant_id) INTO itens
      FROM (SELECT variant_id, sum(quantidade)::int q FROM kit_remarcacoes
             WHERE consultora_party_id = _consultora AND status = 'aguardando_maleta' AND origem_cycle_id = g.origem_cycle_id GROUP BY 1) x;
    transfer := NULL;
    IF c.status NOT IN ('conferida', 'expedida') THEN
      SELECT coalesce(max(seq), 0) + 1 INTO n FROM kit_transfers WHERE cycle_id = _destino;
      INSERT INTO kit_transfers (cycle_id, seq, status, from_party_id, to_party_id, from_location_id, to_location_id, shipped_at, note, created_by, updated_by)
      VALUES (_destino, n, 'transito', NULL, destinatario, g.origem, loc, now(), 'Peças remarcadas da maleta ' || g.maleta, _ator, _ator)
      RETURNING id INTO transfer;
    END IF;
    mov := public.kit_movement_open(_destino, 'acrescimo', 'pendente', NULL, destinatario, g.origem, loc, transfer, _ator,
      'Peças remarcadas: ficaram com a consultora no acerto da maleta ' || g.maleta, NULL,
      public.kit_idem_hash('acrescimo', _destino, g.origem, loc, NULL, destinatario, itens));
    UPDATE kit_movements SET entrega_via = 'remarcada' WHERE id = mov;
    PERFORM set_config('lardan.kit_stock', 'on', true);
    PERFORM set_config('lardan.stock_unblock', 'on', true);
    idx := 0; soma := 0;
    FOR r IN SELECT variant_id, sum(quantidade)::int q, max(preco_cents) preco FROM kit_remarcacoes
              WHERE consultora_party_id = _consultora AND status = 'aguardando_maleta' AND origem_cycle_id = g.origem_cycle_id
              GROUP BY 1 ORDER BY 1 LOOP
      idx := idx + 1;
      INSERT INTO kit_movement_items (movement_id, variant_id, quantity, unit_reference_cents, reason)
      VALUES (mov, r.variant_id, r.q, r.preco, 'remarcada');
      PERFORM public.register_stock_movement('transferencia'::stock_move_kind, r.variant_id, r.q, g.origem, loc, 'transferencia', NULL,
        'maleta:' || _destino::text, 'Peça remarcada (ficou com a consultora)', 'maleta-acr:' || mov::text || ':' || idx::text, NULL);
      INSERT INTO kit_balances (cycle_id, variant_id, qty_incoming) VALUES (_destino, r.variant_id, r.q)
      ON CONFLICT (cycle_id, variant_id) DO UPDATE SET qty_incoming = kit_balances.qty_incoming + excluded.qty_incoming, updated_at = now();
      soma := soma + r.q;
    END LOOP;
    PERFORM set_config('lardan.kit_stock', 'off', true);
    PERFORM set_config('lardan.stock_unblock', 'off', true);
    INSERT INTO kit_events (cycle_id, kind, actor_user_id, payload)
    VALUES (_destino, 'maleta.acrescimo', _ator, jsonb_build_object('movimento', mov, 'transferencia', transfer, 'itens', idx, 'quantidade', soma,
            'origem', g.origem, 'via', 'remarcada', 'maleta_origem', g.maleta, 'status_maleta', c.status));
    PERFORM public.kit_acrescimo_auto_receber(mov);
    UPDATE kit_remarcacoes SET status = 'na_maleta', destino_cycle_id = _destino, movement_id = mov, aplicada_em = now(), ultimo_erro = NULL
     WHERE consultora_party_id = _consultora AND status = 'aguardando_maleta' AND origem_cycle_id = g.origem_cycle_id;
    INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (_ator, 'maleta.remarcada.entrou', 'kit_cycles', _destino::text,
            jsonb_build_object('origem_cycle_id', g.origem_cycle_id, 'maleta_origem', g.maleta, 'movimento', mov, 'pecas', soma, 'itens', itens));
    total := total + soma;
  END LOOP;
  RETURN total;
END $function$;

-- Tela do acerto: o que pode ser remarcado e o que já foi
CREATE OR REPLACE FUNCTION public.acerto_remarcadas(_cycle uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; cons uuid; v_disp jsonb; v_feitas jsonb; destino uuid;
BEGIN
  IF NOT public.acerto_pode(_cycle, false) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT consultora_party_id INTO cons FROM kit_cycles WHERE id = _cycle;
  SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id', q.variant_id, 'produto', pr.name, 'variante', v.label,
           'referencia', public.peca_referencia_etiqueta(v.reference_code, pr.reference_code), 'barcode', v.barcode, 'sku', v.sku,
           'preco_cents', q.preco, 'disponivel', q.livre) ORDER BY pr.name, v.label), '[]'::jsonb) INTO v_disp
    FROM (SELECT i.variant_id, max(i.preco_cents) preco,
                 sum(greatest(coalesce(i.qtd_devolvida_campo, i.qtd_enviada - i.qtd_vendida) - public.remarcadas_qtd(p.id, i.variant_id), 0))::int livre
            FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id
           WHERE p.cycle_id = ANY (ids) AND p.status = 'fechada' GROUP BY 1) q
    JOIN product_variants v ON v.id = q.variant_id JOIN products pr ON pr.id = v.product_id WHERE q.livre > 0;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'variant_id', r.variant_id, 'produto', pr.name, 'variante', v.label,
           'referencia', public.peca_referencia_etiqueta(v.reference_code, pr.reference_code), 'quantidade', r.quantidade, 'preco_cents', r.preco_cents,
           'status', r.status, 'maleta_destino', dk.code, 'destino_cycle_id', r.destino_cycle_id, 'quando', r.created_at,
           'por', (SELECT full_name FROM profiles WHERE id = r.criado_por)) ORDER BY r.created_at, pr.name), '[]'::jsonb) INTO v_feitas
    FROM kit_remarcacoes r JOIN product_variants v ON v.id = r.variant_id JOIN products pr ON pr.id = v.product_id
    LEFT JOIN kit_cycles dc ON dc.id = r.destino_cycle_id LEFT JOIN kits dk ON dk.id = dc.kit_id
   WHERE r.origem_cycle_id = ANY (ids) AND r.status <> 'cancelada';
  destino := public.remarcacao_destino(cons, ids);
  RETURN jsonb_build_object('disponiveis', v_disp, 'remarcadas', v_feitas,
    'fechado', NOT EXISTS (SELECT 1 FROM unnest(ids) cc LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = cc WHERE pb.id IS NULL OR pb.status = 'aberta'),
    'maleta_nova', (SELECT jsonb_build_object('cycle_id', c.id, 'maleta', k.code, 'status', c.status) FROM kit_cycles c JOIN kits k ON k.id = c.kit_id WHERE c.id = destino));
END $function$;

-- Remarcar: peças que voltaram no bip e ficam com a consultora. Só depois do acerto fechado.
CREATE OR REPLACE FUNCTION public.acerto_remarcar(_cycle uuid, _itens jsonb, _observacao text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); ids uuid[]; l record; it record; resto int; x int; cons uuid; lote uuid := gen_random_uuid();
  disp int; nome text; destino uuid; entrou int := 0; total int := 0;
BEGIN
  IF NOT public.acerto_pode(_cycle, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  IF _itens IS NULL OR jsonb_typeof(_itens) <> 'array' OR jsonb_array_length(_itens) = 0 THEN RAISE EXCEPTION 'Escolha as peças que ficam com a consultora.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(_itens) e WHERE coalesce(e->>'variant_id', '') !~* '^[0-9a-f-]{36}$' OR coalesce(e->>'qtd', '') !~ '^[1-9][0-9]{0,3}$') THEN
    RAISE EXCEPTION 'Peças inválidas.'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT consultora_party_id INTO cons FROM kit_cycles WHERE id = _cycle;
  IF cons IS NULL THEN RAISE EXCEPTION 'Maleta sem consultora.'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(ids) cc LEFT JOIN kit_pre_baixas pb ON pb.cycle_id = cc WHERE pb.id IS NULL OR pb.status = 'aberta') THEN
    RAISE EXCEPTION 'Feche o acerto antes de remarcar peças.'; END IF;
  PERFORM 1 FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) FOR UPDATE OF i;
  FOR l IN SELECT lower(e->>'variant_id')::uuid vid, sum((e->>'qtd')::int)::int q FROM jsonb_array_elements(_itens) e GROUP BY 1 LOOP
    SELECT coalesce(pr.name || coalesce(' ' || nullif(pv.label, ''), ''), l.vid::text) INTO nome
      FROM product_variants pv JOIN products pr ON pr.id = pv.product_id WHERE pv.id = l.vid;
    -- só o que voltou (não vendido) e ainda não foi conferido na Lardan nem remarcado
    SELECT coalesce(sum(CASE WHEN p.status = 'fechada'
                             THEN greatest(coalesce(i.qtd_devolvida_campo, i.qtd_enviada - i.qtd_vendida) - public.remarcadas_qtd(p.id, i.variant_id), 0)
                             ELSE 0 END), 0)::int INTO disp
      FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id WHERE p.cycle_id = ANY (ids) AND i.variant_id = l.vid;
    IF disp = 0 AND EXISTS (SELECT 1 FROM kit_pre_baixas p WHERE p.cycle_id = ANY (ids) AND p.status IN ('encerrada', 'pendencia')) THEN
      RAISE EXCEPTION '%: a maleta já foi conferida e as peças voltaram ao estoque. Para ela ficar com a peça, lance como peça extra na maleta nova.', nome; END IF;
    IF l.q > disp THEN RAISE EXCEPTION '%: só % peça(s) voltaram neste acerto e ainda podem ser remarcadas.', nome, disp; END IF;
    resto := l.q;
    FOR it IN SELECT i.pre_baixa_id, p.cycle_id, i.preco_cents,
                     greatest(coalesce(i.qtd_devolvida_campo, i.qtd_enviada - i.qtd_vendida) - public.remarcadas_qtd(p.id, i.variant_id), 0) AS livre
                FROM kit_pre_baixa_itens i JOIN kit_pre_baixas p ON p.id = i.pre_baixa_id
               WHERE p.cycle_id = ANY (ids) AND p.status = 'fechada' AND i.variant_id = l.vid ORDER BY array_position(ids, p.cycle_id) LOOP
      x := least(resto, it.livre);
      IF x > 0 THEN
        INSERT INTO kit_remarcacoes (origem_cycle_id, pre_baixa_id, consultora_party_id, variant_id, quantidade, preco_cents, lote, observacao, criado_por)
        VALUES (it.cycle_id, it.pre_baixa_id, cons, l.vid, x, it.preco_cents, lote, left(nullif(trim(_observacao), ''), 500), uid);
        resto := resto - x; total := total + x;
      END IF;
    END LOOP;
  END LOOP;
  INSERT INTO kit_events (cycle_id, kind, actor_user_id, payload)
  VALUES (_cycle, 'acerto.remarcada', uid, jsonb_build_object('lote', lote, 'pecas', total, 'itens', _itens));
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'acerto.remarcada', 'kit_cycles', _cycle::text, jsonb_build_object('lote', lote, 'ciclos', to_jsonb(ids), 'pecas', total, 'itens', _itens, 'observacao', _observacao));
  destino := public.remarcacao_destino(cons, ids);
  IF destino IS NOT NULL THEN entrou := public.remarcacao_aplicar(cons, destino, uid); END IF;
  RETURN public.acerto_remarcadas(_cycle) || jsonb_build_object('remarcadas_agora', total, 'entraram_na_maleta', entrou);
END $function$;

-- Desfazer enquanto a peça ainda não entrou em maleta nenhuma (ela volta a ser esperada na conferência da maleta antiga)
CREATE OR REPLACE FUNCTION public.acerto_remarcacao_cancelar(_id uuid, _motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r kit_remarcacoes; uid uuid := auth.uid();
BEGIN
  SELECT * INTO r FROM kit_remarcacoes WHERE id = _id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Remarcação não encontrada.'; END IF;
  IF NOT public.acerto_pode(r.origem_cycle_id, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  IF length(trim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (pelo menos 5 letras).'; END IF;
  IF r.status = 'cancelada' THEN RAISE EXCEPTION 'Esta remarcação já foi desfeita.'; END IF;
  IF r.status = 'na_maleta' THEN RAISE EXCEPTION 'A peça já entrou na maleta nova. Para tirar, use a devolução da maleta nova.'; END IF;
  IF EXISTS (SELECT 1 FROM kit_pre_baixas p WHERE p.id = r.pre_baixa_id AND p.status IN ('encerrada', 'pendencia')) THEN
    RAISE EXCEPTION 'A maleta antiga já foi conferida contando esta peça como remarcada.'; END IF;
  UPDATE kit_remarcacoes SET status = 'cancelada', cancelada_em = now(), cancelada_por = uid, cancelada_motivo = left(trim(_motivo), 500) WHERE id = _id;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'acerto.remarcada.desfeita', 'kit_remarcacoes', _id::text, jsonb_build_object('motivo', trim(_motivo), 'variant_id', r.variant_id, 'quantidade', r.quantidade));
  RETURN public.acerto_remarcadas(r.origem_cycle_id);
END $function$;

-- App da consultora: peças remarcadas (as que já estão na maleta nova e as que aguardam a próxima)
CREATE OR REPLACE FUNCTION public.consultora_remarcadas()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'variant_id', r.variant_id, 'produto', pr.name, 'variante', v.label,
           'referencia', public.peca_referencia_etiqueta(v.reference_code, pr.reference_code), 'quantidade', r.quantidade, 'preco_cents', r.preco_cents,
           'status', r.status, 'maleta_origem', ok.code, 'maleta_destino', dk.code, 'quando', r.created_at) ORDER BY r.created_at DESC, pr.name), '[]'::jsonb)
    FROM kit_remarcacoes r JOIN product_variants v ON v.id = r.variant_id JOIN products pr ON pr.id = v.product_id
    JOIN kit_cycles oc ON oc.id = r.origem_cycle_id JOIN kits ok ON ok.id = oc.kit_id
    LEFT JOIN kit_cycles dc ON dc.id = r.destino_cycle_id LEFT JOIN kits dk ON dk.id = dc.kit_id
   WHERE public.has_role(auth.uid(), 'consultora') AND r.consultora_party_id = public.my_party_id()
     AND (r.status = 'aguardando_maleta' OR (r.status = 'na_maleta' AND dc.status IN ('conferida', 'expedida', 'transito', 'recebida', 'operacao', 'acerto')))
$function$;

-- maleta nova da consultora ficou pronta ou chegou: as remarcadas que aguardavam entram sozinhas (nunca trava a maleta)
CREATE OR REPLACE FUNCTION public.remarcacao_ao_mover_maleta()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.consultora_party_id IS NULL OR NEW.status NOT IN ('conferida', 'expedida', 'transito', 'recebida', 'operacao') THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM kit_remarcacoes r WHERE r.consultora_party_id = NEW.consultora_party_id AND r.status = 'aguardando_maleta'
                    AND r.origem_cycle_id <> NEW.id) THEN RETURN NULL; END IF;
  BEGIN
    PERFORM public.remarcacao_aplicar(NEW.consultora_party_id, NEW.id, auth.uid());
  EXCEPTION WHEN OTHERS THEN
    UPDATE kit_remarcacoes SET ultimo_erro = left(SQLERRM, 500)
     WHERE consultora_party_id = NEW.consultora_party_id AND status = 'aguardando_maleta';
  END;
  RETURN NULL;
END $function$;
DROP TRIGGER IF EXISTS zz_remarcadas_entram ON public.kit_cycles;
CREATE CONSTRAINT TRIGGER zz_remarcadas_entram AFTER INSERT OR UPDATE OF status, consultora_party_id ON public.kit_cycles
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.remarcacao_ao_mover_maleta();

-- a equipe pode mandar entrar agora (ex.: a entrada automática registrou erro)
CREATE OR REPLACE FUNCTION public.remarcacao_entrar_agora(_destino uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE cons uuid;
BEGIN
  IF NOT public.acerto_pode(_destino, true) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  SELECT consultora_party_id INTO cons FROM kit_cycles WHERE id = _destino;
  RETURN public.remarcacao_aplicar(cons, _destino, auth.uid());
END $function$;

-- Conferência da maleta antiga: peça remarcada conta como conferida (não vira venda nem falta)
DO $patch$
DECLARE def text; antigo text := $a$    SELECT i.*, greatest(coalesce((SELECT sum((x->>'qtd')::int) FROM jsonb_array_elements(coalesce(_leituras, '[]')) x
                                    WHERE (x->>'variant_id')::uuid = i.variant_id), 0), 0)::int lida$a$;
  novo text := $b$    SELECT i.*, (greatest(coalesce((SELECT sum((x->>'qtd')::int) FROM jsonb_array_elements(coalesce(_leituras, '[]')) x
                                    WHERE (x->>'variant_id')::uuid = i.variant_id), 0), 0) + public.remarcadas_qtd(i.pre_baixa_id, i.variant_id))::int lida$b$;
BEGIN
  def := replace(pg_get_functiondef('public.pre_baixa_conferir(uuid, jsonb, boolean)'::regprocedure), E'\r', '');
  IF position(antigo IN def) = 0 THEN RAISE EXCEPTION '0502: trecho da conferência não encontrado'; END IF;
  EXECUTE replace(def, antigo, novo);
END $patch$;

REVOKE ALL ON FUNCTION public.remarcadas_qtd(uuid, uuid), public.remarcacao_destino(uuid, uuid[]), public.remarcacao_aplicar(uuid, uuid, uuid),
  public.remarcacao_ao_mover_maleta() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remarcadas_qtd(uuid, uuid), public.remarcacao_destino(uuid, uuid[]), public.remarcacao_aplicar(uuid, uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.acerto_remarcar(uuid, jsonb, text), public.acerto_remarcacao_cancelar(uuid, text), public.acerto_remarcadas(uuid),
  public.consultora_remarcadas(), public.remarcacao_entrar_agora(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acerto_remarcar(uuid, jsonb, text), public.acerto_remarcacao_cancelar(uuid, text), public.acerto_remarcadas(uuid),
  public.consultora_remarcadas(), public.remarcacao_entrar_agora(uuid) TO authenticated, service_role;
