/**
 * 0462 — Estoque › Produtos: cada produto com saldo, o que está a caminho em pedidos de compra, custo, preço, margem e
 * última compra. "Novo produto" abre o cadastro único de produtos (o mesmo do catálogo — nada de cadastro paralelo).
 */
import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton, formatBRLFromCents } from "@/components/admin/ui";
import { EtiquetasImprimir } from "@/components/admin/EtiquetasImprimir";
import { EstoqueNav } from "@/components/admin/compras/EstoqueNav";
import { useCapabilities, can } from "@/lib/capabilities";
import { dataBR, produtosEstoque } from "@/lib/compras";
import { comercialProdutos } from "@/lib/estoque-comercial";

export const Route = createFileRoute("/_authenticated/admin/estoque_/produtos")({
  component: ProdutosPage,
  head: () => ({ meta: [{ title: "Produtos em estoque — Estoque LARDAN" }, { name: "robots", content: "noindex, nofollow" }] }),
});

const FILTROS: [string, string][] = [["todos", "Todos"], ["com_saldo", "Com saldo"], ["zerados", "Zerados"], ["a_caminho", "A caminho"], ["revisar", "Cadastro a completar"]];
const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-2 pr-3 align-middle";

function ProdutosPage() {
  const caps = useCapabilities();
  const [filtro, setFiltro] = React.useState("todos");
  const [texto, setTexto] = React.useState("");
  const [busca, setBusca] = React.useState("");
  React.useEffect(() => { const t = setTimeout(() => setBusca(texto), 350); return () => clearTimeout(t); }, [texto]);
  const q = useQuery({ queryKey: ["compras", "produtos", filtro, busca], queryFn: () => produtosEstoque(busca, filtro, null), placeholderData: keepPreviousData });
  const comercial = useQuery({ queryKey: ["estoque-comercial", "produtos-marcados"], queryFn: comercialProdutos, retry: false });
  const marcados = new Map((comercial.data ?? []).map((c) => [c.product_id, c]));
  const d = q.data;
  const totais = d?.totais;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="OPERAÇÃO · ESTOQUE" title="Produtos em estoque"
        description="Saldo, o que está a caminho nos pedidos de compra, custo real e preço de cada produto."
        actions={can(caps, "product.manage") ? <Link to="/admin/cadastros/produtos/novo" className="admin-btn-primary"><Plus aria-hidden className="mr-2 inline size-4" />Novo produto</Link> : undefined} />
      <EstoqueNav />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[["Produtos", totais?.["produtos"]], ["Com saldo", totais?.["com_saldo"]], ["Peças em estoque", totais?.["pecas"]], ["A caminho", totais?.["a_caminho"]]].map(([r, v]) => (
          <div key={r as string} className="ledger-panel px-5 py-4"><p className="ledger-eyebrow">{r}</p><p className="mt-1 text-3xl font-bold tabular-nums">{v == null ? "—" : Number(v).toLocaleString("pt-BR")}</p></div>
        ))}
        {d?.ve_custo && <div className="ledger-panel px-5 py-4"><p className="ledger-eyebrow">Estoque a custo</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatBRLFromCents(Number(totais?.["valor_custo_cents"] ?? 0))}</p></div>}
      </div>
      <Panel flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-6 py-4">
          {FILTROS.map(([k, r]) => (
            <button key={k} type="button" onClick={() => setFiltro(k)}
              className={filtro === k ? "rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-warm-ivory" : "rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ledger-muted hover:bg-surface-muted"}>
              {r}{k !== "todos" && totais?.[k] != null ? ` (${totais[k]})` : ""}</button>
          ))}
          <label className="relative ml-auto min-w-[16rem] flex-1 sm:flex-none">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ledger-muted" />
            <input className="admin-input w-full pl-9" placeholder="Nome, referência, código de barras ou ref. do fornecedor" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
        </div>
        {q.error ? <div className="p-6"><ErrorState message={(q.error as Error).message} /></div>
          : !d ? <div className="space-y-2 p-6"><Skeleton className="h-10" /><Skeleton className="h-60" /></div>
          : !d.linhas.length ? <div className="p-6"><EmptyState title="Nenhum produto" description="Mude o filtro ou a busca." /></div>
          : (
            <div className="overflow-x-auto px-6 pb-4">
              <table className="w-full text-sm">
                <thead><tr>{["Produto", "Ref. fornecedor", "Categoria", "Saldo", "A caminho", "Preço", ...(d.ve_custo ? ["Custo", "Margem"] : []), "Última compra", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody>{d.linhas.map((p) => {
                  const ec = marcados.get(p.id);
                  const margem = d.ve_custo && p.custo_cents && p.preco_cents ? ((p.preco_cents - p.custo_cents) * 100) / p.custo_cents : null;
                  return (
                    <tr key={p.id} className="border-t border-line-soft">
                      <td className={td}><Link to="/admin/cadastros/produtos/$id" params={{ id: p.id }} className="font-medium hover:underline">{p.nome}</Link>
                        <span className="block text-[11px] text-ledger-muted">{ec ? <Link to="/admin/estoque/comercial" data-testid="selo-estoque-comercial" className="mr-1 rounded-full bg-champagne/15 px-2 py-0.5 font-semibold text-ledger-text hover:underline">Estoque comercial · {ec.saldo.toLocaleString("pt-BR")} un.</Link> : null}{p.referencia ?? ""}{p.revisar ? <span className="ml-1 text-warning">· completar cadastro</span> : null}</span></td>
                      <td className={`${td} font-mono text-xs`}>{p.ref_fornecedor ?? "—"}{p.fornecedor ? <span className="block font-sans text-[11px] text-ledger-muted">{p.fornecedor}</span> : null}</td>
                      <td className={td}>{p.categoria ?? "—"}</td>
                      <td className={`${td} tabular-nums font-semibold ${p.saldo <= 0 ? "text-ledger-muted" : ""}`}>{p.saldo}</td>
                      <td className={`${td} tabular-nums`}>{p.a_caminho ? <Link to="/admin/estoque/compras" className="text-champagne hover:underline">{p.a_caminho}</Link> : "—"}</td>
                      <td className={`${td} tabular-nums`}>{p.preco_cents != null ? formatBRLFromCents(p.preco_cents) : "—"}</td>
                      {d.ve_custo && <td className={`${td} tabular-nums`}>{p.custo_cents != null ? formatBRLFromCents(p.custo_cents) : "—"}</td>}
                      {d.ve_custo && <td className={`${td} tabular-nums`}>{margem == null ? "—" : `${margem.toFixed(0)}%`}</td>}
                      <td className={`${td} tabular-nums text-ledger-muted`}>{dataBR(p.ultima_compra)}</td>
                      <td className={td}>{p.variant_id && <EtiquetasImprimir compact label={`Etiquetas de ${p.nome}`} origens={[{ productId: p.id }]} anel={{ productId: p.id, nome: p.nome }} />}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
      </Panel>
    </div>
  );
}
