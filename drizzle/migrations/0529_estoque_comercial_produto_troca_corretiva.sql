-- 0529 (Diego, 11/12/2026)
-- 1. Produto do cadastro (vindo de nota/pedido de compra) pode ser marcado como item do Estoque comercial:
--    cria/religa o item em comercial_itens e todo saldo livre do produto passa para lá (agora e a cada nova entrada).
-- 2. Troca corretiva de maleta entregue por engano (só Master): tira a maleta errada da consultora, coloca a certa
--    e mantém o aceite, tudo numa transação e pelos motores oficiais.

-- ─────────────── 1. ESTOQUE COMERCIAL × PRODUTOS ───────────────
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS estoque_comercial boolean NOT NULL DEFAULT false;
ALTER TABLE public.comercial_itens ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id);
ALTER TABLE public.comercial_itens ADD COLUMN IF NOT EXISTS local_id uuid REFERENCES public.locations(id);
CREATE UNIQUE INDEX IF NOT EXISTS comercial_itens_product_unico ON public.comercial_itens (product_id) WHERE product_id IS NOT NULL;
COMMENT ON COLUMN public.products.estoque_comercial IS '0529: produto é insumo do Estoque comercial (sacola, embalagem, brinde); o saldo vive em comercial_itens.';

INSERT INTO public.stock_reasons (code, label, kind, requires_adjust, is_active)
SELECT 'estoque_comercial', 'Passou para o Estoque comercial', 'saida', false, true
 WHERE NOT EXISTS (SELECT 1 FROM public.stock_reasons WHERE code = 'estoque_comercial');
INSERT INTO public.stock_reasons (code, label, kind, requires_adjust, is_active)
SELECT 'retorno_comercial', 'Voltou do Estoque comercial', 'entrada', false, true
 WHERE NOT EXISTS (SELECT 1 FROM public.stock_reasons WHERE code = 'retorno_comercial');

