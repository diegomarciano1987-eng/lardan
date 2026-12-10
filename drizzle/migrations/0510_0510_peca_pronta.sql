-- 0510 — peça pronta: produto comprado pronto do fornecedor.
-- Só pede fornecedor e preço de custo; a conta do banho e os campos do bruto não valem.
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS peca_pronta boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.products.peca_pronta IS 'Peça comprada pronta do fornecedor: custo informado direto, sem material bruto nem banho.';
GRANT SELECT (peca_pronta) ON public.products TO authenticated;

CREATE OR REPLACE FUNCTION public.products_custo_pelo_banho()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE pode boolean;
BEGIN
  -- camada só faz sentido para dourado e prata banhada
  IF NEW.banho_tipo IS NULL OR NEW.banho_tipo NOT IN ('dourado', 'prata_banhada') THEN NEW.banho_camada := NULL; END IF;

  IF coalesce(current_setting('lardan.custo_compra', true), '') = 'on' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND public.produto_tem_compras(NEW.id) THEN
    NEW.cost_price_cents := OLD.cost_price_cents;
    NEW.custo_pelo_banho := false;
    RETURN NEW;
  END IF;

  -- 0510: peça pronta nunca tem o custo calculado pelo banho
  IF NEW.peca_pronta THEN
    NEW.custo_pelo_banho := false;
    RETURN NEW;
  END IF;

  pode := NEW.custo_pelo_banho
          OR (TG_OP = 'INSERT' AND NEW.cost_price_cents IS NULL)
          OR (TG_OP = 'UPDATE' AND OLD.cost_price_cents IS NULL AND NOT OLD.custo_pelo_banho);
  IF pode AND NEW.raw_weight_grams IS NOT NULL AND NEW.banho_valor_grama_cents IS NOT NULL AND NEW.raw_piece_cost_cents IS NOT NULL THEN
    NEW.cost_price_cents := round(NEW.raw_weight_grams * NEW.banho_valor_grama_cents)::integer + NEW.raw_piece_cost_cents;
    NEW.custo_pelo_banho := true;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.produto_peca_pronta_definir(_product uuid, _pronta boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _p public.products%rowtype;
BEGIN
  IF NOT public.has_capability(auth.uid(), 'product.manage') THEN
    RAISE EXCEPTION 'Somente o perfil Master pode criar ou editar produtos.' USING errcode = '42501';
  END IF;
  UPDATE public.products SET peca_pronta = coalesce(_pronta, false)
   WHERE id = _product AND peca_pronta IS DISTINCT FROM coalesce(_pronta, false);
  SELECT * INTO _p FROM public.products WHERE id = _product;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado.' USING errcode = 'P0002'; END IF;
  RETURN jsonb_build_object('id', _p.id, 'peca_pronta', _p.peca_pronta, 'custo_pelo_banho', _p.custo_pelo_banho);
END $function$;
REVOKE ALL ON FUNCTION public.produto_peca_pronta_definir(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.produto_peca_pronta_definir(uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.product_publish_blockers(_id uuid)
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select array_remove(ARRAY[
    case when btrim(coalesce(p.name,'')) = '' then 'nome' end,
    case when btrim(coalesce(p.slug,'')) = '' then 'slug' end,
    case when btrim(coalesce(p.internal_code,'')) = '' then 'codigo_interno' end,
    case when exists (select 1 from products o where o.slug = p.slug and o.id <> p.id) then 'slug_duplicado' end,
    case when p.category_id is null then 'categoria' end,
    case when p.category_id is not null and not exists (
      select 1 from categories c where c.id = p.category_id and c.status = 'publicado'
    ) then 'categoria_nao_publicada' end,
    case when p.subcategory_id is null and exists (
      select 1 from categories s where s.parent_id = p.category_id and s.status = 'publicado'
    ) then 'subcategoria' end,
    case when p.subcategory_id is not null and not exists (
      select 1 from categories s where s.id = p.subcategory_id and s.parent_id = p.category_id
        and s.status = 'publicado'
    ) then 'subcategoria_invalida' end,
    case when not p.peca_pronta and btrim(coalesce(p.raw_material,'')) = '' then 'material_bruto' end,
    case when not p.peca_pronta and coalesce(p.raw_weight_grams,0) <= 0 then 'peso_bruto' end,
    case when p.raw_supplier_id is null then (case when p.peca_pronta then 'fornecedor' else 'fornecedor_bruto' end) end,
    case when not p.peca_pronta and coalesce(p.raw_piece_cost_cents,0) <= 0 then 'custo_bruto' end,
    case when coalesce(p.cost_price_cents,0) <= 0 then 'preco_custo' end,
    case when btrim(coalesce(p.measurements,'')) = '' then 'medidas' end,
    case when btrim(coalesce(p.short_description,'')) = '' then 'resumo' end,
    case when btrim(coalesce(p.description,'')) = '' then 'descricao' end,
    case when btrim(coalesce(p.care_instructions,'')) = '' then 'cuidados' end,
    case when btrim(coalesce(p.warranty_text,'')) = '' then 'garantia' end,
    case when btrim(coalesce(p.seo_title,'')) = '' then 'seo_titulo' end,
    case when btrim(coalesce(p.seo_description,'')) = '' then 'seo_descricao' end,
    case when not exists (
      select 1 from product_media pm join media_assets ma on ma.id = pm.media_id
       where pm.product_id = p.id and coalesce(ma.is_archived,false) = false
    ) then 'imagem' end,
    case when exists (
      select 1 from product_media pm join media_assets ma on ma.id = pm.media_id
       where pm.product_id = p.id and coalesce(ma.is_archived,false) = false
         and btrim(coalesce(ma.alt,'')) = ''
    ) then 'texto_alternativo' end,
    case when p.price_is_public and coalesce(p.price_cents,0) <= 0 then 'preco' end,
    case when not exists (
      select 1 from product_variants v where v.product_id = p.id and v.is_active
    ) then 'variante_ativa' end,
    case when exists (
      select 1 from product_variants v
       where v.product_id = p.id and v.is_active and (
         btrim(coalesce(v.label,'')) = ''
         or btrim(coalesce(v.sku,'')) = ''
         or btrim(coalesce(v.barcode,'')) = ''
         or (not p.peca_pronta and (
              v.plating_type_id is null
           or v.plating_supplier_id is null
           or coalesce(v.plating_material_cost_cents,0) <= 0
           or btrim(coalesce(v.varnish_name,'')) = ''
           or coalesce(v.varnish_cost_cents,0) <= 0
           or coalesce(v.finished_piece_cost_cents,0) <= 0))
         or (p.price_is_public and coalesce(v.price_cents, p.price_cents, 0) <= 0)
       )
    ) then 'variante_incompleta' end
  ], NULL)
  from products p where p.id = _id;
$function$;
