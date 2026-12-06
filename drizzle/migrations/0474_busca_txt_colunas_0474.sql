-- 0474 — nessas tabelas a leitura é liberada coluna a coluna (custos/documentos ficam fora), então o campo
-- calculado por função de linha (0473) é recusado. Vira coluna gerada (só leitura, mantida pelo banco).
DROP FUNCTION IF EXISTS public.busca_txt(public.products);
DROP FUNCTION IF EXISTS public.busca_txt(public.product_variants);
DROP FUNCTION IF EXISTS public.busca_txt(public.suppliers);
DROP FUNCTION IF EXISTS public.busca_txt(public.business_entities);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS busca_txt text GENERATED ALWAYS AS (
  public.busca_norm(coalesce(name, '') || ' ' || coalesce(reference_code, '') || ' ' || coalesce(supplier_reference, '') || ' ' || coalesce(internal_code, '') || ' ' || coalesce(legacy_code, '') || ' ' || coalesce(barcode, '') || ' ' || coalesce(slug, '') || ' ' || coalesce(material, '') || ' ' || coalesce(short_description, ''))
) STORED;
ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS busca_txt text GENERATED ALWAYS AS (
  public.busca_norm(coalesce(label, '') || ' ' || coalesce(sku, '') || ' ' || coalesce(reference_code, '') || ' ' || coalesce(barcode, '') || ' ' || coalesce(legacy_code, ''))
) STORED;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS busca_txt text GENERATED ALWAYS AS (
  public.busca_norm(coalesce(name, '') || ' ' || coalesce(trade_name, '') || ' ' || coalesce(city, '') || ' ' || coalesce(contact_name, ''))
) STORED;
ALTER TABLE public.business_entities ADD COLUMN IF NOT EXISTS busca_txt text GENERATED ALWAYS AS (
  public.busca_norm(coalesce(legal_name, '') || ' ' || coalesce(trade_name, '') || ' ' || coalesce(city, ''))
) STORED;

CREATE INDEX IF NOT EXISTS products_busca_txt_trgm ON public.products USING gin (busca_txt gin_trgm_ops);
CREATE INDEX IF NOT EXISTS product_variants_busca_txt_trgm ON public.product_variants USING gin (busca_txt gin_trgm_ops);

GRANT SELECT (busca_txt) ON public.products, public.product_variants, public.suppliers, public.business_entities, public.parties TO authenticated;

NOTIFY pgrst, 'reload schema';