-- leva todo o saldo livre do produto para o item do Estoque comercial (saída no estoque de peças + entrada no comercial)
CREATE OR REPLACE FUNCTION public.comercial_produto_absorver(_product uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.products; it public.comercial_itens; b record; total integer := 0; mov uuid; forn text;
BEGIN
  SELECT * INTO p FROM public.products WHERE id = _product;
  IF p.id IS NULL OR NOT p.estoque_comercial THEN RETURN 0; END IF;
  SELECT * INTO it FROM public.comercial_itens WHERE product_id = _product;
  IF it.id IS NULL OR NOT it.ativo THEN RETURN 0; END IF;
  SELECT s.name INTO forn FROM public.suppliers s WHERE s.id = p.supplier_id;
  PERFORM set_config('lardan.comercial_absorvendo', 'on', true);
  FOR b IN
    SELECT sb.variant_id, sb.location_id, (sb.quantity - sb.reserved) AS livre
      FROM public.stock_balances sb
      JOIN public.product_variants v ON v.id = sb.variant_id
      JOIN public.locations l ON l.id = sb.location_id
     WHERE v.product_id = _product AND v.is_active AND l.is_active AND NOT l.is_blocked
       AND l.kind IN ('deposito', 'loja', 'outro') AND sb.quantity - sb.reserved > 0
  LOOP
    mov := public.register_stock_movement('saida'::stock_move_kind, b.variant_id, b.livre, b.location_id, NULL, 'estoque_comercial',
             NULL, it.codigo, 'Passou para o Estoque comercial (' || it.codigo || ')', NULL);
    PERFORM public.comercial_mov_gravar(it.id, 'entrada', b.livre, coalesce(p.cost_price_cents, 0)::bigint, NULL, NULL, forn,
             left('Produto ' || p.name, 200), 'Saldo trazido do cadastro de produtos', NULL, 'produto:' || mov::text);
    UPDATE public.comercial_itens SET local_id = b.location_id WHERE id = it.id;
    total := total + b.livre;
  END LOOP;
  PERFORM set_config('lardan.comercial_absorvendo', 'off', true);
  RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.comercial_produto_absorver(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.comercial_produto_absorver(uuid) TO service_role;

-- toda entrada de estoque de um produto marcado segue direto para o Estoque comercial; falha nunca trava a entrada
CREATE OR REPLACE FUNCTION public.comercial_absorver_trg() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE pid uuid;
BEGIN
  IF NEW.to_location_id IS NULL OR coalesce(current_setting('lardan.comercial_absorvendo', true), '') = 'on' THEN RETURN NEW; END IF;
  SELECT v.product_id INTO pid FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
   WHERE v.id = NEW.variant_id AND p.estoque_comercial;
  IF pid IS NULL THEN RETURN NEW; END IF;
  BEGIN
    PERFORM public.comercial_produto_absorver(pid);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
    VALUES (auth.uid(), 'estoque_comercial.absorver_falhou', 'products', pid::text, jsonb_build_object('erro', sqlerrm, 'movimento', NEW.id));
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.comercial_absorver_trg() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zz_comercial_absorver ON public.stock_movements;
CREATE TRIGGER zz_comercial_absorver AFTER INSERT ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.comercial_absorver_trg();

CREATE OR REPLACE FUNCTION public.produto_estoque_comercial_ler(_product uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); p public.products; it public.comercial_itens;
BEGIN
  IF uid IS NULL OR NOT (public.comercial_pode('ver') OR public.has_capability(uid, 'product.manage') IS TRUE) THEN
    RAISE EXCEPTION 'Sem permissão para ver o Estoque comercial.' USING errcode = '42501';
  END IF;
  SELECT * INTO p FROM public.products WHERE id = _product;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Produto não encontrado.' USING errcode = 'P0002'; END IF;
  SELECT * INTO it FROM public.comercial_itens WHERE product_id = _product;
  RETURN jsonb_build_object(
    'ligado', p.estoque_comercial,
    'pode', public.has_capability(uid, 'product.manage') IS TRUE AND public.has_capability(uid, 'stock.operate') IS TRUE,
    'item', CASE WHEN it.id IS NOT NULL THEN jsonb_build_object('id', it.id, 'codigo', it.codigo, 'saldo', it.saldo, 'ativo', it.ativo, 'tipo', it.tipo) END,
    'saldo_produto', coalesce((SELECT sum(sb.quantity - sb.reserved) FROM public.stock_balances sb
        JOIN public.product_variants v ON v.id = sb.variant_id JOIN public.locations l ON l.id = sb.location_id
       WHERE v.product_id = _product AND l.is_active AND NOT l.is_blocked AND l.kind IN ('deposito', 'loja', 'outro') AND sb.quantity - sb.reserved > 0), 0),
    'a_caminho', coalesce((SELECT sum(i.quantidade - i.qtd_recebida) FROM public.pedido_compra_itens i JOIN public.pedidos_compra pc ON pc.id = i.pedido_id
        JOIN public.product_variants v ON v.id = i.variant_id
       WHERE v.product_id = _product AND i.ativo AND pc.status IN ('aguardando', 'parcial') AND i.quantidade > i.qtd_recebida), 0));
END $$;

CREATE OR REPLACE FUNCTION public.produto_estoque_comercial_definir(_product uuid, _ligado boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); p public.products; it public.comercial_itens; v_nome text; tipo_item text; trazido integer := 0;
        devolvido integer := 0; v uuid; loc uuid; liga boolean := coalesce(_ligado, false);
BEGIN
  IF uid IS NULL OR NOT (public.has_capability(uid, 'product.manage') IS TRUE AND public.has_capability(uid, 'stock.operate') IS TRUE) THEN
    RAISE EXCEPTION 'Somente quem edita produtos e movimenta estoque pode mudar esta chave.' USING errcode = '42501';
  END IF;
  SELECT * INTO p FROM public.products WHERE id = _product FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Produto não encontrado.' USING errcode = 'P0002'; END IF;
  SELECT * INTO it FROM public.comercial_itens WHERE product_id = _product FOR UPDATE;
  v_nome := left(btrim(p.name), 120);

  IF liga THEN
    IF p.status::text = 'publicado' THEN
      RAISE EXCEPTION 'Este produto está publicado no site como peça de venda. Arquive antes de passar para o Estoque comercial.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.kit_composition_items k JOIN public.product_variants pv ON pv.id = k.variant_id WHERE pv.product_id = _product)
       OR EXISTS (SELECT 1 FROM public.kit_balances kb JOIN public.product_variants pv ON pv.id = kb.variant_id WHERE pv.product_id = _product) THEN
      RAISE EXCEPTION 'Este produto já foi peça de maleta. Peça de venda não vira item do Estoque comercial.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.comercial_itens x WHERE x.ativo AND lower(btrim(x.nome)) = lower(v_nome) AND x.id IS DISTINCT FROM it.id) THEN
      RAISE EXCEPTION 'Já existe um item ativo com este nome no Estoque comercial. Mude o nome de um dos dois antes de ligar.';
    END IF;
    tipo_item := CASE
      WHEN p.name ~* 'sacola' THEN 'sacola'
      WHEN p.name ~* 'caix' THEN 'caixa'
      WHEN p.name ~* 'brinde' THEN 'brinde'
      WHEN p.name ~* '(saquinho|saco|embalag|envelope|plástic|plastic|tecido)' THEN 'embalagem'
      WHEN p.name ~* '(adesivo|etiqueta|tag|cart[aã]o|folheto|impress|cat[aá]logo)' THEN 'impresso'
      ELSE 'outro' END;
    IF it.id IS NULL THEN
      INSERT INTO public.comercial_itens (codigo, nome, tipo, unidade, product_id, observacao, created_by, updated_by)
      VALUES ('EC-' || lpad(nextval('public.comercial_item_seq')::text, 5, '0'), v_nome, tipo_item, 'un', _product,
              'Vem do cadastro de produtos', uid, uid)
      RETURNING * INTO it;
    ELSIF NOT it.ativo THEN
      UPDATE public.comercial_itens SET ativo = true, nome = v_nome, updated_at = now(), updated_by = uid WHERE id = it.id;
    END IF;
    UPDATE public.products SET estoque_comercial = true WHERE id = _product AND NOT estoque_comercial;
    trazido := public.comercial_produto_absorver(_product);
  ELSE
    UPDATE public.products SET estoque_comercial = false WHERE id = _product AND estoque_comercial;
    IF it.id IS NOT NULL AND it.ativo THEN
      IF it.saldo > 0 THEN
        SELECT pv.id INTO v FROM public.product_variants pv WHERE pv.product_id = _product AND pv.is_active ORDER BY pv.is_default DESC, pv.position LIMIT 1;
        loc := coalesce((SELECT l.id FROM public.locations l WHERE l.id = it.local_id AND l.is_active AND NOT l.is_blocked),
                        (SELECT l.id FROM public.locations l WHERE l.is_active AND NOT l.is_blocked AND l.kind = 'deposito' ORDER BY l.created_at LIMIT 1));
        IF v IS NULL OR loc IS NULL THEN
          RAISE EXCEPTION 'Não achei a variação ou o depósito para devolver o saldo. Zere o saldo no Estoque comercial antes de desligar.';
        END IF;
        devolvido := it.saldo;
        PERFORM public.comercial_mov_gravar(it.id, 'ajuste', -it.saldo, NULL, NULL, NULL, NULL, left('Produto ' || p.name, 200),
                 'Voltou para o cadastro de produtos (chave desligada)', NULL, NULL);
        PERFORM public.register_stock_movement('entrada'::stock_move_kind, v, devolvido, NULL, loc, 'retorno_comercial', NULL, it.codigo,
                 'Voltou do Estoque comercial (' || it.codigo || ')', NULL);
      END IF;
      UPDATE public.comercial_itens SET ativo = false, updated_at = now(), updated_by = uid WHERE id = it.id;
    END IF;
  END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, CASE WHEN liga THEN 'estoque_comercial.produto_ligado' ELSE 'estoque_comercial.produto_desligado' END, 'products', _product::text,
          jsonb_build_object('item', it.id, 'codigo', it.codigo, 'trazido', trazido, 'devolvido', devolvido));
  RETURN public.produto_estoque_comercial_ler(_product) || jsonb_build_object('trazido', trazido, 'devolvido', devolvido);
END $$;

-- lista dos produtos marcados (para o selo na tela Produtos)
CREATE OR REPLACE FUNCTION public.comercial_produtos() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.comercial_pode('ver') THEN RAISE EXCEPTION 'Sem permissão para ver o estoque comercial.' USING errcode = '42501'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('product_id', i.product_id, 'item_id', i.id, 'codigo', i.codigo, 'saldo', i.saldo))
    FROM public.comercial_itens i JOIN public.products p ON p.id = i.product_id WHERE p.estoque_comercial AND i.ativo), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.produto_estoque_comercial_ler(uuid), public.produto_estoque_comercial_definir(uuid, boolean), public.comercial_produtos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.produto_estoque_comercial_ler(uuid), public.produto_estoque_comercial_definir(uuid, boolean), public.comercial_produtos() TO authenticated, service_role;

