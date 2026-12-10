CREATE OR REPLACE FUNCTION public.comercial_pode(_acao text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
     AND (public.is_staff(auth.uid()) OR public.meu_acesso_colab())
     AND CASE _acao
    WHEN 'ver' THEN public.has_capability(auth.uid(),'stock.view') OR public.has_capability(auth.uid(),'kit.manage') OR public.has_capability(auth.uid(),'kit.view')
    WHEN 'gerir' THEN public.has_capability(auth.uid(),'stock.operate')
    WHEN 'ajustar' THEN public.has_capability(auth.uid(),'stock.adjust')
    WHEN 'maleta' THEN public.has_capability(auth.uid(),'kit.manage')
    ELSE false END IS TRUE
$$;

CREATE OR REPLACE FUNCTION public.consultora_consumo_comercial(_party uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE custo boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.is_staff(auth.uid()) OR public.meu_acesso_colab())
     OR NOT (public.cob_pode(auth.uid()) IS TRUE OR public.has_capability(auth.uid(),'registry.finance.view') IS TRUE
       OR public.has_capability(auth.uid(),'stock.view') IS TRUE
       OR (public.has_capability(auth.uid(),'kit.view') IS TRUE AND public.colab_party_ok(_party) IS TRUE)) THEN
    RAISE EXCEPTION 'Sem permissão para ver o consumo comercial.' USING errcode='42501';
  END IF;
  custo := public.has_capability(auth.uid(),'stock.cost.view') IS TRUE;
  RETURN (WITH base AS (
      SELECT m.*, i.nome, i.codigo, i.unidade, i.tipo AS item_tipo, k.code AS maleta, r.numero AS remessa,
             EXISTS (SELECT 1 FROM public.comercial_movimentos e WHERE e.estorno_de = m.id) AS estornado
        FROM public.comercial_movimentos m JOIN public.comercial_itens i ON i.id = m.item_id
        LEFT JOIN public.kit_cycles c ON c.id = m.cycle_id LEFT JOIN public.kits k ON k.id = c.kit_id LEFT JOIN public.remessas r ON r.id = c.remessa_id
       WHERE m.tipo = 'consumo' AND (m.party_id = _party OR c.consultora_party_id = _party))
    SELECT jsonb_build_object('ve_custo', custo,
      'total_itens', coalesce((SELECT -sum(quantidade) FROM base WHERE NOT estornado), 0),
      'total_custo_cents', CASE WHEN custo THEN coalesce((SELECT -sum(quantidade * custo_unit_cents) FROM base WHERE NOT estornado), 0) END,
      'por_item', coalesce((SELECT jsonb_agg(x ORDER BY x.quantidade DESC) FROM (SELECT nome AS item, codigo, unidade, -sum(quantidade) AS quantidade,
            CASE WHEN custo THEN -sum(quantidade * custo_unit_cents) END AS custo_cents FROM base WHERE NOT estornado GROUP BY nome, codigo, unidade) x), '[]'::jsonb),
      'linhas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'created_at', created_at, 'item', nome, 'codigo', codigo, 'unidade', unidade,
            'quantidade', -quantidade, 'custo_cents', CASE WHEN custo THEN -quantidade * custo_unit_cents END, 'cycle_id', cycle_id,
            'maleta', maleta, 'remessa', remessa, 'observacao', observacao, 'estornado', estornado,
            'autor', (SELECT pr.display_name FROM public.profiles pr WHERE pr.id = base.actor_user_id)) ORDER BY created_at DESC) FROM base), '[]'::jsonb)));
END $$;