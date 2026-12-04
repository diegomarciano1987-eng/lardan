import { useEffect, useState } from "react";
import { FotoPeca } from "@/components/FotoPeca";
import { EtiquetaComQuantidade, EtiquetasBusca } from "@/components/admin/EtiquetasImprimir";
import { aroDaVariante } from "@/lib/anel-aro";
import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ProdutosVisaoGeral } from "@/components/admin/ProdutosVisaoGeral";
import { ProdutosPendencias } from "@/components/admin/ProdutosPendencias";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { can, useCapabilities } from "@/lib/capabilities";
import { lerCustos, rotuloBanho } from "@/lib/produto";
import { useColabEscopo } from "@/lib/colab-escopo";
import { expandirPorVariante, somarEstoque, type LinhaSaldo } from "@/lib/produtos-lista";
import {
  listPaged,
  centavosParaTexto,
  STATUS_OPTIONS,
} from "@/lib/catalog";

export const Route = createFileRoute("/_authenticated/admin/cadastros/produtos")({
  component: ProdutosPage,
  head: () => ({
    meta: [
      { title: "Produtos — Administração LARDAN" },
      { name: "description", content: "Catálogo e impressão de etiquetas de produtos LARDAN." },
      { property: "og:title", content: "Produtos — Administração LARDAN" },
      { property: "og:description", content: "Catálogo e impressão de etiquetas de produtos LARDAN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

interface ProdutoLinha {
  id: string;
  slug: string;
  name: string;
  legacy_code: string | null;
  supplier_reference: string | null;
  status: string;
  price_cents: number | null;
  price_is_public: boolean;
  category_id: string | null;
  collection_id: string | null;
  banho_tipo: string | null;
  reference_code: string | null;
}

/** Uma linha da lista = uma variante vendável (ou o produto, se ainda não tem variante). */
interface LinhaLista extends ProdutoLinha {
  chave: string;
  variantId: string | null;
  variante: string | null;
  barcode: string | null;
  referencia: string | null;
  precoLinha: number | null;
  totalVariantes: number;
}

interface VarianteLista {
  id: string;
  product_id: string;
  label: string;
  barcode: string | null;
  reference_code: string | null;
  price_cents: number | null;
  is_active: boolean;
}

const PAGE_SIZE = 20;

const tone = (status: string) =>
  status === "publicado" ? "success" : status === "arquivado" ? "neutral" : "warning";

function ProdutosPage() {
  const navigate = useNavigate();
  const caps = useCapabilities();
  const escopo = useColabEscopo();
  const colab = escopo.data?.colaboradora === true;
  const podeVerCustos = can(caps, "catalog.cost.view");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(0);
  const [status, setStatus] = useState("todos");
  const [categoria, setCategoria] = useState("todos");
  const [aba, setAba] = useState<"visao" | "lista" | "corrigir">("lista");
  const [pendenciaTipo, setPendenciaTipo] = useState<
    "sem_custo" | "sem_preco" | "sem_ncm" | "sem_referencia"
  >("sem_custo");

  // Vindo de "Novo cadastro": abre direto a ficha completa do novo produto.
  const buscaUrl = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
  useEffect(() => {
    if (buscaUrl?.['novo']) void navigate({ to: "/admin/cadastros/produtos/novo" });
  }, [buscaUrl, navigate]);

  const categorias = useQuery({
    queryKey: ["opcoes-categorias"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id, name").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Leitor de código de barras: termo único e sem espaços tenta achar a peça exata
  // (código de barras, referência da etiqueta, SKU ou código interno).
  const termoCodigo = busca.trim();
  const podeSerCodigo = termoCodigo.length >= 1 && !/\s/.test(termoCodigo);

  const leitura = useQuery({
    queryKey: ["product-barcode-lookup", termoCodigo],
    enabled: podeSerCodigo,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("barcode_lookup", { _code: termoCodigo });
      if (error) throw error;
      const r = data as { encontrado: boolean; product_id?: string } | null;
      return r?.encontrado ? (r.product_id ?? null) : null;
    },
  });

  const idExato = podeSerCodigo ? (leitura.data ?? null) : null;
  const aguardandoLeitura = podeSerCodigo && leitura.isPending;

  const query = useQuery({
    queryKey: ["products", busca, pagina, status, categoria, idExato],
    enabled: !aguardandoLeitura,
    queryFn: () =>
      listPaged<ProdutoLinha>({
        table: "products",
        select: "id, slug, name, legacy_code, supplier_reference, status, price_cents, price_is_public, category_id, collection_id, banho_tipo, reference_code",
        searchColumns: ["name", "slug", "legacy_code", "supplier_reference", "reference_code", "material", "short_description"],
        search: idExato ? "" : busca,
        page: idExato ? 0 : pagina,
        pageSize: PAGE_SIZE,
        orderBy: "created_at",
        excludeArchived: status !== "arquivado",
        filters: idExato
          ? { id: idExato }
          : { status, category_id: categoria },
      }),
  });

  // Custos nunca entram no select da lista: chegam só pela leitura autorizada
  // (product_costs_read), uma chamada por produto da página, e só para quem
  // tem catalog.cost.view (Master, Diretoria, Financeiro).
  const idsPagina = (query.data?.rows ?? []).map((r) => r.id);
  const custos = useQuery({
    queryKey: ["products-custos", idsPagina],
    enabled: podeVerCustos && idsPagina.length > 0,
    queryFn: async () => {
      const lidos = await Promise.all(
        idsPagina.map(async (pid) => {
          try {
            const c = await lerCustos(pid);
            return [pid, c.produto?.cost_price_cents ?? null] as const;
          } catch {
            return [pid, null] as const;
          }
        }),
      );
      return new Map(lidos);
    },
  });

  // Variantes dos produtos da página: cada variante vira uma linha própria.
  const variantes = useQuery({
    queryKey: ["products-variantes-lista", idsPagina],
    enabled: idsPagina.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_variants")
        .select("id, product_id, label, barcode, reference_code, price_cents, is_active")
        .in("product_id", idsPagina)
        .order("position")
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as VarianteLista[];
    },
  });

  // Quantidade em estoque (depósito/loja, fora de maletas), só para quem vê estoque.
  const podeVerEstoque = can(caps, "stock.view");
  const idsVariantes = (variantes.data ?? []).map((v) => v.id);
  const estoque = useQuery({
    queryKey: ["products-estoque-lista", idsVariantes],
    enabled: podeVerEstoque && idsVariantes.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_balances")
        .select("variant_id, quantity, reserved, locations!inner(kind)")
        .in("variant_id", idsVariantes);
      if (error) throw error;
      return somarEstoque((data ?? []) as unknown as LinhaSaldo[]);
    },
  });

  const linhas: LinhaLista[] = expandirPorVariante(query.data?.rows ?? [], variantes.data ?? []);

  const nomeCategoria = (id: string | null) =>
    categorias.data?.find((c) => c.id === id)?.name ?? "—";

  const columns: Column<LinhaLista>[] = [
    {
      key: "etiquetas",
      header: "Etiquetas",
      render: (r) => (
        <EtiquetaComQuantidade
          label={`Imprimir etiqueta de ${r.name}${r.variante ? ` · ${r.variante}` : ""}`}
          origens={[r.variantId ? { variantId: r.variantId } : { productId: r.id }]}
          anel={{ productId: r.id, nome: r.name, aro: aroDaVariante({ label: r.variante }) }}
        />
      ),
    },
    {
      key: "quantidade",
      header: "Quantidade",
      className: "text-right",
      render: (r) => {
        if (!podeVerEstoque) return <span className="text-ledger-muted">—</span>;
        if (!r.variantId) return <span className="num text-ledger-muted">0</span>;
        if (estoque.isLoading) return <span className="text-ledger-muted">…</span>;
        const s = estoque.data?.get(r.variantId);
        const disp = s?.disponivel ?? 0;
        return (
          <span
            className={`num font-semibold ${disp < 0 ? "text-destructive" : disp === 0 ? "text-ledger-muted" : ""}`}
            title={s ? `Em estoque: ${s.quantidade} · reservadas: ${s.reservado} · em maletas: ${s.maletas}` : "Sem saldo em estoque"}
          >
            {disp}
          </span>
        );
      },
    },
    { key: "foto", header: "Foto", render: (r) => <FotoProdutoLista produto={r} /> },
    {
      key: "name",
      header: "Produto",
      render: (r) => (
        <div className="min-w-0">
          <div>{r.name}</div>
          {r.totalVariantes > 1 || (r.variante && r.variante !== "Padrão") ? (
            <div className="text-xs text-ledger-muted">Variante: {r.variante}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: "legacy_code",
      header: "Referência · Barras",
      render: (r) => (
        <div className="num leading-tight">
          <div>{r.referencia ?? r.reference_code ?? r.legacy_code ?? "—"}</div>
          <div className={`text-xs ${r.barcode ? "text-ledger-muted" : "text-destructive"}`}>
            {r.barcode ?? (r.variantId ? "sem código de barras" : "")}
          </div>
          {r.supplier_reference ? (
            <div className="text-xs text-ledger-muted">Forn.: {r.supplier_reference}</div>
          ) : null}
        </div>
      ),
    },
    { key: "categoria", header: "Categoria", render: (r) => nomeCategoria(r.category_id) },
    { key: "banho", header: "Banho", render: (r) => rotuloBanho(r.banho_tipo) ?? "—" },
    {
      key: "preco",
      header: "Preço",
      className: "text-right",
      render: (r) =>
        r.precoLinha == null ? (
          "—"
        ) : (
          <span className="num">
            {centavosParaTexto(r.precoLinha)}
            {r.price_is_public ? "" : " (interno)"}
          </span>
        ),
    },
    ...(podeVerCustos
      ? [
          {
            key: "custo",
            header: "Custo",
            className: "text-right",
            render: (r: LinhaLista) => {
              const custo = custos.data?.get(r.id);
              return custo == null ? (
                "—"
              ) : (
                <span className="num">{centavosParaTexto(custo)}</span>
              );
            },
          } satisfies Column<LinhaLista>,
        ]
      : []),
    {
      key: "status",
      header: "Situação",
      render: (r) => <StatusBadge tone={tone(r.status)}>{r.status}</StatusBadge>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cadastros"
        title="Produtos"
        description="Ficha da peça, variantes vendáveis, imagens e publicação no site."
        actions={
          <>
          <EtiquetasBusca label="Imprimir etiquetas" />
          {can(caps, "product.manage") ? (
            <Link to="/admin/cadastros/produtos/novo" className="admin-btn border-champagne">
              <Plus aria-hidden className="size-4" /> Novo produto
            </Link>
          ) : null}
          </>
        }
      />

      <div className="flex w-fit gap-1 rounded-xl border border-line bg-line-soft/40 p-1">
        {([
          ["visao", "Visão geral"],
          ["lista", "Lista de produtos"],
          ["corrigir", "Cadastros a corrigir"],
        ] as const).filter(([valor]) => !colab || valor === "lista").map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            onClick={() => setAba(valor)}
            aria-pressed={aba === valor}
            className={
              aba === valor
                ? "rounded-lg bg-ledger-panel px-4 py-2 text-[0.8125rem] font-semibold text-ledger-text shadow-sm"
                : "rounded-lg px-4 py-2 text-[0.8125rem] font-medium text-ledger-muted transition hover:text-ledger-text"
            }
          >
            {rotulo}
          </button>
        ))}
      </div>

      {aba === "visao" && escopo.isSuccess && !colab && (
        <ProdutosVisaoGeral
          onAbrirPendencias={(tipo) => {
            setPendenciaTipo(tipo);
            setAba("corrigir");
          }}
        />
      )}

      {aba === "corrigir" && escopo.isSuccess && !colab && <ProdutosPendencias key={pendenciaTipo} tipoInicial={pendenciaTipo} />}

      {aba === "lista" && (
        <TooltipProvider delayDuration={120}>
          <DataTable<LinhaLista>
            columns={columns}
            rows={linhas}
            rowKey={(r) => r.chave}
            total={query.data?.total ?? 0}
            page={pagina}
            pageSize={PAGE_SIZE}
            onPageChange={setPagina}
            search={busca}
            onSearchChange={(v) => {
              setBusca(v);
              setPagina(0);
            }}
            searchPlaceholder="Leia o código de barras ou busque por nome, referência, referência do fornecedor ou material…"
            isLoading={query.isLoading || aguardandoLeitura}
            error={query.error}
            onRetry={() => void query.refetch()}
            onRowClick={(row) => void navigate({ to: "/admin/cadastros/produtos/$id", params: { id: row.id } })}
            filters={
              <div className="flex flex-wrap items-center gap-3">
                <SmartSelect
                  value={status}
                  onChange={(v) => {
                    setStatus(v);
                    setPagina(0);
                  }}
                  options={[{ value: "todos", label: "Todas as situações" }, ...STATUS_OPTIONS]}
                  placeholder="Situação"
                  className="w-52"
                />
                <SmartSelect
                  value={categoria}
                  onChange={(v) => {
                    setCategoria(v);
                    setPagina(0);
                  }}
                  options={[
                    { value: "todos", label: "Todas as categorias" },
                    ...(categorias.data ?? []).map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  placeholder="Categoria"
                  className="w-60"
                />
              </div>
            }
          />
        </TooltipProvider>
      )}
    </div>
  );
}

/** Amplia a foto sem mudar a altura da linha nem ser cortada pela rolagem da tabela. */
function FotoProdutoLista({ produto }: { produto: LinhaLista }) {
  const referencia =
    produto.referencia ?? produto.reference_code ?? produto.legacy_code ?? "Sem referência";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="block w-fit cursor-zoom-in rounded-lg outline-hidden focus-visible:ring-2 focus-visible:ring-champagne">
          <FotoPeca productId={produto.id} variantId={produto.variantId} alt={produto.name} />
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="right"
        align="center"
        sideOffset={16}
        collisionPadding={16}
        className="w-80 rounded-xl border border-line bg-ledger-panel p-3 text-ledger-text shadow-xl"
      >
        <FotoPeca
          productId={produto.id}
          variantId={produto.variantId}
          alt={produto.name}
          className="aspect-square w-full rounded-lg border border-line-soft bg-surface-muted object-contain"
          vazio={
            <div className="grid aspect-square w-full place-items-center rounded-lg bg-surface-muted text-sm text-ledger-muted">
              Sem foto cadastrada
            </div>
          }
        />
        <p className="mt-2 text-center text-xs font-semibold">
          {referencia} · {produto.name}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
