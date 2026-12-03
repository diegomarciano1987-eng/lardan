-- 0462c — Fornecedores para o pedido de compra. A tabela suppliers não tem acesso direto pelo navegador (só quem
-- gerencia parceiros), então o campo "Fornecedor" do pedido ficava vazio. Leitura protegida por stock.view.
CREATE OR REPLACE FUNCTION public.compras_fornecedores()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.compras_exigir('ver');
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'tax_id', s.tax_id) ORDER BY s.name), '[]'::jsonb)
            FROM (SELECT id, name, tax_id FROM public.suppliers WHERE is_active ORDER BY name LIMIT 2000) s);
END $$;
REVOKE ALL ON FUNCTION public.compras_fornecedores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compras_fornecedores() TO authenticated, service_role;