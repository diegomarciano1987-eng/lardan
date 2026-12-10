/**
 * 0462 — Estoque › Notas fiscais: todas as notas emitidas contra o CNPJ da Lardan (SEFAZ pela Focus) ou enviadas em XML.
 * Conferir no XML mostra todos os itens; dali nasce o pedido de compra. Sincronização só por clique.
 */
import * as React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileUp, Loader2, RefreshCw, Search, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton, StatusBadge, formatBRLFromCents, formatDateTime } from "@/components/admin/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EstoqueNav } from "@/components/admin/compras/EstoqueNav";
import { confirmarRecebimentoNotaSefaz, importarXmlNota, sincronizarNotasSefaz } from "@/lib/compras/notas.functions";
import {
  COMO_SUGESTAO, STATUS_NOTA, STATUS_PEDIDO, dataBR, formatarCnpj, notaDetalhe, notaIgnorar, notaReativar, notaXml, notasLista, pedidoDaNota, type NotaLinha,
} from "@/lib/compras";

export const Route = createFileRoute("/_authenticated/admin/estoque_/notas")({
  component: NotasPage,
  head: () => ({ meta: [{ title: "Notas fiscais de compra — Estoque LARDAN" }, { name: "robots", content: "noindex, nofollow" }] }),
});

const FILTROS: [string | null, string][] = [[null, "Todas"], ["nova", "Novas"], ["aguardando_xml", "Aguardando XML"], ["em_pedido", "Em pedido"], ["concluida", "Concluídas"], ["ignorada", "Ignoradas"], ["cancelada", "Canceladas"]];
const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-2 pr-3 align-middle";

