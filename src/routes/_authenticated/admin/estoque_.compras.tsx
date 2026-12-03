/** 0462 — Estoque › Pedidos de compra: lista, filtros e pedido novo (do zero ou de uma nota). */
import * as React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { FileText, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton, StatusBadge, formatBRLFromCents } from "@/components/admin/ui";
import { EstoqueNav } from "@/components/admin/compras/EstoqueNav";
import { useCapabilities, can } from "@/lib/capabilities";
import { STATUS_PEDIDO, dataBR, pedidoSalvar, pedidosLista } from "@/lib/compras";

export const Route = createFileRoute("/_authenticated/admin/estoque_/compras")({
  component: PedidosPage,
  head: () => ({ meta: [{ title: "Pedidos de compra — Estoque LARDAN" }, { name: "robots", content: "noindex, nofollow" }] }),
});

const FILTROS: [string | null, string][] = [["abertos", "Em aberto"], ["rascunho", "Rascunhos"], ["aguardando", "Aguardando chegada"], ["parcial", "Chegou parte"], ["concluido", "Concluídos"], ["cancelado", "Cancelados"], [null, "Todos"]];
const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-2 pr-3 align-middle";

function PedidosPage() {
  const caps = useCapabilities();
  const podeOperar = can(caps, "stock.operate");
  const navigate = useNavigate();
  const [filtro, setFiltro] = React.useState<string | null>("abertos");
  const [texto, setTexto] = React.useState("");
  const [busca, setBusca] = React.useState("");
  React.useEffect(() => { const t = setTimeout(() => setBusca(texto), 350); return () => clearTimeout(t); }, [texto]);
  const q = useQuery({ queryKey: ["compras", "pedidos", filtro, busca], queryFn: () => pedidosLista(filtro, busca), placeholderData: keepPreviousData });
  const novo = useMutation({
    mutationFn: () => pedidoSalvar({ itens: [] }),
    onSuccess: (p) => void navigate({ to: "/admin/estoque/compras/$id", params: { id: p.id } }),
    onError: (e) => toast.error((e as Error).message),
  });
  const d = q.data;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="OPERAÇÃO · ESTOQUE" title="Pedidos de compra"
        description="O que a Lardan comprou, com o custo real. Ao conferir a chegada, o pedido conclui e dá entrada no estoque."
        actions={podeOperar ? (
          <div className="flex flex-wrap gap-3">
            <Link to="/admin/estoque/notas" className="admin-btn"><FileText aria-hidden className="mr-2 inline size-4" />Criar a partir de uma nota</Link>
            <button type="button" className="admin-btn-primary" disabled={novo.isPending} onClick={() => novo.mutate()}><Plus aria-hidden className="mr-2 inline size-4" />Novo pedido</button>
          </div>
        ) : undefined} />
      <EstoqueNav />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Rascunhos", d?.totais["rascunho"]], ["Aguardando chegada", d?.totais["aguardando"]], ["Chegou parte", d?.totais["parcial"]]].map(([r, v]) => (
          <div key={r as string} className="ledger-panel px-5 py-4"><p className="ledger-eyebrow">{r}</p><p className="mt-1 text-3xl font-bold tabular-nums">{v ?? "—"}</p></div>
        ))}
        {d?.ve_custo && <div className="ledger-panel px-5 py-4"><p className="ledger-eyebrow">A caminho (custo real)</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatBRLFromCents(Number(d.totais["valor_aberto_cents"] ?? 0))}</p></div>}
      </div>
      <Panel flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-6 py-4">
          {FILTROS.map(([k, r]) => (
            <button key={r} type="button" onClick={() => setFiltro(k)}
              className={filtro === k ? "rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-warm-ivory" : "rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ledger-muted hover:bg-surface-muted"}>{r}</button>
          ))}
          <label className="relative ml-auto min-w-[16rem] flex-1 sm:flex-none">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ledger-muted" />
            <input className="admin-input w-full pl-9" placeholder="PC-…, fornecedor, nº da nota ou peça" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
        </div>
        {q.error ? <div className="p-6"><ErrorState message={(q.error as Error).message} /></div>
          : !d ? <div className="space-y-2 p-6"><Skeleton className="h-10" /><Skeleton className="h-40" /></div>
          : !d.linhas.length ? <div className="p-6"><EmptyState title="Nenhum pedido aqui" description="Crie um pedido novo ou abra uma nota fiscal e clique em Criar pedido de compra." /></div>
          : (
            <div className="overflow-x-auto px-6 pb-4">
              <table className="w-full text-sm">
                <thead><tr>{["Pedido", "Fornecedor", "Nota", "Itens", "Peças", "Chegou", ...(d.ve_custo ? ["Valor"] : []), "Situação", "Criado"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody>{d.linhas.map((p) => (
                  <tr key={p.id} className="border-t border-line-soft">
                    <td className={td}><Link to="/admin/estoque/compras/$id" params={{ id: p.id }} className="font-bold text-ledger-text hover:underline">{p.codigo}</Link></td>
                    <td className={td}>{p.fornecedor ?? <span className="text-ledger-muted">sem fornecedor</span>}</td>
                    <td className={`${td} tabular-nums`}>{p.nota ? `NF ${p.nota}` : "—"}</td>
                    <td className={`${td} tabular-nums`}>{p.itens}</td>
                    <td className={`${td} tabular-nums`}>{p.pecas}</td>
                    <td className={`${td} tabular-nums`}>{p.recebidas ? `${p.recebidas} de ${p.pecas}` : "—"}</td>
                    {d.ve_custo && <td className={`${td} tabular-nums`}>{formatBRLFromCents(p.valor_cents ?? 0)}</td>}
                    <td className={td}><StatusBadge tone={STATUS_PEDIDO[p.status].tom}>{STATUS_PEDIDO[p.status].rotulo}</StatusBadge></td>
                    <td className={`${td} tabular-nums text-ledger-muted`}>{dataBR(p.criado_em)}{p.previsao ? <span className="block text-[11px]">previsto {dataBR(p.previsao)}</span> : null}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
      </Panel>
    </div>
  );
}
