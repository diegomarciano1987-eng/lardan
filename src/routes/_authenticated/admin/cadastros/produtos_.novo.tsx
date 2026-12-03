import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ProdutoFicha } from "@/components/admin/ProdutoFicha";
import { useCapabilities } from "@/lib/capabilities";
import { SemPermissaoEditar } from "@/components/admin/SemPermissaoEditar";

interface Busca {
  /** 0455: referência do fornecedor já preenchida */
  ref?: string;
  /** 0455: cadastro de onde vêm categoria, banho, nome e fornecedor */
  copiar?: string;
}

export const Route = createFileRoute("/_authenticated/admin/cadastros/produtos_/novo")({
  validateSearch: (s: Record<string, unknown>): Busca => ({
    ...(typeof s["ref"] === "string" && s["ref"] ? { ref: s["ref"].slice(0, 60) } : {}),
    ...(typeof s["copiar"] === "string" && /^[0-9a-f-]{36}$/i.test(s["copiar"]) ? { copiar: s["copiar"] } : {}),
  }),
  component: NovoProduto,
  head: () => ({
    meta: [
      { title: "Novo produto — Administração LARDAN" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

/**
 * Abrir esta página não cria nada no banco: o produto só nasce no primeiro
 * "Salvar rascunho", que já devolve o código interno e leva para a ficha.
 */
function NovoProduto() {
  const caps = useCapabilities();
  const { ref, copiar } = Route.useSearch();
  const pode = caps.includes("product.manage");

  // 0455: etiqueta nova da mesma peça — reaproveita a identificação do cadastro de origem.
  const origem = useQuery({
    queryKey: ["produto-origem-recompra", copiar],
    enabled: pode && !!copiar,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("name, category_id, subcategory_id, collection_id, banho_tipo, banho_camada, raw_material, raw_weight_grams, raw_supplier_id, measurements")
        .eq("id", copiar!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (!pode) {
    return <SemPermissaoEditar voltar="/admin/cadastros/produtos" rotulo="Voltar aos produtos" />;
  }
  const o = origem.data;
  const inicial: Record<string, string> = {
    ...(ref ? { supplier_reference: ref.toUpperCase() } : {}),
    ...(o
      ? {
          name: o.name ?? "",
          category_id: o.category_id ?? "",
          subcategory_id: o.subcategory_id ?? "",
          collection_id: o.collection_id ?? "",
          banho_tipo: o.banho_tipo ?? "",
          banho_camada: o.banho_camada == null ? "" : String(o.banho_camada),
          raw_material: o.raw_material ?? "",
          raw_weight_grams: o.raw_weight_grams == null ? "" : String(o.raw_weight_grams),
          raw_supplier_id: o.raw_supplier_id ?? "",
          measurements: o.measurements ?? "",
        }
      : {}),
  };
  return (
    <div className="space-y-6">
      <Link to="/admin/cadastros/produtos" className="admin-btn w-fit">
        <ArrowLeft aria-hidden className="size-4" /> Voltar aos produtos
      </Link>
      {copiar ? (
        <p className="rounded-lg border border-line-soft bg-surface-muted px-4 py-3 text-sm text-ledger-text">
          Cadastro novo da mesma peça do fornecedor{ref ? ` (${ref.toUpperCase()})` : ""}: categoria, banho, nome e fornecedor vieram do cadastro
          anterior. Informe o novo preço de venda; a etiqueta e o código de barras são novos.
        </p>
      ) : null}
      {copiar && origem.isPending ? (
        <p className="text-sm text-ledger-muted">Carregando o cadastro de origem…</p>
      ) : (
        <ProdutoFicha id={null} {...(Object.keys(inicial).length ? { inicial } : {})} />
      )}
    </div>
  );
}
