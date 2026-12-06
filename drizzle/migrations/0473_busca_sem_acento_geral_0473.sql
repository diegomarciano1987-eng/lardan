-- 0473 — Busca sem acento em todo o sistema.
-- 1) Campo calculado busca_txt(<tabela>) para as buscas feitas direto pela tela (sem acento, minúsculo).
--    Não cria coluna nem altera linhas: é só leitura sobre a linha que a pessoa já pode ver (RLS intacta).
-- 2) Rotinas de lista/conciliação que comparavam nome com ILIKE '%'||termo||'%' passam a usar
--    public.busca_casa (sem acento, qualquer ordem de palavras). Nenhum valor, permissão ou regra muda.

CREATE OR REPLACE FUNCTION public.busca_txt(r public.products) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.name, '') || ' ' || coalesce(r.reference_code, '') || ' ' || coalesce(r.supplier_reference, '') || ' ' || coalesce(r.internal_code, '') || ' ' || coalesce(r.legacy_code, '') || ' ' || coalesce(r.barcode, '') || ' ' || coalesce(r.slug, '') || ' ' || coalesce(r.material, '') || ' ' || coalesce(r.short_description, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.product_variants) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.label, '') || ' ' || coalesce(r.sku, '') || ' ' || coalesce(r.reference_code, '') || ' ' || coalesce(r.barcode, '') || ' ' || coalesce(r.legacy_code, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.suppliers) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.name, '') || ' ' || coalesce(r.trade_name, '') || ' ' || coalesce(r.tax_id, '') || ' ' || coalesce(r.city, '') || ' ' || coalesce(r.contact_name, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.consultant_clients) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.nome, '') || ' ' || coalesce(r.telefone, '') || ' ' || coalesce(r.instagram, '') || ' ' || coalesce(r.email, '') || ' ' || coalesce(r.preferencias, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.categories) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.name, '') || ' ' || coalesce(r.slug, '') || ' ' || coalesce(r.description, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.collections) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.name, '') || ' ' || coalesce(r.slug, '') || ' ' || coalesce(r.description, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.locations) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.code, '') || ' ' || coalesce(r.name, '') || ' ' || coalesce(r.city, '') || ' ' || coalesce(r.address, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.business_entities) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.legal_name, '') || ' ' || coalesce(r.trade_name, '') || ' ' || coalesce(r.tax_id, '') || ' ' || coalesce(r.city, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.leads) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.full_name, '') || ' ' || coalesce(r.protocol, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.contact_requests) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.full_name, '') || ' ' || coalesce(r.protocol, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.financial_accounts) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.nome, '') || ' ' || coalesce(r.apelido, '') || ' ' || coalesce(r.banco, '')) $f$;

CREATE OR REPLACE FUNCTION public.busca_txt(r public.pages) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$ SELECT public.busca_norm(coalesce(r.title, '') || ' ' || coalesce(r.slug, '')) $f$;

DO $g$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['products','product_variants','suppliers','consultant_clients','categories','collections','locations','business_entities','leads','contact_requests','financial_accounts','pages'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.busca_txt(public.%I) FROM PUBLIC, anon', t);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.busca_txt(public.%I) TO authenticated, service_role', t);
  END LOOP;
END
$g$;

DO $mig$
DECLARE
  r record; d text; n text;
  p constant text := '(?:[^()]|\((?:[^()]|\([^()]*\))*\))*';
  rx text;
BEGIN
  rx := '((?:coalesce|concat_ws|public\.pedido_compra_codigo)\(' || p || '\)|[a-z_][a-z0-9_.]*(?:::text)?)'
     || '\s+ilike\s+''%''\s*\|\|\s*'
     || '(btrim\(\s*[a-z_][a-z0-9_]*\s*\)|\([a-z_]+\s*->>\s*''[a-z_]+''\)|[a-z_][a-z0-9_.]*)'
     || '\s*\|\|\s*''%''';
  FOR r IN
    SELECT pr.oid, pr.proname FROM pg_proc pr JOIN pg_namespace s ON s.oid = pr.pronamespace
     WHERE s.nspname = 'public' AND pr.proname = ANY (ARRAY[
       'acertos_lista','acertos_resultado','catalog_pendencias','comissoes_consultoras','contab_notas',
       'estoque_produtos_lista','fin_account_cockpit','fin_classificacoes','fin_mesa_baixas_existentes',
       'fin_mesa_transferencias','fin_statement_lines_list','legado_pendencias_vinculo','legado_remessas_lista',
       'maleta_movimentos_lista','maletas_individuais_buscar','nfe_recebidas_lista','pedidos_compra_lista',
       'public_catalog_browse','public_catalog_list','remessa_consultoras_sem_praca','remessas_buscar',
       'showcase_list','smalldata_acertos','stock_balances_list','stock_movements_list',
       'stock_reservations_list','venda_teste_buscar','vendas_lista'])
  LOOP
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, rx, 'public.busca_casa(\1, \2)', 'gi');
    IF n IS DISTINCT FROM d THEN EXECUTE n; END IF;
  END LOOP;
END
$mig$;

NOTIFY pgrst, 'reload schema';