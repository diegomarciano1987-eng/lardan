/**
 * 0462 — Pedido de compra: o Daniel corrige o que a nota trouxe (nome, quantidade, custo real), vincula cada item a um
 * produto do estoque ou cria um novo, e confere a chegada. Ao conferir, as peças entram no estoque (entrada/compra) e o
 * custo real vira o custo médio do produto. Depois, imprime as etiquetas das peças que chegaram.
 */
import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Link2, Loader2, PackageCheck, PackagePlus, Plus, Save, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ErrorState, PageHeader, Panel, Skeleton, StatusBadge, formatBRLFromCents, formatDateTime } from "@/components/admin/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { DateField } from "@/components/premium/DateField";
import { EtiquetasImprimir } from "@/components/admin/EtiquetasImprimir";
import { EstoqueNav } from "@/components/admin/compras/EstoqueNav";
import { supabase } from "@/integrations/supabase/client";
import { buscarPecas, listStockLocations, type PecaBuscada } from "@/lib/stock";
import { centavosParaTexto, parseCentavos } from "@/lib/catalog";
import {
  STATUS_PEDIDO, dataBR, formatarCnpj, fornecedoresOpcoes, pedidoCancelar, pedidoConfirmar, pedidoDetalhe, pedidoItemNovoProduto, pedidoReceber, pedidoSalvar,
  type Pedido, type PedidoItem,
} from "@/lib/compras";

export const Route = createFileRoute("/_authenticated/admin/estoque_/compras_/$id")({
  component: PedidoPage,
  head: () => ({ meta: [{ title: "Pedido de compra — Estoque LARDAN" }, { name: "robots", content: "noindex, nofollow" }] }),
});

