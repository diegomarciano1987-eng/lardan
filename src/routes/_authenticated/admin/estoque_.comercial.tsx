/**
 * 0492 — Estoque › Estoque comercial: sacolas, embalagens, caixinhas e brindes que vão para as consultoras.
 * Só controle (não gera cobrança). Entrada, ajuste e envio em maleta ficam gravados; nada é apagado.
 */
import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, PackagePlus, Pencil, Plus, Scale, Search } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton, StatusBadge, formatBRLFromCents, formatDateTime } from "@/components/admin/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { EstoqueNav } from "@/components/admin/compras/EstoqueNav";
import { chaveIdempotencia } from "@/lib/maletas";
import { useCapabilities } from "@/lib/capabilities";
import {
  TIPOS_COMERCIAL, TIPO_MOV_COMERCIAL, centavos, comercialAjuste, comercialEntrada, comercialItemSalvar, comercialItens, comercialMovimentos,
  type ItemComercial,
} from "@/lib/estoque-comercial";

export const Route = createFileRoute("/_authenticated/admin/estoque_/comercial")({
  component: EstoqueComercialPage,
  head: () => ({ meta: [{ title: "Estoque comercial — Estoque LARDAN" }, { name: "robots", content: "noindex, nofollow" }] }),
});

const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-2.5 pr-3 align-middle";
const erro = (e: unknown) => toast.error((e as Error).message, { duration: 10000 });

function useAtraso<T>(v: T, ms = 300) {
  const [x, setX] = React.useState(v);
  React.useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return x;
}

type Janela = { tipo: "item"; item: ItemComercial | null } | { tipo: "entrada"; item: ItemComercial } | { tipo: "ajuste"; item: ItemComercial } | null;

