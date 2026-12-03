-- 0456 — produto_ref_fornecedor_buscar considera também os produtos de demonstração.
CREATE OR REPLACE FUNCTION public.produto_ref_fornecedor_buscar(_ref text, _exceto uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n text := upper(btrim(coalesce(_ref, ''))); _custos boolean; _estoque boolean;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'catalog.view') THEN
    RAISE EXCEPTION 'Seu perfil não tem acesso ao cadastro de produtos.' USING errcode = '42501';
  END IF;
  IF n = '' THEN RETURN '[]'::jsonb; END IF;
  _custos := public.can_view_costs(auth.uid());
  _estoque := public.has_capability(auth.uid(), 'stock.view');
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'nome', p.name, 'referencia', p.reference_code, 'codigo_legado', p.legacy_code,
      'status', p.status, 'preco_cents', p.price_cents, 'criado_em', p.created_at,
      'sem_estoque', e.est = 0,
      'estoque', CASE WHEN _estoque THEN e.est END,
      'custo_cents', CASE WHEN _custos THEN p.cost_price_cents END,
      'entradas', CASE WHEN _custos THEN (SELECT count(*) FROM public.produto_compras c
                        WHERE c.product_id = p.id AND c.tipo = 'compra' AND c.estornada_em IS NULL) END)
      ORDER BY p.created_at DESC), '[]'::jsonb)
    FROM public.products p
    CROSS JOIN LATERAL (SELECT public.produto_estoque_total(p.id) AS est) e
   WHERE upper(btrim(p.supplier_reference)) = n
     AND (_exceto IS NULL OR p.id <> _exceto));
END $$;