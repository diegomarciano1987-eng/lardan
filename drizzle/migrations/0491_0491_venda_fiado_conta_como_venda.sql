-- 0491 — Venda no fiado é venda (Diego, 09/12/2026).
-- Antes: só pedido pago ou concluído contava como vendido (total dela, faixa, pré-baixa). "Receber depois" ficava de fora.

CREATE OR REPLACE FUNCTION public.pedido_venda_feita(_o public.sales_orders)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT _o.status <> 'cancelado' AND (
    _o.status = 'concluido' OR _o.payment_status = 'pago'
    OR _o.pay_method = 'depois'
    OR (_o.combinado_forma = 'a_prazo' AND _o.pay_method IS NULL))
$$;
REVOKE ALL ON FUNCTION public.pedido_venda_feita(public.sales_orders) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pedido_venda_feita(public.sales_orders) TO authenticated, service_role;

-- peças vendidas pelo app que entram sozinhas no acerto: pagas, concluídas ou no fiado
CREATE OR REPLACE FUNCTION public.pre_baixa_qtd_app(_cycle uuid, _variant uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(sum(i.quantity), 0)::int FROM sales_order_items i JOIN sales_orders o ON o.id = i.order_id
   WHERE i.cycle_id = _cycle AND i.variant_id = _variant AND public.pedido_venda_feita(o)
$$;
REVOKE ALL ON FUNCTION public.pre_baixa_qtd_app(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- total vendido do ciclo: com acerto aberto, o maior entre o marcado e o vendido pelo app (o acerto só sincroniza ao abrir a tela)
CREATE OR REPLACE FUNCTION public.consultora_vendido_ciclo(_cycle uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE WHEN p.id IS NOT NULL THEN
      (SELECT jsonb_build_object(
          'vendido_cents', coalesce(sum(q.qtd::bigint * q.preco_cents), 0), 'pecas', coalesce(sum(q.qtd), 0))
         FROM (SELECT CASE WHEN p.status = 'aberta'
                        THEN greatest(it.qtd_vendida, least(public.pre_baixa_qtd_app(_cycle, it.variant_id), it.qtd_enviada))
                        ELSE it.qtd_vendida END AS qtd, it.preco_cents
                 FROM kit_pre_baixa_itens it WHERE it.pre_baixa_id = p.id) q)
    ELSE
      (SELECT jsonb_build_object('vendido_cents', coalesce(sum(i.quantity::bigint * i.unit_price_cents), 0), 'pecas', coalesce(sum(i.quantity), 0))
         FROM sales_order_items i JOIN sales_orders o ON o.id = i.order_id
        WHERE i.cycle_id = _cycle AND public.pedido_venda_feita(o))
    END
  FROM (SELECT 1) x LEFT JOIN kit_pre_baixas p ON p.cycle_id = _cycle
$$;

-- peças da maleta no app: o que já está em pedido (pago ou fiado) não aparece como disponível
CREATE OR REPLACE FUNCTION public.consultant_pieces()
 RETURNS TABLE(cycle_id uuid, variant_id uuid, produto text, variante text, disponivel integer, preco_cents integer, media_id uuid, maleta text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT b.cycle_id, b.variant_id, pr.name, v.label,
         (b.qty_available - public.pedidos_abertos_qtd(b.cycle_id, b.variant_id))::int,
         public.kit_preco(b.cycle_id, b.variant_id),
         (SELECT pm.media_id FROM public.product_media pm WHERE pm.product_id = pr.id ORDER BY pm.position LIMIT 1),
         k.code
    FROM public.kit_balances b
    JOIN public.kit_cycles c ON c.id = b.cycle_id
    JOIN public.kits k ON k.id = c.kit_id
    JOIN public.product_variants v ON v.id = b.variant_id
    JOIN public.products pr ON pr.id = v.product_id
   WHERE public.has_role(auth.uid(),'consultora')
     AND c.consultora_party_id = public.my_party_id()
     AND c.status IN ('recebida','operacao')
     AND b.qty_available - public.pedidos_abertos_qtd(b.cycle_id, b.variant_id) > 0
   ORDER BY pr.name, v.label
$function$;

-- "A prazo" na venda = fiado: o pedido já fica aguardando pagamento, com a data combinada
CREATE OR REPLACE FUNCTION public.consultant_order_combinado_set(_order uuid, _forma text, _parcelas integer, _vencimento date)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE eu uuid := public.my_party_id(); o public.sales_orders; fiado boolean;
BEGIN
  IF auth.uid() IS NULL OR eu IS NULL OR NOT public.has_role(auth.uid(),'consultora') THEN RAISE EXCEPTION 'Acesso de consultora necessário.' USING errcode='42501'; END IF;
  SELECT * INTO o FROM public.sales_orders WHERE id = _order FOR UPDATE;
  IF o.id IS NULL OR o.consultora_party_id IS DISTINCT FROM eu THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
  IF o.status IN ('concluido','cancelado') THEN RAISE EXCEPTION 'Pedido já encerrado.'; END IF;
  IF _forma IS NOT NULL AND _forma NOT IN ('pix','credito','debito','dinheiro','a_prazo') THEN RAISE EXCEPTION 'Forma inválida.'; END IF;
  IF _parcelas IS NOT NULL AND (_parcelas < 1 OR _parcelas > 12) THEN RAISE EXCEPTION 'Parcelas inválidas.'; END IF;
  fiado := _forma = 'a_prazo' AND o.pay_installment_id IS NULL AND o.pay_method IS NULL AND o.payment_status = 'nao_iniciado';
  UPDATE public.sales_orders SET combinado_forma = _forma,
    combinado_parcelas = CASE WHEN _forma IN ('credito','a_prazo') THEN coalesce(_parcelas,1) END,
    combinado_vencimento = CASE WHEN _forma = 'a_prazo' THEN _vencimento END,
    pay_method = CASE WHEN fiado THEN 'depois' ELSE pay_method END,
    pay_due_date = CASE WHEN fiado THEN _vencimento ELSE pay_due_date END,
    payment_status = CASE WHEN fiado THEN 'pendente'::public.sales_payment_status ELSE payment_status END,
    status = CASE WHEN fiado AND status IN ('aguardando_atendimento','em_atendimento') THEN 'aguardando_pagamento'::public.sales_order_status ELSE status END,
    updated_at = now()
  WHERE id = _order;
  INSERT INTO public.sales_order_events (order_id, kind, actor_user_id, payload)
  VALUES (_order, 'combinado', auth.uid(), jsonb_build_object('forma',_forma,'parcelas',_parcelas,'vencimento',_vencimento));
  IF fiado THEN
    INSERT INTO public.sales_order_events (order_id, kind, from_status, to_status, actor_user_id, payload)
    VALUES (_order, 'pagamento.fiado', o.status::text, 'aguardando_pagamento', auth.uid(),
            jsonb_build_object('vencimento', _vencimento, 'valor_cents', o.subtotal_cents, 'venda_feita', true));
  END IF;
  RETURN jsonb_build_object('ok', true, 'fiado', fiado);
END $function$;

-- ajustes cirúrgicos em rotinas grandes (falha se o trecho esperado não existir)
DO $do$
DECLARE def text; novo text; r record;
BEGIN
  -- início do app: peças disponíveis sem as que já estão em pedido
  def := pg_get_functiondef('public.consultant_home()'::regprocedure);
  novo := replace(def, 'coalesce(sum(b.qty_available), 0) FROM kit_balances b JOIN kit_cycles k ON k.id = b.cycle_id',
    'coalesce(sum(greatest(b.qty_available - public.pedidos_abertos_qtd(b.cycle_id, b.variant_id), 0)), 0) FROM kit_balances b JOIN kit_cycles k ON k.id = b.cycle_id');
  IF novo = def THEN RAISE EXCEPTION 'consultant_home não tem o formato esperado.'; END IF;
  EXECUTE novo;

  -- conferência da maleta (tela da Lardan): vendas feitas pelo app, pagas ou no fiado
  def := pg_get_functiondef('public.kit_conciliacao(uuid)'::regprocedure);
  novo := replace(def, 'b.qty_incoming AS a_caminho',
    'b.qty_incoming AS a_caminho, least(public.pre_baixa_qtd_app(b.cycle_id, b.variant_id), b.qty_accepted) AS vendido_app');
  novo := replace(novo, '''vendido'', vendido, ''a_caminho'', a_caminho,', '''vendido'', vendido, ''vendido_app'', vendido_app, ''a_caminho'', a_caminho,');
  novo := replace(novo, '''a_caminho'', coalesce(sum(a_caminho),0),', '''a_caminho'', coalesce(sum(a_caminho),0), ''vendido_app'', coalesce(sum(vendido_app),0),');
  novo := replace(novo, '''vendas_disponiveis'', false', '''vendas_disponiveis'', true');
  novo := replace(novo, 'As vendas da consultora ainda não alimentam esta conferência.',
    'As vendas feitas no app (pagas ou no fiado) aparecem em "Vendidas pelo app" e viram venda comprovada no acerto.');
  IF novo = def OR position('vendido_app, ''a_caminho''' in novo) = 0 OR position('sum(vendido_app)' in novo) = 0
     OR position('AS vendido_app' in novo) = 0 OR position('''vendas_disponiveis'', true' in novo) = 0 THEN
    RAISE EXCEPTION 'kit_conciliacao não tem o formato esperado.';
  END IF;
  EXECUTE novo;

  -- mensagens: "paga(s) pelo app" agora inclui o fiado
  FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.prosrc LIKE '%venda(s) paga(s) pelo app%' LOOP
    def := pg_get_functiondef(r.oid);
    EXECUTE replace(def, 'venda(s) paga(s) pelo app', 'venda(s) feita(s) pelo app (paga ou fiado)');
  END LOOP;
END $do$;