interface Linha {
  chave: string; id?: string | undefined; variant_id: string | null; produto: string | null; variante: string | null; referencia: string | null;
  descricao: string; quantidade: string; custo: string; qtd_recebida: number; item?: PedidoItem | undefined;
}
const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-2 pr-3 align-top";
const brl4 = (c: number | null | undefined) => (c == null ? "—" : (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const deItem = (i: PedidoItem): Linha => ({
  chave: i.id, id: i.id, variant_id: i.variant_id, produto: i.produto, variante: i.variante, referencia: i.referencia, descricao: i.descricao,
  quantidade: String(i.quantidade), custo: centavosParaTexto(i.custo_unit_cents), qtd_recebida: i.qtd_recebida, item: i,
});

function PedidoPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["compras", "pedido", id], queryFn: () => pedidoDetalhe(id) });
  const p = q.data;
  const [linhas, setLinhas] = React.useState<Linha[]>([]);
  const [cab, setCab] = React.useState<{ supplier_id: string; local_id: string; previsao: string; observacao: string }>({ supplier_id: "", local_id: "", previsao: "", observacao: "" });
  const [sujo, setSujo] = React.useState(false);
  const [novoProduto, setNovoProduto] = React.useState<Linha | null>(null);
  const [receber, setReceber] = React.useState(false);
  const [cancelar, setCancelar] = React.useState<string | null>(null);
  const forn = useQuery({ queryKey: ["compras", "fornecedores"], queryFn: fornecedoresOpcoes, staleTime: 300_000 });
  const locais = useQuery({ queryKey: ["stock", "locations"], queryFn: listStockLocations, staleTime: 300_000 });

  const carregar = React.useCallback((x: Pedido) => {
    setLinhas(x.itens.map(deItem));
    setCab({ supplier_id: x.fornecedor?.id ?? "", local_id: x.local?.id ?? "", previsao: x.previsao ?? "", observacao: x.observacao ?? "" });
    setSujo(false);
  }, []);
  React.useEffect(() => { if (p && !sujo) carregar(p); }, [p]); // eslint-disable-line react-hooks/exhaustive-deps

  const aberto = p ? !["concluido", "cancelado"].includes(p.status) : false;
  const editavel = !!p && aberto && p.pode_operar;
  const mexe = (chave: string, m: Partial<Linha>) => { setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...m } : l))); setSujo(true); };

  const salvar = useMutation({
    mutationFn: async () => {
      const itens = linhas.map((l, n) => {
        const qtd = Number(l.quantidade.replace(/\D/g, ""));
        if (!qtd) throw new Error(`Linha ${n + 1}: informe a quantidade.`);
        if (!l.descricao.trim() && !l.variant_id) throw new Error(`Linha ${n + 1}: informe o nome ou vincule a um produto.`);
        return { id: l.id, variant_id: l.variant_id, descricao: l.descricao.trim(), quantidade: qtd, ...(p?.ve_custo ? { custo_unit_cents: parseCentavos(l.custo) } : {}) };
      });
      return pedidoSalvar({ id, supplier_id: cab.supplier_id || null, local_id: cab.local_id || null, previsao: cab.previsao || null, observacao: cab.observacao, itens });
    },
    onSuccess: (x) => { qc.setQueryData(["compras", "pedido", id], x); carregar(x); toast.success("Pedido salvo."); void qc.invalidateQueries({ queryKey: ["compras", "pedidos"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const confirmar = useMutation({
    mutationFn: async () => { if (sujo) await salvar.mutateAsync(); return pedidoConfirmar(id); },
    onSuccess: (x) => { qc.setQueryData(["compras", "pedido", id], x); carregar(x); toast.success("Pedido confirmado: aguardando a chegada."); void qc.invalidateQueries({ queryKey: ["compras", "pedidos"] }); void qc.invalidateQueries({ queryKey: ["compras", "notas"] }); void qc.invalidateQueries({ queryKey: ["compras", "produtos"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const cancelarM = useMutation({
    mutationFn: () => pedidoCancelar(id, cancelar ?? ""),
    onSuccess: (x) => { qc.setQueryData(["compras", "pedido", id], x); carregar(x); setCancelar(null); toast.success("Pedido cancelado (fica guardado)."); void qc.invalidateQueries({ queryKey: ["compras", "pedidos"] }); void qc.invalidateQueries({ queryKey: ["compras", "notas"] }); void qc.invalidateQueries({ queryKey: ["compras", "produtos"] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  if (q.error) return <ErrorState message={(q.error as Error).message} />;
  if (!p) return <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-96" /></div>;

  const pecas = linhas.reduce((s, l) => s + (Number(l.quantidade) || 0), 0);
  const valor = linhas.reduce((s, l) => s + (Number(l.quantidade) || 0) * (parseCentavos(l.custo) ?? 0), 0);
  const semProduto = linhas.filter((l) => !l.variant_id).length;
  const semCusto = linhas.filter((l) => !(parseCentavos(l.custo) ?? 0)).length;
  const st = STATUS_PEDIDO[p.status];

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="ESTOQUE · PEDIDO DE COMPRA" title={p.codigo}
        description={p.nota ? `Da NF-e nº ${p.nota.numero ?? "—"} de ${p.nota.emitente_nome ?? "fornecedor"} (${dataBR(p.nota.data_emissao)})` : "Pedido sem nota fiscal ligada"}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge tone={st.tom}>{st.rotulo}{p.concluido_com_faltas ? " com faltas" : ""}</StatusBadge>
            {editavel && <button type="button" className="admin-btn" disabled={!sujo || salvar.isPending} onClick={() => salvar.mutate()}>{salvar.isPending ? <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" /> : <Save aria-hidden className="mr-2 inline size-4" />}Salvar</button>}
            {editavel && p.status === "rascunho" && <button type="button" className="admin-btn" disabled={confirmar.isPending} onClick={() => confirmar.mutate()}><CheckCircle2 aria-hidden className="mr-2 inline size-4" />Confirmar pedido</button>}
            {aberto && p.pode_receber && <button type="button" className="admin-btn-primary" disabled={sujo} title={sujo ? "Salve antes de conferir" : undefined} onClick={() => setReceber(true)}><PackageCheck aria-hidden className="mr-2 inline size-4" />Conferir chegada</button>}
          </div>
        } />
      <EstoqueNav />
      <div className="flex items-center justify-between gap-3 text-sm">
        <Link to="/admin/estoque/compras" className="text-ledger-muted hover:underline">← Todos os pedidos</Link>
        {sujo && <span className="font-semibold text-warning">Alterações não salvas</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Fornecedor e entrega" className="lg:col-span-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block text-xs font-semibold text-ledger-muted">Fornecedor</span>
              <SmartSelect disabled={!editavel} value={cab.supplier_id} onChange={(v) => { setCab((c) => ({ ...c, supplier_id: v })); setSujo(true); }} placeholder="Escolha o fornecedor"
                options={[
                  // o fornecedor do pedido aparece mesmo se estiver inativo no cadastro
                  ...(p.fornecedor && !(forn.data ?? []).some((f) => f.id === p.fornecedor!.id) ? [{ value: p.fornecedor.id, label: p.fornecedor.cnpj ? `${p.fornecedor.nome} · ${formatarCnpj(p.fornecedor.cnpj)}` : p.fornecedor.nome }] : []),
                  ...(forn.data ?? []).map((f) => ({ value: f.id, label: f.tax_id ? `${f.name} · ${formatarCnpj(f.tax_id)}` : f.name })),
                ]} />
            </label>
            <label className="text-sm"><span className="mb-1 block text-xs font-semibold text-ledger-muted">Entra no local</span>
              <SmartSelect disabled={!editavel} value={cab.local_id} onChange={(v) => { setCab((c) => ({ ...c, local_id: v })); setSujo(true); }} placeholder="Depósito"
                options={(locais.data ?? []).map((l) => ({ value: l.id, label: `${l.name} (${l.code})` }))} />
            </label>
            <label className="text-sm"><span className="mb-1 block text-xs font-semibold text-ledger-muted">Previsão de chegada</span>
              <DateField disabled={!editavel} className="w-full" shortcuts={false}
                value={/^\d{4}-\d{2}-\d{2}$/.test(cab.previsao) ? new Date(`${cab.previsao}T12:00:00`) : undefined}
                onChange={(d) => { setCab((c) => ({ ...c, previsao: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "" })); setSujo(true); }} />
            </label>
            <label className="text-sm"><span className="mb-1 block text-xs font-semibold text-ledger-muted">Observação</span>
              <input disabled={!editavel} className="admin-input w-full" value={cab.observacao} onChange={(e) => { setCab((c) => ({ ...c, observacao: e.target.value })); setSujo(true); }} />
            </label>
          </div>
        </Panel>
        <Panel title="Resumo">
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-ledger-muted">Itens</dt><dd className="text-right font-semibold tabular-nums">{linhas.length}</dd>
            <dt className="text-ledger-muted">Peças</dt><dd className="text-right font-semibold tabular-nums">{pecas.toLocaleString("pt-BR")}</dd>
            <dt className="text-ledger-muted">Já chegaram</dt><dd className="text-right font-semibold tabular-nums">{p.totais.recebidas}</dd>
            {p.ve_custo && <><dt className="text-ledger-muted">Custo real do pedido</dt><dd className="text-right text-lg font-bold tabular-nums">{formatBRLFromCents(valor)}</dd></>}
            {p.ve_custo && p.totais.valor_nota_cents ? <><dt className="text-ledger-muted">Valor na nota</dt><dd className="text-right tabular-nums text-ledger-muted">{formatBRLFromCents(p.totais.valor_nota_cents)}</dd></> : null}
          </dl>
          {(semProduto > 0 || (p.ve_custo && semCusto > 0)) && aberto && (
            <p className="mt-3 rounded-[10px] bg-warning/10 px-3 py-2 text-xs text-warning">
              {semProduto > 0 && `${semProduto} item(ns) sem produto do estoque. `}{p.ve_custo && semCusto > 0 && `${semCusto} sem custo real. `}Isso precisa estar certo antes de conferir a chegada.
            </p>
          )}
          {p.cancelado_motivo && <p className="mt-3 text-xs text-destructive">Cancelado: {p.cancelado_motivo}</p>}
        </Panel>
      </div>

      <Panel title="Itens do pedido" flush action={editavel ? <AdicionarItem onEscolher={(x) => { setLinhas((ls) => [...ls, { chave: crypto.randomUUID(), variant_id: x.id, produto: x.produto, variante: x.label, referencia: x.referencia, descricao: x.produto, quantidade: "1", custo: "", qtd_recebida: 0 }]); setSujo(true); }} onVazio={() => { setLinhas((ls) => [...ls, { chave: crypto.randomUUID(), variant_id: null, produto: null, variante: null, referencia: null, descricao: "", quantidade: "1", custo: "", qtd_recebida: 0 }]); setSujo(true); }} /> : undefined}>
        {!linhas.length ? <p className="px-6 py-8 text-center text-sm text-ledger-muted">Nenhum item. Use “Adicionar item” ou crie o pedido a partir de uma nota fiscal.</p> : (
          <div className="overflow-x-auto px-6 pb-4">
            <table className="w-full text-sm">
              <thead><tr>{["#", "Na nota fiscal", "Produto do estoque", "Nome", "Qtd", ...(p.ve_custo ? ["Custo real (un.)", "Subtotal"] : []), "Chegou", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>{linhas.map((l, n) => {
                const travado = l.qtd_recebida > 0;
                const i = l.item;
                return (
                  <tr key={l.chave} className="border-t border-line-soft">
                    <td className={`${td} tabular-nums text-ledger-muted`}>{n + 1}</td>
                    <td className={`${td} max-w-[15rem] text-xs text-ledger-muted`}>
                      {i?.nfe_descricao ? <>
                        <span className="block text-ledger-text">{i.nfe_descricao}</span>
                        <span className="block font-mono">{i.nfe_codigo ?? ""}{i.nfe_ean ? ` · EAN ${i.nfe_ean}` : ""}</span>
                        <span className="block">{Number(i.nfe_quantidade ?? 0).toLocaleString("pt-BR")} {i.nfe_unidade ?? ""}{p.ve_custo && i.nfe_valor_unit_cents != null ? ` × ${brl4(i.nfe_valor_unit_cents)}` : ""}</span>
                      </> : "—"}
                    </td>
                    <td className={`${td} min-w-[13rem]`}>
                      {l.variant_id ? (
                        <span className="block">
                          <span className="font-medium">{l.produto}</span>{l.variante && l.variante !== "Padrão" ? <span className="text-ledger-muted"> · {l.variante}</span> : null}
                          {l.referencia ? <span className="block text-[11px] text-ledger-muted">{l.referencia}</span> : null}
                          {i?.product_id && <Link to="/admin/cadastros/produtos/$id" params={{ id: i.product_id }} className="block text-[11px] text-champagne hover:underline">abrir cadastro</Link>}
                        </span>
                      ) : <span className="text-xs font-semibold text-warning">não vinculado</span>}
                      {editavel && !travado && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          <VincularProduto atual={l.variant_id} onEscolher={(x) => mexe(l.chave, { variant_id: x.id, produto: x.produto, variante: x.label, referencia: x.referencia, descricao: l.descricao || x.produto })} />
                          {p.pode_produto && l.id && !l.variant_id && <button type="button" className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold hover:border-champagne" disabled={sujo} title={sujo ? "Salve antes" : undefined} onClick={() => setNovoProduto(l)}><PackagePlus aria-hidden className="mr-1 inline size-3" />Produto novo</button>}
                          {l.variant_id && <button type="button" className="rounded-full border border-line px-2 py-0.5 text-[11px] hover:border-destructive" onClick={() => mexe(l.chave, { variant_id: null, produto: null, variante: null, referencia: null })}><X aria-hidden className="inline size-3" /> desvincular</button>}
                        </div>
                      )}
                    </td>
                    <td className={td}><input disabled={!editavel} className="admin-input w-full min-w-[12rem]" value={l.descricao} onChange={(e) => mexe(l.chave, { descricao: e.target.value })} /></td>
                    <td className={td}><input disabled={!editavel} inputMode="numeric" className="admin-input w-20 text-right tabular-nums" value={l.quantidade} onChange={(e) => mexe(l.chave, { quantidade: e.target.value.replace(/\D/g, "") })} /></td>
                    {p.ve_custo && <td className={td}>
                      <input disabled={!editavel} inputMode="decimal" placeholder="0,00" className="admin-input w-28 text-right tabular-nums" value={l.custo} onChange={(e) => mexe(l.chave, { custo: e.target.value })} />
                      {i?.custo_atual_cents ? <span className="block text-[11px] text-ledger-muted">custo atual {brl4(i.custo_atual_cents)}</span> : null}
                    </td>}
                    {p.ve_custo && <td className={`${td} tabular-nums font-semibold`}>{formatBRLFromCents((Number(l.quantidade) || 0) * (parseCentavos(l.custo) ?? 0))}</td>}
                    <td className={`${td} tabular-nums`}>{l.qtd_recebida ? <span className={l.qtd_recebida >= Number(l.quantidade) ? "text-success" : "text-warning"}>{l.qtd_recebida}</span> : "—"}</td>
                    <td className={td}>{editavel && !travado && <button type="button" aria-label="Tirar do pedido" className="text-ledger-muted hover:text-destructive" onClick={() => { setLinhas((ls) => ls.filter((x) => x.chave !== l.chave)); setSujo(true); }}><Trash2 aria-hidden className="size-4" /></button>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </Panel>

      {p.recebimentos.length > 0 && (
        <Panel title="Chegadas conferidas">
          <ul className="divide-y divide-line-soft text-sm">
            {p.recebimentos.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{formatDateTime(r.em)} · {r.pecas} peça(s) em {r.local ?? "—"}{r.nota ? ` · ${r.nota}` : ""}{r.por ? <span className="text-ledger-muted"> · {r.por}</span> : null}</span>
                {r.valor_cents != null && <span className="font-semibold tabular-nums">{formatBRLFromCents(r.valor_cents)}</span>}
              </li>
            ))}
          </ul>
          <div className="mt-3"><EtiquetasImprimir label="Etiquetas das peças que chegaram" origens={p.itens.filter((i) => i.variant_id && i.qtd_recebida > 0).map((i) => ({ variantId: i.variant_id!, quantidade: i.qtd_recebida }))} /></div>
        </Panel>
      )}

      {editavel && p.totais.recebidas === 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {cancelar === null ? <button type="button" className="text-sm text-destructive hover:underline" onClick={() => setCancelar("")}>Cancelar este pedido</button> : (
            <>
              <input className="admin-input min-w-[18rem] flex-1" autoFocus placeholder="Motivo do cancelamento" value={cancelar} onChange={(e) => setCancelar(e.target.value)} />
              <button type="button" className="admin-btn" onClick={() => setCancelar(null)}>Voltar</button>
              <button type="button" className="admin-btn-primary" disabled={cancelarM.isPending || cancelar.trim().length < 3} onClick={() => cancelarM.mutate()}>Cancelar pedido</button>
            </>
          )}
        </div>
      )}

      <NovoProdutoDialog linha={novoProduto} pedido={p} fechar={() => setNovoProduto(null)} pronto={(x) => { qc.setQueryData(["compras", "pedido", id], x); carregar(x); }} />
      {receber && <ReceberDialog pedido={p} fechar={() => setReceber(false)} pronto={(x) => { qc.setQueryData(["compras", "pedido", id], x); carregar(x); void qc.invalidateQueries({ queryKey: ["compras"] }); }} />}
    </div>
  );
}

/** Busca de peça do estoque (nome, referência, código de barras, ref. do fornecedor). */
function BuscaPeca({ onEscolher, autoFocus }: { onEscolher: (x: PecaBuscada) => void; autoFocus?: boolean }) {
  const [t, setT] = React.useState("");
  const [termo, setTermo] = React.useState("");
  React.useEffect(() => { const x = setTimeout(() => setTermo(t), 300); return () => clearTimeout(x); }, [t]);
  const q = useQuery({ queryKey: ["pecas-buscar", termo], queryFn: () => buscarPecas(termo, 20), enabled: termo.trim().length >= 2 });
  return (
    <div className="w-[22rem] max-w-[80vw]">
      <label className="relative block"><Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ledger-muted" />
        <input autoFocus={autoFocus} className="admin-input w-full pl-9" placeholder="Nome, referência, código ou ref. do fornecedor" value={t} onChange={(e) => setT(e.target.value)} /></label>
      <ul className="mt-2 max-h-72 overflow-y-auto">
        {q.isFetching && <li className="px-2 py-2 text-xs text-ledger-muted">Buscando…</li>}
        {(q.data ?? []).map((x) => (
          <li key={x.id}><button type="button" className="w-full rounded-[8px] px-2 py-1.5 text-left text-sm hover:bg-surface-muted" onClick={() => onEscolher(x)}>
            <span className="font-medium">{x.produto}</span>{x.label && x.label !== "Padrão" ? <span className="text-ledger-muted"> · {x.label}</span> : null}
            <span className="block text-[11px] text-ledger-muted">{[x.referencia, x.barcode].filter(Boolean).join(" · ")}</span>
          </button></li>
        ))}
        {termo.trim().length >= 2 && q.data && !q.data.length && <li className="px-2 py-2 text-xs text-ledger-muted">Nada encontrado. Use “Produto novo”.</li>}
      </ul>
    </div>
  );
}

function VincularProduto({ atual, onEscolher }: { atual: string | null; onEscolher: (x: PecaBuscada) => void }) {
  const [aberto, setAberto] = React.useState(false);
  return (
    <>
      <button type="button" className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold hover:border-champagne" onClick={() => setAberto(true)}><Link2 aria-hidden className="mr-1 inline size-3" />{atual ? "trocar" : "Vincular ao estoque"}</button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Vincular a um produto do estoque</DialogTitle><DialogDescription>Na próxima nota deste fornecedor, o mesmo código já vem vinculado sozinho.</DialogDescription></DialogHeader>
          <BuscaPeca autoFocus onEscolher={(x) => { onEscolher(x); setAberto(false); }} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function AdicionarItem({ onEscolher, onVazio }: { onEscolher: (x: PecaBuscada) => void; onVazio: () => void }) {
  const [aberto, setAberto] = React.useState(false);
  return (
    <>
      <button type="button" className="admin-btn" onClick={() => setAberto(true)}><Plus aria-hidden className="mr-2 inline size-4" />Adicionar item</button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Adicionar item ao pedido</DialogTitle><DialogDescription>Escolha um produto do estoque, ou adicione uma linha livre e crie o produto depois de salvar.</DialogDescription></DialogHeader>
          <BuscaPeca autoFocus onEscolher={(x) => { onEscolher(x); setAberto(false); }} />
          <DialogFooter><button type="button" className="admin-btn" onClick={() => { onVazio(); setAberto(false); }}>Linha sem produto (criar depois)</button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function NovoProdutoDialog({ linha, pedido, fechar, pronto }: { linha: Linha | null; pedido: Pedido; fechar: () => void; pronto: (p: Pedido) => void }) {
  const [nome, setNome] = React.useState("");
  const [preco, setPreco] = React.useState("");
  const [categoria, setCategoria] = React.useState("");
  const [ref, setRef] = React.useState("");
  React.useEffect(() => { if (linha) { setNome(linha.descricao || linha.item?.nfe_descricao || ""); setPreco(""); setCategoria(""); setRef(linha.item?.nfe_codigo ?? ""); } }, [linha]);
  const cats = useQuery({ queryKey: ["opcoes-categorias"], enabled: !!linha, staleTime: 300_000, queryFn: async () => {
    const { data, error } = await supabase.from("categories").select("id, name, parent_id").order("name");
    if (error) throw error;
    return (data ?? []) as { id: string; name: string; parent_id: string | null }[];
  } });
  const m = useMutation({
    mutationFn: () => pedidoItemNovoProduto(linha!.id!, { nome: nome.trim(), categoria_id: categoria || null, preco_cents: parseCentavos(preco), referencia_fornecedor: ref.trim() || null }),
    onSuccess: (x) => { toast.success("Produto criado como rascunho do catálogo e vinculado ao item. Complete foto e detalhes no cadastro quando puder."); pronto(x); fechar(); },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Dialog open={!!linha} onOpenChange={(o) => { if (!o) fechar(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Produto novo</DialogTitle><DialogDescription>Nasce como rascunho do catálogo (não aparece no site) com código de barras próprio. O custo vem do pedido quando a mercadoria chegar.</DialogDescription></DialogHeader>
        <div className="grid gap-3 text-sm">
          <label><span className="mb-1 block text-xs font-semibold text-ledger-muted">Nome</span><input autoFocus className="admin-input w-full" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="mb-1 block text-xs font-semibold text-ledger-muted">Categoria</span>
              <SmartSelect value={categoria} onChange={setCategoria} placeholder="Sem categoria" options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.parent_id ? `  ${c.name}` : c.name }))} /></label>
            <label><span className="mb-1 block text-xs font-semibold text-ledger-muted">Preço de venda (R$)</span><input inputMode="decimal" className="admin-input w-full text-right" placeholder="0,00" value={preco} onChange={(e) => setPreco(e.target.value)} /></label>
          </div>
          <label><span className="mb-1 block text-xs font-semibold text-ledger-muted">Referência do fornecedor</span><input className="admin-input w-full font-mono" value={ref} onChange={(e) => setRef(e.target.value)} />
            <span className="mt-1 block text-[11px] text-ledger-muted">É o código do produto na nota de {pedido.fornecedor?.nome ?? "fornecedor"}: as próximas notas reconhecem sozinhas.</span></label>
        </div>
        <DialogFooter><button type="button" className="admin-btn" onClick={fechar}>Voltar</button>
          <button type="button" className="admin-btn-primary" disabled={m.isPending || nome.trim().length < 3} onClick={() => m.mutate()}>{m.isPending ? <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" /> : <PackagePlus aria-hidden className="mr-2 inline size-4" />}Criar e vincular</button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReceberDialog({ pedido, fechar, pronto }: { pedido: Pedido; fechar: () => void; pronto: (p: Pedido) => void }) {
  const chave = React.useRef(crypto.randomUUID());
  const locais = useQuery({ queryKey: ["stock", "locations"], queryFn: listStockLocations, staleTime: 300_000 });
  const [local, setLocal] = React.useState(pedido.local?.id ?? "");
  const [nota, setNota] = React.useState(pedido.nota?.numero ? `NF ${pedido.nota.numero}` : "");
  const [concluir, setConcluir] = React.useState(false);
  const [qtd, setQtd] = React.useState<Record<string, string>>(() => Object.fromEntries(pedido.itens.map((i) => [i.id, i.variant_id ? String(Math.max(i.quantidade - i.qtd_recebida, 0)) : "0"])));
  const [custo, setCusto] = React.useState<Record<string, string>>(() => Object.fromEntries(pedido.itens.map((i) => [i.id, centavosParaTexto(i.custo_unit_cents)])));
  const [feito, setFeito] = React.useState<{ variantId: string; quantidade: number }[] | null>(null);
  const itens = pedido.itens.filter((i) => i.qtd_recebida < i.quantidade || concluir);
  const total = itens.reduce((s, i) => s + (i.variant_id ? Number(qtd[i.id]) || 0 : 0), 0);
  const valor = itens.reduce((s, i) => s + (i.variant_id ? (Number(qtd[i.id]) || 0) * (parseCentavos(custo[i.id] ?? "") ?? 0) : 0), 0);
  const semVinculo = itens.filter((i) => !i.variant_id).length;
  const falta = pedido.itens.reduce((s, i) => s + Math.max(i.quantidade - i.qtd_recebida - (Number(qtd[i.id]) || 0), 0), 0);
  const m = useMutation({
    mutationFn: () => pedidoReceber({ pedido: pedido.id, local: local || null, chave: chave.current, nota: nota.trim() || null, concluir,
      itens: itens.filter((i) => i.variant_id && (Number(qtd[i.id]) || 0) > 0).map((i) => ({ item_id: i.id, quantidade: Number(qtd[i.id]), custo_unit_cents: parseCentavos(custo[i.id] ?? "") })) }),
    onSuccess: (x) => {
      setFeito(itens.filter((i) => i.variant_id && (Number(qtd[i.id]) || 0) > 0).map((i) => ({ variantId: i.variant_id!, quantidade: Number(qtd[i.id]) })));
      toast.success(x.status === "concluido" ? `${x.codigo} concluído: ${total} peça(s) entraram no estoque.` : `${total} peça(s) entraram no estoque. O pedido segue aguardando o restante.`);
      pronto(x);
    },
    onError: (e) => { chave.current = crypto.randomUUID(); toast.error((e as Error).message); },
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) fechar(); }}>
      <DialogContent className="max-h-[94vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle>Conferir chegada · {pedido.codigo}</DialogTitle>
          <DialogDescription>Conte o que chegou. Cada peça entra no estoque com o custo real informado, e o custo médio do produto é recalculado.</DialogDescription></DialogHeader>
        {feito ? (
          <div className="space-y-4 text-sm">
            <p className="rounded-[10px] bg-success/10 px-4 py-3 text-success"><CheckCircle2 aria-hidden className="mr-2 inline size-4" />Entrada registrada. Imprima as etiquetas e guarde as peças.</p>
            <EtiquetasImprimir label={`Imprimir ${feito.reduce((s, x) => s + x.quantidade, 0)} etiqueta(s)`} origens={feito} />
            <DialogFooter><button type="button" className="admin-btn-primary" onClick={fechar}>Fechar</button></DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className="mb-1 block text-xs font-semibold text-ledger-muted">Entra no local</span>
                <SmartSelect value={local} onChange={setLocal} placeholder="Escolha o local" options={(locais.data ?? []).map((l) => ({ value: l.id, label: `${l.name} (${l.code})` }))} /></label>
              <label><span className="mb-1 block text-xs font-semibold text-ledger-muted">Documento da entrada</span><input className="admin-input w-full" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="NF 1234" /></label>
            </div>
            <table className="w-full text-sm">
              <thead><tr>{["Produto", "Pedido", "Já chegou", "Chegou agora", "Custo real (un.)"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>{itens.map((i) => (
                <tr key={i.id} className="border-t border-line-soft">
                  <td className={td}>{i.variant_id ? <span className="font-medium">{i.produto ?? i.descricao}</span> : <span className="font-semibold text-destructive">{i.descricao} — vincule antes</span>}</td>
                  <td className={`${td} tabular-nums`}>{i.quantidade}</td>
                  <td className={`${td} tabular-nums`}>{i.qtd_recebida}</td>
                  <td className={td}><input inputMode="numeric" disabled={!i.variant_id} className="admin-input w-20 text-right tabular-nums" value={qtd[i.id] ?? ""} onChange={(e) => setQtd((x) => ({ ...x, [i.id]: e.target.value.replace(/\D/g, "") }))} /></td>
                  <td className={td}><input inputMode="decimal" disabled={!i.variant_id} className="admin-input w-28 text-right tabular-nums" value={custo[i.id] ?? ""} onChange={(e) => setCusto((x) => ({ ...x, [i.id]: e.target.value }))} /></td>
                </tr>
              ))}</tbody>
            </table>
            {semVinculo > 0 && <p className="rounded-[10px] bg-warning/10 px-4 py-2 text-xs text-warning">{semVinculo} item(ns) sem produto do estoque não entram agora. Feche, vincule (ou crie o produto novo), salve e confira de novo.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-cream-2 px-4 py-3">
              <span><b className="tabular-nums">{total}</b> peça(s) · <b className="tabular-nums">{formatBRLFromCents(valor)}</b>{falta > 0 ? <span className="text-warning"> · ficam faltando {falta}</span> : null}</span>
              {falta > 0 && <label className="flex items-center gap-2"><input type="checkbox" checked={concluir} onChange={(e) => setConcluir(e.target.checked)} />Concluir mesmo assim (o resto não vem)</label>}
            </div>
            <DialogFooter><button type="button" className="admin-btn" onClick={fechar}>Voltar</button>
              <button type="button" className="admin-btn-primary" disabled={m.isPending || !local || (total === 0 && !concluir)} onClick={() => m.mutate()}>
                {m.isPending ? <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" /> : <PackageCheck aria-hidden className="mr-2 inline size-4" />}
                {falta === 0 || concluir ? "Dar entrada e concluir o pedido" : "Dar entrada no que chegou"}
              </button></DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