function EstoqueComercialPage() {
  const qc = useQueryClient();
  const caps = useCapabilities(); // equipe da montagem consulta só esta área do Estoque
  const [texto, setTexto] = React.useState("");
  const busca = useAtraso(texto);
  const [inativos, setInativos] = React.useState(false);
  const [janela, setJanela] = React.useState<Janela>(null);
  const [aba, setAba] = React.useState<"itens" | "movimentos">("itens");
  const [filtroItem, setFiltroItem] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ["estoque-comercial", "itens", busca, inativos], queryFn: () => comercialItens(busca, inativos), placeholderData: keepPreviousData });
  const mov = useQuery({ queryKey: ["estoque-comercial", "movimentos", filtroItem], queryFn: () => comercialMovimentos(filtroItem), enabled: aba === "movimentos" });
  const atualizar = () => void qc.invalidateQueries({ queryKey: ["estoque-comercial"] });

  const d = q.data;
  const itens = d?.itens ?? [];
  const ativos = itens.filter((i) => i.ativo);
  const abaixo = ativos.filter((i) => i.minimo > 0 && i.saldo <= i.minimo).length;
  const valor = d?.ve_custo ? ativos.reduce((s, i) => s + (i.valor_estoque_cents ?? 0), 0) : null;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="OPERAÇÃO · ESTOQUE" title="Estoque comercial"
        description="Sacolas, embalagens, caixinhas e brindes que vão para as consultoras. Cada entrada e cada envio em maleta fica registrado: para quem foi e quanto foi."
        actions={d?.pode_gerir ? (
          <button type="button" className="admin-btn-primary" onClick={() => setJanela({ tipo: "item", item: null })}>
            <Plus aria-hidden className="mr-2 inline size-4" />Novo item
          </button>
        ) : undefined} />
      {caps.includes("stock.view") && <EstoqueNav />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([["Itens ativos", String(ativos.length)], ["Unidades em estoque", String(ativos.reduce((s, i) => s + i.saldo, 0))],
          ["Enviado em maletas (30 dias)", String(ativos.reduce((s, i) => s + Number(i.enviado_30d), 0))],
          [valor == null ? "No mínimo ou abaixo" : "Valor em estoque", valor == null ? String(abaixo) : formatBRLFromCents(valor)]] as const).map(([r, v]) => (
          <div key={r} className="ledger-panel px-5 py-4"><p className="ledger-eyebrow">{r}</p><p className="mt-1 text-3xl font-bold tabular-nums">{d ? v : "—"}</p></div>
        ))}
      </div>
      {d && valor != null && abaixo > 0 && (
        <p className="rounded-xl border border-warning/60 bg-surface-muted px-4 py-3 text-sm text-warning" role="status">
          {abaixo} {abaixo === 1 ? "item está" : "itens estão"} no estoque mínimo ou abaixo dele.
        </p>
      )}

      <Panel flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-6 py-4">
          {([["itens", "Itens e saldos"], ["movimentos", "Entradas e saídas"]] as const).map(([k, r]) => (
            <button key={k} type="button" onClick={() => { setAba(k); if (k === "itens") setFiltroItem(null); }}
              className={aba === k ? "rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-warm-ivory" : "rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ledger-muted hover:bg-surface-muted"}>{r}</button>
          ))}
          {aba === "itens" && (
            <>
              <button type="button" aria-pressed={inativos} onClick={() => setInativos((v) => !v)}
                className={inativos ? "rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-warm-ivory" : "rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ledger-muted hover:bg-surface-muted"}>Mostrar desativados</button>
              <label className="relative ml-auto min-w-[16rem] flex-1 sm:flex-none">
                <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ledger-muted" />
                <input className="admin-input w-full pl-9" placeholder="Nome ou código do item" aria-label="Buscar item comercial" value={texto} onChange={(e) => setTexto(e.target.value)} />
              </label>
            </>
          )}
          {aba === "movimentos" && (
            <div className="ml-auto w-72">
              <SmartSelect value={filtroItem ?? ""} onChange={(v) => setFiltroItem(v || null)} placeholder="Todos os itens"
                options={[{ value: "", label: "Todos os itens" }, ...itens.map((i) => ({ value: i.id, label: `${i.codigo} · ${i.nome}` }))]} />
            </div>
          )}
        </div>

        {aba === "itens" && (q.error ? <div className="p-6"><ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} /></div>
          : !d ? <div className="space-y-2 p-6"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          : itens.length === 0 ? (
            <div className="p-6"><EmptyState title={busca ? "Nenhum item encontrado" : "Nenhum item cadastrado"}
              description={busca ? "Confira o nome ou o código digitado." : "Cadastre a primeira sacola, embalagem ou brinde e dê entrada da quantidade que chegou."} /></div>
          ) : (
            <div className="overflow-x-auto px-6 py-4">
              <table className="w-full min-w-[58rem] text-sm">
                <thead><tr className="border-b border-line-soft">
                  <th className={th}>Código</th><th className={th}>Item</th><th className={th}>Tipo</th><th className={`${th} text-right`}>Saldo</th>
                  <th className={`${th} text-right`}>Mínimo</th><th className={`${th} text-right`}>Enviado (30 dias)</th>
                  {d.ve_custo && <th className={`${th} text-right`}>Custo médio</th>}
                  <th className={th}>Última entrada</th><th className={th}><span className="sr-only">Ações</span></th>
                </tr></thead>
                <tbody>
                  {itens.map((i) => (
                    <tr key={i.id} data-testid={`item-comercial-${i.codigo}`} className="border-b border-line-soft last:border-0">
                      <td className={`${td} font-mono text-xs`}>{i.codigo}</td>
                      <td className={td}><span className="font-semibold text-ledger-text">{i.nome}</span>{!i.ativo && <span className="ml-2"><StatusBadge tone="neutral">Desativado</StatusBadge></span>}
                        {i.observacao && <span className="block text-xs text-ledger-muted">{i.observacao}</span>}</td>
                      <td className={td}>{TIPOS_COMERCIAL[i.tipo] ?? i.tipo}</td>
                      <td className={`${td} text-right text-base font-semibold tabular-nums`}>
                        {i.saldo} <span className="text-xs font-normal text-ledger-muted">{i.unidade}</span>
                        {i.ativo && i.minimo > 0 && i.saldo <= i.minimo && <span className="ml-2"><StatusBadge tone="warning">Baixo</StatusBadge></span>}
                      </td>
                      <td className={`${td} text-right tabular-nums`}>{i.minimo || "—"}</td>
                      <td className={`${td} text-right tabular-nums`}>{Number(i.enviado_30d) || "—"}</td>
                      {d.ve_custo && <td className={`${td} text-right tabular-nums`}>{i.custo_medio_cents ? formatBRLFromCents(i.custo_medio_cents) : "—"}</td>}
                      <td className={`${td} whitespace-nowrap text-xs text-ledger-muted`}>{i.ultima_entrada ? formatDateTime(i.ultima_entrada) : "Sem entrada"}</td>
                      <td className={`${td} whitespace-nowrap text-right`}>
                        <div className="flex justify-end gap-2">
                          {d.pode_gerir && i.ativo && <button type="button" className="admin-btn" onClick={() => setJanela({ tipo: "entrada", item: i })}><PackagePlus aria-hidden className="mr-1.5 inline size-4" />Dar entrada</button>}
                          {d.pode_ajustar && i.ativo && <button type="button" className="admin-btn" onClick={() => setJanela({ tipo: "ajuste", item: i })}><Scale aria-hidden className="mr-1.5 inline size-4" />Contagem</button>}
                          {d.pode_gerir && <button type="button" className="admin-btn" aria-label={`Editar ${i.nome}`} onClick={() => setJanela({ tipo: "item", item: i })}><Pencil aria-hidden className="size-4" /></button>}
                          <button type="button" className="admin-btn" onClick={() => { setFiltroItem(i.id); setAba("movimentos"); }}>Histórico</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {aba === "movimentos" && (mov.error ? <div className="p-6"><ErrorState message={(mov.error as Error).message} onRetry={() => void mov.refetch()} /></div>
          : !mov.data ? <div className="space-y-2 p-6"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          : mov.data.length === 0 ? <div className="p-6"><EmptyState title="Sem movimentos" description="As entradas, os envios em maleta e os ajustes aparecem aqui." /></div>
          : (
            <div className="overflow-x-auto px-6 py-4">
              <table className="w-full min-w-[60rem] text-sm">
                <thead><tr className="border-b border-line-soft">
                  <th className={th}>Data</th><th className={th}>Item</th><th className={th}>Movimento</th><th className={`${th} text-right`}>Quantidade</th>
                  <th className={`${th} text-right`}>Saldo depois</th><th className={th}>Para quem / de onde</th><th className={th}>Quem lançou</th>
                </tr></thead>
                <tbody>
                  {mov.data.map((m) => (
                    <tr key={m.id} className="border-b border-line-soft last:border-0">
                      <td className={`${td} whitespace-nowrap text-xs`}>{formatDateTime(m.created_at)}</td>
                      <td className={td}><span className="font-mono text-xs text-ledger-muted">{m.item_codigo}</span> · {m.item}</td>
                      <td className={td}>{TIPO_MOV_COMERCIAL[m.tipo] ?? m.tipo}{m.estornado && <span className="ml-2"><StatusBadge tone="neutral">Estornado</StatusBadge></span>}</td>
                      <td className={`${td} text-right font-semibold tabular-nums ${m.quantidade < 0 ? "text-danger" : "text-success"}`}>{m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}</td>
                      <td className={`${td} text-right tabular-nums`}>{m.saldo_apos}</td>
                      <td className={td}>
                        {m.cycle_id ? (
                          <><Link to="/admin/maletas/$id" params={{ id: m.cycle_id }} className="font-semibold text-primary underline-offset-2 hover:underline">{m.maleta ?? "Maleta"}</Link>
                            {m.remessa != null && <span className="text-ledger-muted"> · Remessa {m.remessa}</span>}
                            {m.pessoa && <span className="block text-xs text-ledger-muted">{m.pessoa_codigo ? `[Cód. ${m.pessoa_codigo}] ` : ""}{m.pessoa}</span>}</>
                        ) : (
                          <>{[m.fornecedor, m.documento].filter(Boolean).join(" · ") || "—"}</>
                        )}
                        {m.observacao && <span className="block text-xs text-ledger-muted">{m.observacao}</span>}
                      </td>
                      <td className={`${td} text-xs text-ledger-muted`}>{m.autor ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </Panel>

      {janela?.tipo === "item" && <JanelaItem item={janela.item} aoFechar={() => setJanela(null)} aoSalvar={atualizar} />}
      {janela?.tipo === "entrada" && <JanelaEntrada item={janela.item} veCusto={!!d?.ve_custo} aoFechar={() => setJanela(null)} aoSalvar={atualizar} />}
      {janela?.tipo === "ajuste" && <JanelaAjuste item={janela.item} aoFechar={() => setJanela(null)} aoSalvar={atualizar} />}
    </div>
  );
}

const rotulo = "mb-1 block text-xs font-semibold text-ledger-muted";

function JanelaItem({ item, aoFechar, aoSalvar }: { item: ItemComercial | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [nome, setNome] = React.useState(item?.nome ?? "");
  const [tipo, setTipo] = React.useState(item?.tipo ?? "sacola");
  const [unidade, setUnidade] = React.useState(item?.unidade ?? "un");
  const [minimo, setMinimo] = React.useState(String(item?.minimo ?? 0));
  const [obs, setObs] = React.useState(item?.observacao ?? "");
  const [ativo, setAtivo] = React.useState(item?.ativo ?? true);
  const salvar = useMutation({
    mutationFn: () => comercialItemSalvar(item?.id ?? null, { nome, tipo, unidade, minimo: Math.max(0, Number(minimo) || 0), observacao: obs, ativo }),
    onSuccess: (r) => { toast.success(item ? "Item atualizado." : `Item ${r.codigo} cadastrado. Agora dê entrada da quantidade.`); aoSalvar(); aoFechar(); },
    onError: erro,
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{item ? `Editar ${item.codigo}` : "Novo item comercial"}</DialogTitle>
          <DialogDescription>Sacola, embalagem, caixinha ou brinde. O saldo só muda por entrada, envio em maleta ou contagem.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <label className="text-sm"><span className={rotulo}>Nome do item</span>
            <input className="admin-input w-full" autoFocus maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Sacola de presente grande" /></label>
          <div className="grid grid-cols-2 gap-3">
            <div className="text-sm"><span className={rotulo}>Tipo</span>
              <SmartSelect value={tipo} onChange={setTipo} options={Object.entries(TIPOS_COMERCIAL).map(([value, label]) => ({ value, label }))} /></div>
            <div className="text-sm"><span className={rotulo}>Unidade</span>
              <SmartSelect value={unidade} onChange={setUnidade} options={[["un", "Unidade"], ["pct", "Pacote"], ["cx", "Caixa"], ["rolo", "Rolo"], ["m", "Metro"]].map(([value, label]) => ({ value: value!, label: label! }))} /></div>
          </div>
          <label className="text-sm"><span className={rotulo}>Estoque mínimo (avisa quando chegar nele; 0 = sem aviso)</span>
            <input className="admin-input w-32" type="number" min={0} value={minimo} onChange={(e) => setMinimo(e.target.value)} /></label>
          <label className="text-sm"><span className={rotulo}>Observação</span>
            <input className="admin-input w-full" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
          {item && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />Item ativo (desativado não entra em maleta nova; o histórico fica)</label>
          )}
        </div>
        <DialogFooter>
          <button type="button" className="admin-btn" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="admin-btn-primary" disabled={nome.trim().length < 2 || salvar.isPending} onClick={() => salvar.mutate()}>
            {salvar.isPending && <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" />}{item ? "Salvar" : "Cadastrar item"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function JanelaEntrada({ item, veCusto, aoFechar, aoSalvar }: { item: ItemComercial; veCusto: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const [qtd, setQtd] = React.useState("");
  const [custo, setCusto] = React.useState("");
  const [fornecedor, setFornecedor] = React.useState("");
  const [documento, setDocumento] = React.useState("");
  const [obs, setObs] = React.useState("");
  const chave = React.useRef(chaveIdempotencia());
  const n = Math.floor(Number(qtd) || 0);
  const salvar = useMutation({
    mutationFn: () => comercialEntrada({ item: item.id, qtd: n, custoCents: centavos(custo), fornecedor, documento, obs, chave: chave.current }),
    onSuccess: (r) => { toast.success(r.repetida ? "Esta entrada já estava lançada." : `Entrada lançada. Saldo de ${item.nome}: ${r.saldo}.`); aoSalvar(); aoFechar(); },
    onError: erro,
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Dar entrada · {item.nome}</DialogTitle>
          <DialogDescription>Saldo atual: {item.saldo} {item.unidade}. A entrada soma ao saldo e fica no histórico.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm"><span className={rotulo}>Quantidade que chegou</span>
              <input className="admin-input w-full" type="number" min={1} autoFocus value={qtd} onChange={(e) => setQtd(e.target.value)} /></label>
            <label className="text-sm"><span className={rotulo}>Custo de cada unidade (R$)</span>
              <input className="admin-input w-full" inputMode="decimal" placeholder="0,00" value={custo} onChange={(e) => setCusto(e.target.value)} /></label>
          </div>
          {veCusto && n > 0 && centavos(custo) > 0 && <p className="text-xs text-ledger-muted">Total desta entrada: {formatBRLFromCents(n * centavos(custo))}</p>}
          <label className="text-sm"><span className={rotulo}>Fornecedor</span>
            <input className="admin-input w-full" maxLength={120} value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} /></label>
          <label className="text-sm"><span className={rotulo}>Nota ou pedido</span>
            <input className="admin-input w-full" maxLength={60} value={documento} onChange={(e) => setDocumento(e.target.value)} /></label>
          <label className="text-sm"><span className={rotulo}>Observação</span>
            <input className="admin-input w-full" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
        </div>
        <DialogFooter>
          <button type="button" className="admin-btn" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="admin-btn-primary" disabled={n <= 0 || salvar.isPending} onClick={() => salvar.mutate()}>
            {salvar.isPending && <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" />}Lançar entrada{n > 0 ? ` (+${n})` : ""}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function JanelaAjuste({ item, aoFechar, aoSalvar }: { item: ItemComercial; aoFechar: () => void; aoSalvar: () => void }) {
  const [contado, setContado] = React.useState(String(item.saldo));
  const [motivo, setMotivo] = React.useState("");
  const n = contado.trim() === "" ? NaN : Math.floor(Number(contado));
  const dif = Number.isFinite(n) ? n - item.saldo : 0;
  const salvar = useMutation({
    mutationFn: () => comercialAjuste(item.id, n, motivo),
    onSuccess: (r) => { toast.success(r.sem_diferenca ? "A contagem bateu com o saldo. Nada mudou." : `Saldo corrigido para ${r.saldo}.`); aoSalvar(); aoFechar(); },
    onError: erro,
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Contagem · {item.nome}</DialogTitle>
          <DialogDescription>O sistema tem {item.saldo} {item.unidade}. Informe quanto foi contado; a diferença fica registrada com o motivo.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <label className="text-sm"><span className={rotulo}>Quantidade contada</span>
            <input className="admin-input w-32" type="number" min={0} autoFocus value={contado} onChange={(e) => setContado(e.target.value)} /></label>
          {Number.isFinite(n) && dif !== 0 && <p className={`text-sm font-semibold ${dif < 0 ? "text-danger" : "text-success"}`}>Diferença: {dif > 0 ? `+${dif}` : dif} {item.unidade}</p>}
          <label className="text-sm"><span className={rotulo}>Motivo</span>
            <input className="admin-input w-full" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: contagem do dia, itens danificados" /></label>
        </div>
        <DialogFooter>
          <button type="button" className="admin-btn" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="admin-btn-primary" disabled={!Number.isFinite(n) || n < 0 || motivo.trim().length < 5 || salvar.isPending} onClick={() => salvar.mutate()}>
            {salvar.isPending && <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" />}Gravar contagem
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