-- ─────────────── 2. TROCA CORRETIVA DE MALETA (SÓ MASTER) ───────────────
CREATE OR REPLACE FUNCTION public.maleta_troca_corretiva_nucleo(_errada uuid, _certa uuid, _motivo text, _aplicar boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); w kit_cycles; r kit_cycles; cons uuid; n_cons text; st party_status; m_w text; m_r text; n_dona text; n_rep text;
        v_aceita boolean; pb kit_pre_baixas; v_bloq text; s jsonb; v_passos text[] := '{}'; v_copia jsonb := '{}'::jsonb;
        r1 jsonb; r2 jsonb; r3 jsonb; ev uuid; v_motivo text := btrim(coalesce(_motivo, '')); v_frozen timestamptz; v_nf text; st_final text;
BEGIN
  IF uid IS NULL OR NOT public.has_role(uid, 'master') OR NOT public.access_segundo_fator_sessao_ok() THEN
    RAISE EXCEPTION 'Somente o Master pode trocar a maleta entregue por engano.' USING errcode = '42501';
  END IF;
  IF _errada IS NULL OR _certa IS NULL OR _errada = _certa THEN RAISE EXCEPTION 'Escolha a maleta certa (diferente da errada).'; END IF;
  IF _aplicar THEN PERFORM 1 FROM kit_cycles k WHERE k.id IN (_errada, _certa) ORDER BY k.id FOR UPDATE; END IF;
  SELECT * INTO w FROM kit_cycles WHERE id = _errada;
  SELECT * INTO r FROM kit_cycles WHERE id = _certa;
  IF w.id IS NULL OR r.id IS NULL THEN RAISE EXCEPTION 'Maleta não encontrada.'; END IF;
  cons := w.consultora_party_id;
  SELECT code INTO m_w FROM kits WHERE id = w.kit_id;
  SELECT code INTO m_r FROM kits WHERE id = r.kit_id;
  SELECT display_name || coalesce(' (' || code || ')', ''), status INTO n_cons, st FROM parties WHERE id = cons;
  SELECT display_name || coalesce(' (' || code || ')', '') INTO n_dona FROM parties WHERE id = r.consultora_party_id;
  SELECT display_name INTO n_rep FROM parties WHERE id = w.representante_party_id;
  v_aceita := EXISTS (SELECT 1 FROM kit_acceptances a WHERE a.cycle_id = w.id);

  -- maleta errada: só sai se nada de venda/acerto aconteceu nela
  IF cons IS NULL THEN
    v_bloq := 'A maleta errada não está com nenhuma consultora.';
  ELSIF w.representante_party_id IS NULL THEN
    v_bloq := 'A maleta errada não tem representante para voltar a ficar com ela.';
  ELSIF w.status::text NOT IN ('transito', 'recebida', 'operacao') THEN
    v_bloq := 'A maleta errada já está em acerto ou encerrada: o caminho agora é o acerto (devolução das peças).';
  ELSIF v_aceita THEN
    SELECT * INTO pb FROM kit_pre_baixas WHERE cycle_id = w.id;
    IF EXISTS (SELECT 1 FROM sales_order_items i JOIN sales_orders so ON so.id = i.order_id WHERE i.cycle_id = w.id AND so.status <> 'cancelado') THEN
      v_bloq := 'Já existe pedido de cliente com peças da maleta errada. Não dá para trocar.';
    ELSIF EXISTS (SELECT 1 FROM kit_balances b WHERE b.cycle_id = w.id AND (b.qty_sold > 0 OR b.qty_reserved > 0 OR b.qty_return_transit > 0 OR b.qty_returned > 0 OR b.qty_lost > 0)) THEN
      v_bloq := 'A maleta errada já tem peça vendida, reservada ou devolvida. Não dá para trocar.';
    ELSIF pb.id IS NOT NULL AND (pb.status <> 'aberta' OR pb.title_id IS NOT NULL OR coalesce(pb.adiantado_cents, 0) > 0
          OR EXISTS (SELECT 1 FROM kit_pre_baixa_itens i WHERE i.pre_baixa_id = pb.id AND (i.qtd_vendida > 0 OR i.qtd_app > 0 OR coalesce(i.qtd_lida, 0) > 0))
          OR EXISTS (SELECT 1 FROM asaas_adiantamento_usos u WHERE u.pre_baixa_id = pb.id)
          OR EXISTS (SELECT 1 FROM consultora_acerto_ajustes j WHERE j.pre_baixa_id = pb.id)) THEN
      v_bloq := 'O acerto da maleta errada já começou (peça marcada como vendida ou valor lançado). Não dá para trocar.';
    ELSIF EXISTS (SELECT 1 FROM kit_signature_requests sr WHERE sr.cycle_id = w.id AND sr.estado IN ('assinado', 'finalizado')) THEN
      v_bloq := 'A consultora assinou o termo de aceite da maleta errada. Não dá para trocar por aqui.';
    ELSIF EXISTS (SELECT 1 FROM kit_movements m WHERE m.cycle_id = w.id AND m.status = 'pendente') THEN
      v_bloq := 'A maleta errada tem acréscimo ou retorno de peças pendente. Resolva antes de trocar.';
    ELSIF EXISTS (SELECT 1 FROM correios_envios ce WHERE ce.cycle_id = w.id AND ce.status NOT IN ('cancelada', 'expirada', 'erro')) THEN
      v_bloq := 'A maleta errada tem envio pelos Correios. Cancele o envio antes de trocar.';
    END IF;
  ELSE
    s := public.maleta_transferir_situacao(w.id);
    v_bloq := s->>'bloqueio';
  END IF;

  -- maleta certa: precisa estar com o mesmo representante, fora da empresa e sem uso
  IF v_bloq IS NULL THEN
    SELECT frozen_at INTO v_frozen FROM kit_compositions WHERE cycle_id = r.id ORDER BY version DESC LIMIT 1;
    IF r.representante_party_id IS DISTINCT FROM w.representante_party_id THEN
      v_bloq := 'A maleta certa precisa ser do mesmo representante da maleta errada.';
    ELSIF r.status::text NOT IN ('expedida', 'transito', 'recebida') THEN
      v_bloq := format('A maleta certa precisa já ter saído da empresa e ainda não estar em uso (situação atual: %s).', r.status);
    ELSIF EXISTS (SELECT 1 FROM kit_acceptances a WHERE a.cycle_id = r.id) THEN
      v_bloq := 'A maleta certa já foi aceita por outra consultora.';
    ELSIF r.consultora_party_id IS NOT DISTINCT FROM cons THEN
      v_bloq := 'A maleta certa já está em nome desta consultora.';
    ELSIF v_frozen IS NULL THEN
      v_bloq := 'A maleta certa ainda não foi conferida na montagem.';
    ELSIF st IN ('bloqueado', 'desligado') THEN
      v_bloq := format('%s está bloqueada ou desligada e não pode ficar com maleta.', n_cons);
    ELSIF r.remessa_id IS NOT NULL AND r.segunda_maleta_motivo IS NULL AND EXISTS (SELECT 1 FROM kit_cycles k
            WHERE k.remessa_id = r.remessa_id AND k.consultora_party_id = cons AND k.status <> 'cancelada'
              AND k.id NOT IN (w.id, r.id) AND k.segunda_maleta_motivo IS NULL) THEN
      v_bloq := format('%s já tem outra maleta na remessa da maleta certa.', n_cons);
    ELSE
      s := public.maleta_transferir_situacao(r.id);
      IF s->>'bloqueio' IS NOT NULL THEN v_bloq := 'Maleta certa: ' || (s->>'bloqueio'); END IF;
    END IF;
  END IF;

  SELECT e.numero::text INTO v_nf FROM fiscal_focus_envios e
   WHERE e.cycle_id = w.id AND e.operacao = 'remessa' AND e.status = 'autorizado' AND e.anulada_em IS NULL ORDER BY e.created_at DESC LIMIT 1;

  v_passos := v_passos || format('A maleta %s sai de %s e volta para o representante %s, sem consultora, como se ainda não tivesse sido entregue.',
                                 coalesce(m_w, ''), coalesce(n_cons, 'a consultora'), coalesce(n_rep, ''));
  IF v_aceita THEN v_passos := v_passos || format('O aceite que ela fez da %s é desfeito (fica guardada uma cópia) e as peças dela saem da vitrine.', coalesce(m_w, 'maleta errada'))::text; END IF;
  v_passos := v_passos || format('A maleta %s (%s peças) passa a ser de %s%s.', coalesce(m_r, ''), coalesce(r.quantity_total, 0), coalesce(n_cons, 'a consultora'),
                                 CASE WHEN n_dona IS NOT NULL THEN ', saindo do nome de ' || n_dona ELSE '' END);
  IF v_aceita THEN
    v_passos := v_passos || 'O aceite fica registrado na maleta certa na hora, em seu nome: ela não precisa aceitar de novo e o app já mostra as peças e o valor certos.'::text;
  ELSE
    v_passos := v_passos || 'Ela ainda não tinha aceitado: o representante entrega a maleta certa pelo app e ela confirma normalmente.'::text;
  END IF;
  IF v_nf IS NOT NULL THEN v_passos := v_passos || format('A nota fiscal %s da maleta errada é corrigida sozinha pela rotina fiscal.', v_nf)::text; END IF;
  v_passos := v_passos || 'Nada é apagado: a troca fica no histórico das duas maletas, com o seu nome e o motivo.'::text;

  IF NOT _aplicar THEN
    RETURN jsonb_build_object('pode', v_bloq IS NULL, 'bloqueio', v_bloq, 'passos', to_jsonb(v_passos), 'aceita', v_aceita,
      'consultora', n_cons, 'representante', n_rep,
      'errada', jsonb_build_object('cycle_id', w.id, 'maleta', m_w, 'pecas', w.quantity_total, 'valor_cents', w.reference_total_cents),
      'certa', jsonb_build_object('cycle_id', r.id, 'maleta', m_r, 'pecas', r.quantity_total, 'valor_cents', r.reference_total_cents, 'em_nome_de', n_dona));
  END IF;
  IF v_bloq IS NOT NULL THEN RAISE EXCEPTION '%', v_bloq; END IF;
  IF length(v_motivo) < 10 THEN RAISE EXCEPTION 'Escreva o motivo da troca (mínimo 10 letras).'; END IF;
  IF length(v_motivo) > 500 THEN RAISE EXCEPTION 'Motivo muito longo (até 500 letras).'; END IF;

  -- a. aceite da maleta errada (sem nenhuma venda): guarda a cópia e volta ao estado "recebida"
  IF v_aceita THEN
    v_copia := jsonb_build_object(
      'aceites', (SELECT jsonb_agg(to_jsonb(a) || jsonb_build_object('itens',
                    (SELECT jsonb_agg(to_jsonb(ai)) FROM kit_acceptance_items ai WHERE ai.acceptance_id = a.id)))
                    FROM kit_acceptances a WHERE a.cycle_id = w.id),
      'saldos', (SELECT jsonb_agg(to_jsonb(b)) FROM kit_balances b WHERE b.cycle_id = w.id),
      'pre_baixa', CASE WHEN pb.id IS NOT NULL THEN to_jsonb(pb) || jsonb_build_object('itens',
                    (SELECT jsonb_agg(to_jsonb(i)) FROM kit_pre_baixa_itens i WHERE i.pre_baixa_id = pb.id)) END,
      'status', w.status, 'custodia', w.custodian_party_id, 'received_at', w.received_at);
    IF pb.id IS NOT NULL THEN
      DELETE FROM kit_pre_baixa_itens WHERE pre_baixa_id = pb.id;
      DELETE FROM kit_pre_baixas WHERE id = pb.id;
    END IF;
    DELETE FROM kit_acceptances WHERE cycle_id = w.id;
    UPDATE kit_balances SET qty_accepted = 0, qty_divergent = 0, is_published = false, updated_at = now() WHERE cycle_id = w.id;
    UPDATE kit_cycles SET status = 'recebida', updated_by = uid, updated_at = now() WHERE id = w.id;
    INSERT INTO kit_events (cycle_id, kind, from_status, to_status, actor_user_id, reason, payload)
    VALUES (w.id, 'maleta.aceite_desfeito', 'operacao', 'recebida', uid, v_motivo,
            jsonb_build_object('troca_corretiva', true, 'consultora', cons, 'maleta_certa', r.id, 'pre_baixa_vazia_removida', pb.id));
  END IF;

  -- b. a errada volta para o representante (abertura) e a certa vai para ela, pelo motor oficial da transferência
  r1 := public.maleta_transferir_exec(w.id, NULL, NULL, true, 'Troca corretiva: ' || v_motivo, NULL, 'troca_corretiva');
  r2 := public.maleta_transferir_exec(r.id, cons, NULL, false, 'Troca corretiva: ' || v_motivo, NULL, 'troca_corretiva');

  -- c. ela já tinha aceitado: o aceite acompanha a maleta certa (aceite pelo Master, motor oficial)
  IF v_aceita THEN
    r3 := public.kit_aceite_administrativo(r.id, left('Troca corretiva: ' || v_motivo, 500));
  END IF;
  SELECT status::text INTO st_final FROM kit_cycles WHERE id = r.id;

  INSERT INTO kit_events (cycle_id, kind, actor_user_id, reason, payload)
  VALUES (w.id, 'maleta.troca_corretiva', uid, v_motivo,
          jsonb_build_object('papel', 'errada', 'maleta_certa', r.id, 'maleta_certa_codigo', m_r, 'consultora', cons, 'aceite_desfeito', v_aceita))
  RETURNING id INTO ev;
  INSERT INTO kit_events (cycle_id, kind, actor_user_id, reason, payload)
  VALUES (r.id, 'maleta.troca_corretiva', uid, v_motivo,
          jsonb_build_object('papel', 'certa', 'maleta_errada', w.id, 'maleta_errada_codigo', m_w, 'consultora', cons,
                             'em_nome_de_antes', r.consultora_party_id, 'aceite_herdado', v_aceita));
  INSERT INTO maleta_movimentos_desfeitos (evento_id, cycle_id, maleta, de_party_id, para_party_id, motivo, desfeito_por,
                                           representante_party_id, aceite_desfeito, copia, resultado)
  VALUES (ev, w.id, m_w, cons, NULL, v_motivo, uid, NULL, v_aceita, v_copia,
          jsonb_build_object('troca_corretiva', true, 'maleta_certa', r.id, 'errada', r1, 'certa', r2, 'aceite', r3));
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'maleta.troca_corretiva', 'kit_cycles', w.id::text,
          jsonb_build_object('maleta_errada', m_w, 'maleta_certa', m_r, 'maleta_certa_id', r.id, 'consultora', cons, 'consultora_nome', n_cons,
                             'representante', w.representante_party_id, 'em_nome_de_antes', r.consultora_party_id, 'motivo', v_motivo,
                             'aceite_desfeito', v_aceita, 'aceite_herdado', v_aceita, 'situacao_certa', st_final));
  RETURN jsonb_build_object('errada', m_w, 'certa', m_r, 'certa_cycle_id', r.id, 'consultora', n_cons, 'consultora_party_id', cons,
    'aceite_herdado', v_aceita, 'situacao_certa', st_final,
    'tinha_promissoria', coalesce((r1->>'tinha_promissoria')::boolean, false),
    'zapsign_cancelar', coalesce(r1->'zapsign_cancelar', '[]'::jsonb) || coalesce(r2->'zapsign_cancelar', '[]'::jsonb),
    'pendencia_fiscal', coalesce((r1->>'pendencia_fiscal')::boolean, false) OR coalesce((r2->>'pendencia_fiscal')::boolean, false));