function useAtraso<T>(v: T, ms = 350) {
  const [x, setX] = React.useState(v);
  React.useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return x;
}
function baixar(nome: string, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: "application/xml" }));
  const a = document.createElement("a"); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function NotasPage() {
  const qc = useQueryClient();
  const [filtro, setFiltro] = React.useState<string | null>(null);
  const [texto, setTexto] = React.useState("");
  const busca = useAtraso(texto);
  const [aberta, setAberta] = React.useState<string | null>(null);
  const arquivo = React.useRef<HTMLInputElement>(null);
  const q = useQuery({ queryKey: ["compras", "notas", filtro, busca], queryFn: () => notasLista({ status: filtro, busca }), placeholderData: keepPreviousData });
  const sincronizarFn = useServerFn(sincronizarNotasSefaz);
  const importarFn = useServerFn(importarXmlNota);

  const sinc = useMutation({
    mutationFn: () => sincronizarFn(),
    onSuccess: (r) => {
      if (r.status === "erro") toast.error(r.mensagem, { duration: 12000 });
      else if (r.status === "parcial") toast.warning(r.mensagem, { description: r.erros.slice(0, 3).join(" · "), duration: 12000 });
      else toast.success(r.mensagem, { duration: 8000 });
    },
    onError: (e) => toast.error((e as Error).message, { duration: 10000 }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["compras"] }),
  });
  const importar = useMutation({
    mutationFn: async (f: File) => importarFn({ data: { xml: await f.text() } }),
    onSuccess: (r) => { toast.success(`NF ${r.numero ?? ""} de ${r.emitente ?? "fornecedor"}: ${r.itens} item(ns) ${r.novo ? "importados" : r.completada ? "— XML completado" : "— já estava na lista"}.`); setAberta(r.id); },
    onError: (e) => toast.error((e as Error).message, { duration: 10000 }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["compras"] }),
  });

  const d = q.data;
  const pode = d?.sincronizacao.pode_sincronizar ?? false;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="OPERAÇÃO · ESTOQUE" title="Notas fiscais de compra"
        description="Todas as notas emitidas contra o CNPJ da Lardan. Confira os itens no XML e transforme em pedido de compra."
        actions={pode ? (
          <div className="flex flex-wrap items-center gap-3">
            <input ref={arquivo} type="file" accept=".xml,text/xml,application/xml" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) importar.mutate(f); e.target.value = ""; }} />
            <button type="button" className="admin-btn" disabled={importar.isPending} onClick={() => arquivo.current?.click()}>
              {importar.isPending ? <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" /> : <FileUp aria-hidden className="mr-2 inline size-4" />}Enviar XML
            </button>
            <button type="button" className="admin-btn-primary" disabled={sinc.isPending || d?.sincronizacao.executando} onClick={() => sinc.mutate()}>
              {sinc.isPending ? <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" /> : <RefreshCw aria-hidden className="mr-2 inline size-4" />}
              {sinc.isPending ? "Sincronizando…" : "Sincronizar com a SEFAZ"}
            </button>
          </div>
        ) : undefined} />
      <EstoqueNav />
      {d && (
        <p className="text-xs text-ledger-muted">
          {d.sincronizacao.ultimo_sync_em ? `Última sincronização: ${formatDateTime(d.sincronizacao.ultimo_sync_em)} · ${d.sincronizacao.ultima_mensagem ?? ""}` : "Ainda não sincronizado com a SEFAZ."}
          {d.sincronizacao.data_corte ? <span className="block">Busca sozinha às 8h e às 14h · só notas emitidas a partir de {d.sincronizacao.data_corte.split("-").reverse().join("/")}.</span> : null}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[["Notas", d?.totais["notas"]], ["Novas para conferir", d?.totais["nova"]], ["Aguardando XML", d?.totais["aguardando_xml"]], ["Em pedido", d?.totais["em_pedido"]]].map(([r, v]) => (
          <div key={r as string} className="ledger-panel px-5 py-4"><p className="ledger-eyebrow">{r}</p><p className="mt-1 text-3xl font-bold tabular-nums">{v ?? "—"}</p></div>
        ))}
        <div className="ledger-panel px-5 py-4"><p className="ledger-eyebrow">Valor das notas</p><p className="mt-1 text-2xl font-bold tabular-nums">{d ? formatBRLFromCents(d.totais["valor_cents"] ?? 0) : "—"}</p><p className="text-xs text-ledger-muted">valor fiscal, não o custo real</p></div>
      </div>
      <Panel flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-6 py-4">
          {FILTROS.map(([k, r]) => (
            <button key={r} type="button" onClick={() => setFiltro(k)}
              className={filtro === k ? "rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-warm-ivory" : "rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ledger-muted hover:bg-surface-muted"}>{r}</button>
          ))}
          <label className="relative ml-auto min-w-[16rem] flex-1 sm:flex-none">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ledger-muted" />
            <input className="admin-input w-full pl-9" placeholder="Fornecedor, CNPJ, nº da nota, chave ou PC-…" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
        </div>
        {q.error ? <div className="p-6"><ErrorState message={(q.error as Error).message} /></div>
          : !d ? <div className="space-y-2 p-6"><Skeleton className="h-10" /><Skeleton className="h-40" /></div>
          : !d.linhas.length ? <div className="p-6"><EmptyState title="Nenhuma nota aqui" description={pode ? "Clique em Sincronizar com a SEFAZ para puxar as notas emitidas contra a Lardan, ou envie o XML que o fornecedor mandou." : "Nenhuma nota com esse filtro."} /></div>
          : (
            <div className="overflow-x-auto px-6 pb-4">
              <table className="w-full text-sm">
                <thead><tr>{["Emissão", "Fornecedor", "Nota", "Itens", "Valor fiscal", "Situação", "Pedido", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody>{d.linhas.map((n) => <LinhaNota key={n.id} n={n} abrir={() => setAberta(n.id)} />)}</tbody>
              </table>
            </div>
          )}
      </Panel>
      <ConferirNota id={aberta} fechar={() => setAberta(null)} pode={pode} />
    </div>
  );
}

function LinhaNota({ n, abrir }: { n: NotaLinha; abrir: () => void }) {
  const s = STATUS_NOTA[n.status];
  return (
    <tr className={`border-t border-line-soft ${n.status === "ignorada" ? "text-ledger-muted" : ""}`}>
      <td className={`${td} tabular-nums`}>{dataBR(n.data_emissao)}</td>
      <td className={td}><span className="font-medium">{n.emitente_nome ?? "—"}</span><span className="block text-[11px] text-ledger-muted">{formatarCnpj(n.emitente_cnpj)}</span></td>
      <td className={`${td} tabular-nums`}>nº {n.numero ?? "—"}{n.serie ? ` / ${n.serie}` : ""}{n.origem === "upload" ? <span className="block text-[11px] text-ledger-muted">XML enviado</span> : null}</td>
      <td className={`${td} tabular-nums`}>{n.completa ? n.itens : "—"}</td>
      <td className={`${td} tabular-nums`}>{formatBRLFromCents(n.valor_cents)}</td>
      <td className={td}>
        <StatusBadge tone={n.situacao === "cancelada" ? "danger" : s.tom}>{n.situacao === "cancelada" ? "Cancelada pelo fornecedor" : s.rotulo}</StatusBadge>
        {n.ignorada_motivo ? <span className="block text-[11px] text-ledger-muted">{n.ignorada_motivo}</span> : null}
      </td>
      <td className={td}>{n.pedido_id ? <Link to="/admin/estoque/compras/$id" params={{ id: n.pedido_id }} className="font-semibold text-champagne hover:underline">{n.pedido}</Link> : "—"}
        {n.pedido_status ? <span className="block text-[11px] text-ledger-muted">{STATUS_PEDIDO[n.pedido_status].rotulo}</span> : null}</td>
      <td className={`${td} text-right`}><button type="button" className="admin-btn" onClick={abrir}>Conferir no XML</button></td>
    </tr>
  );
}

function ConferirNota({ id, fechar, pode }: { id: string | null; fechar: () => void; pode: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [motivo, setMotivo] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ["compras", "nota", id], queryFn: () => notaDetalhe(id!), enabled: !!id });
  const n = q.data;
  const criar = useMutation({
    mutationFn: () => pedidoDaNota(id!),
    onSuccess: (p) => { toast.success(`${p.codigo} criado com ${p.itens.length} item(ns) da nota. Agora corrija nome, quantidade e custo real.`); void qc.invalidateQueries({ queryKey: ["compras"] }); void navigate({ to: "/admin/estoque/compras/$id", params: { id: p.id } }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const ignorar = useMutation({
    mutationFn: () => notaIgnorar(id!, motivo ?? ""),
    onSuccess: () => { toast.success("Nota ignorada (continua guardada)."); setMotivo(null); void qc.invalidateQueries({ queryKey: ["compras"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const reativar = useMutation({ mutationFn: () => notaReativar(id!), onSuccess: () => void qc.invalidateQueries({ queryKey: ["compras"] }), onError: (e) => toast.error((e as Error).message) });
  const xml = useMutation({ mutationFn: () => notaXml(id!), onSuccess: (x) => baixar(`NFe-${n?.numero ?? ""}-${n?.chave}.xml`, x), onError: (e) => toast.error((e as Error).message) });
  const [confirmando, setConfirmando] = React.useState(false);
  const confirmarFn = useServerFn(confirmarRecebimentoNotaSefaz);
  const confirmar = useMutation({
    mutationFn: () => confirmarFn({ data: { id: id! } }),
    onSuccess: (r) => { (r.xml ? toast.success : r.confirmada ? toast.info : toast.error)(r.mensagem, { duration: 12000 }); setConfirmando(false); },
    onError: (e) => toast.error((e as Error).message, { duration: 10000 }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["compras"] }),
  });
  const foraDoPrazo = !!n && !n.completa && n.ciencia?.status === "fora_do_prazo" && n.situacao !== "cancelada" && n.status !== "ignorada";
  const vinculados = n?.itens.filter((i) => i.sugestao).length ?? 0;

  return (
    <Dialog open={!!id} onOpenChange={(o) => { if (!o) { setMotivo(null); setConfirmando(false); fechar(); } }}>
      <DialogContent className="max-h-[94vh] max-w-6xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>NF-e {n ? `nº ${n.numero ?? "—"}${n.serie ? ` / série ${n.serie}` : ""}` : "…"}</DialogTitle>
          <DialogDescription>{n ? `${n.emitente_nome ?? "Fornecedor"} · ${formatarCnpj(n.emitente_cnpj)} · emitida em ${dataBR(n.data_emissao)}` : "Carregando…"}</DialogDescription>
        </DialogHeader>
        {q.error && <ErrorState message={(q.error as Error).message} />}
        {n && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-[12px] bg-cream-2 px-4 py-3"><p className="ledger-eyebrow">Valor da nota</p><p className="text-xl font-bold tabular-nums">{formatBRLFromCents(n.valor_cents)}</p></div>
              <div className="rounded-[12px] bg-cream-2 px-4 py-3"><p className="ledger-eyebrow">Itens</p><p className="text-xl font-bold tabular-nums">{n.itens.length}</p><p className="text-xs text-ledger-muted">{vinculados} já reconhecido(s) no estoque</p></div>
              <div className="rounded-[12px] bg-cream-2 px-4 py-3"><p className="ledger-eyebrow">Peças na nota</p><p className="text-xl font-bold tabular-nums">{n.itens.reduce((s, i) => s + i.quantidade, 0).toLocaleString("pt-BR")}</p></div>
              <div className="rounded-[12px] bg-cream-2 px-4 py-3"><p className="ledger-eyebrow">Situação</p><p className="text-base font-semibold">{n.situacao === "cancelada" ? "Cancelada pelo fornecedor" : STATUS_NOTA[n.status].rotulo}</p></div>
            </div>
            {!n.completa ? (
              foraDoPrazo ? (
                <div className="space-y-3 rounded-[10px] bg-warning/10 px-4 py-3 text-warning" data-testid="nota-fora-do-prazo">
                  <p>A SEFAZ entregou só o resumo desta nota, porque ela chegou aqui com mais de 10 dias. {pode ? <>Se a mercadoria já chegou, <b>confirme o recebimento</b>: a SEFAZ libera o XML completo. Ou use <b>Enviar XML</b> com o arquivo do fornecedor.</> : <>Quem cuida das notas pode confirmar o recebimento para a SEFAZ liberar o XML completo.</>}</p>
                  {pode && (confirmando ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-ledger-text">A Lardan recebeu a mercadoria desta nota? Isso fica registrado na SEFAZ.</span>
                      <button type="button" className="admin-btn" disabled={confirmar.isPending} onClick={() => setConfirmando(false)}>Voltar</button>
                      <button type="button" className="admin-btn-primary" disabled={confirmar.isPending} onClick={() => confirmar.mutate()}>
                        {confirmar.isPending ? <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" /> : null}Sim, recebemos
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="admin-btn-primary" onClick={() => setConfirmando(true)}>Confirmar recebimento e buscar XML</button>
                  ))}
                </div>
              ) : (
              <p className="rounded-[10px] bg-warning/10 px-4 py-3 text-warning">
                {n.ciencia?.status === "enviada"
                    ? <>A SEFAZ entregou só o resumo desta nota. O pedido do XML completo já foi enviado: ele costuma chegar em alguns minutos — clique em <b>Sincronizar</b> de novo, ou use <b>Enviar XML</b> com o arquivo que o fornecedor mandou.</>
                    : <>A SEFAZ entregou só o resumo desta nota. Clique em <b>Sincronizar</b> de novo para pedir o XML completo, ou use <b>Enviar XML</b> com o arquivo que o fornecedor mandou.</>}
              </p>
              )
            ) : (
              <>
                <p className="rounded-[10px] border border-line bg-surface-muted px-4 py-3 text-ledger-text">
                  Valores e quantidades abaixo são os <b>da nota fiscal</b>. No pedido de compra você corrige nome, quantidade e o <b>custo real</b> de cada peça — é o custo do pedido que vai para o estoque.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr>{["#", "Código", "Descrição na nota", "NCM", "CFOP", "Un", "Qtd", "Unitário", "Total", "No estoque"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                    <tbody>{n.itens.map((i) => (
                      <tr key={i.numero} className="border-t border-line-soft align-top">
                        <td className={`${td} tabular-nums text-ledger-muted`}>{i.numero}</td>
                        <td className={`${td} font-mono text-xs`}>{i.codigo ?? "—"}{i.ean ? <span className="block text-[10px] text-ledger-muted">EAN {i.ean}</span> : null}</td>
                        <td className={td}>{i.descricao}{i.info_adicional ? <span className="block text-[11px] text-ledger-muted">{i.info_adicional}</span> : null}</td>
                        <td className={`${td} tabular-nums text-xs`}>{i.ncm ?? "—"}</td>
                        <td className={`${td} tabular-nums text-xs`}>{i.cfop ?? "—"}</td>
                        <td className={`${td} text-xs`}>{i.unidade ?? "—"}</td>
                        <td className={`${td} tabular-nums`}>{i.quantidade.toLocaleString("pt-BR")}</td>
                        <td className={`${td} tabular-nums`}>{i.valor_unitario.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 4 })}</td>
                        <td className={`${td} tabular-nums`}>{i.valor_total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
                        <td className={td}>{i.sugestao ? <span className="block max-w-[14rem]"><span className="font-medium">{i.sugestao.produto}</span><span className="block text-[11px] text-success">{COMO_SUGESTAO[i.sugestao.como]}</span></span> : <span className="text-xs text-ledger-muted">vincular no pedido</span>}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                {n.duplicatas?.length ? <p className="text-xs text-ledger-muted">Parcelas na nota: {n.duplicatas.map((p) => `${p.numero ?? "—"} · ${dataBR(p.vencimento)} · ${p.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`).join("  |  ")}</p> : null}
              </>
            )}
            {motivo !== null && (
              <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line p-3">
                <input className="admin-input flex-1" autoFocus placeholder="Por que ignorar? (ex.: material de escritório, não é peça)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                <button type="button" className="admin-btn" onClick={() => setMotivo(null)}>Voltar</button>
                <button type="button" className="admin-btn-primary" disabled={ignorar.isPending || motivo.trim().length < 3} onClick={() => ignorar.mutate()}>Ignorar nota</button>
              </div>
            )}
          </div>
        )}
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {n?.tem_xml && <button type="button" className="admin-btn" disabled={xml.isPending} onClick={() => xml.mutate()}><Download aria-hidden className="mr-2 inline size-4" />Baixar XML</button>}
            {pode && n && n.status === "nova" && motivo === null && <button type="button" className="admin-btn" onClick={() => setMotivo("")}>Ignorar</button>}
            {pode && n?.status === "ignorada" && <button type="button" className="admin-btn" onClick={() => reativar.mutate()}>Voltar para a lista</button>}
          </div>
          {n?.pedido ? (
            <Link to="/admin/estoque/compras/$id" params={{ id: n.pedido.id }} className="admin-btn-primary"><ShoppingCart aria-hidden className="mr-2 inline size-4" />Abrir {n.pedido.codigo}</Link>
          ) : pode && n?.completa && n.situacao !== "cancelada" && n.status !== "ignorada" ? (
            <button type="button" className="admin-btn-primary" disabled={criar.isPending} onClick={() => criar.mutate()}>
              {criar.isPending ? <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" /> : <ShoppingCart aria-hidden className="mr-2 inline size-4" />}Criar pedido de compra desta nota
            </button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