END $$;
REVOKE ALL ON FUNCTION public.maleta_troca_corretiva_nucleo(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.maleta_troca_corretiva_nucleo(uuid, uuid, text, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.maleta_troca_corretiva_previa(_errada uuid, _certa uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.maleta_troca_corretiva_nucleo(_errada, _certa, NULL, false)
$$;
CREATE OR REPLACE FUNCTION public.maleta_troca_corretiva(_errada uuid, _certa uuid, _motivo text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.maleta_troca_corretiva_nucleo(_errada, _certa, _motivo, true)
$$;

-- maletas que podem ser "a certa": do mesmo representante, fora da empresa, sem aceite
CREATE OR REPLACE FUNCTION public.maleta_troca_corretiva_opcoes(_errada uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); w kit_cycles;
BEGIN
  IF uid IS NULL OR NOT public.has_role(uid, 'master') THEN
    RAISE EXCEPTION 'Somente o Master pode trocar a maleta entregue por engano.' USING errcode = '42501';
  END IF;
  SELECT * INTO w FROM kit_cycles WHERE id = _errada;
  IF w.id IS NULL THEN RAISE EXCEPTION 'Maleta não encontrada.'; END IF;
  RETURN jsonb_build_object(
    'pode_abrir', w.consultora_party_id IS NOT NULL AND w.representante_party_id IS NOT NULL AND w.status::text IN ('transito', 'recebida', 'operacao'),
    'aceita', EXISTS (SELECT 1 FROM kit_acceptances a WHERE a.cycle_id = w.id),
    'opcoes', coalesce((SELECT jsonb_agg(jsonb_build_object('cycle_id', c.id, 'maleta', k.code, 'remessa', rm.numero, 'mesma_remessa', c.remessa_id IS NOT DISTINCT FROM w.remessa_id,
          'situacao', c.status, 'pecas', c.quantity_total, 'valor_cents', c.reference_total_cents, 'abertura_numero', c.abertura_numero,
          'em_nome_de', p.display_name, 'em_nome_de_codigo', p.code)
          ORDER BY (c.remessa_id IS NOT DISTINCT FROM w.remessa_id) DESC, k.code)
        FROM kit_cycles c JOIN kits k ON k.id = c.kit_id LEFT JOIN remessas rm ON rm.id = c.remessa_id LEFT JOIN parties p ON p.id = c.consultora_party_id
       WHERE c.representante_party_id = w.representante_party_id AND c.id <> w.id AND c.status::text IN ('expedida', 'transito', 'recebida')
         AND c.consultora_party_id IS DISTINCT FROM w.consultora_party_id
         AND NOT EXISTS (SELECT 1 FROM kit_acceptances a WHERE a.cycle_id = c.id)), '[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION public.maleta_troca_corretiva_previa(uuid, uuid), public.maleta_troca_corretiva(uuid, uuid, text), public.maleta_troca_corretiva_opcoes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.maleta_troca_corretiva_previa(uuid, uuid), public.maleta_troca_corretiva(uuid, uuid, text), public.maleta_troca_corretiva_opcoes(uuid) TO authenticated, service_role;
