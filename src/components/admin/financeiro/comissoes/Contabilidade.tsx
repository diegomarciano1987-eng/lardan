/**
 * 0455 — Contabilidade: todas as notas por movimento (remessa, retorno, venda, perda) com XML e DANFE,
 * lote de XMLs do período em .zip e o pacote do contador (Excel com notas, vendas, comissões, acertos e movimentos).
 */
import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { zipSync, strToU8 } from "fflate";
import { Archive, Download, FileCode2, FileText, Loader2, Package } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { EmptyState, ErrorState, Skeleton } from "@/components/admin/ui";
import { focusArquivos, focusDanfeXml } from "@/lib/focus/focus.functions";
import { brl, compacto, dataBR, rotuloMes } from "@/lib/relatorios";
import {
  acertosResultado, comissoesConsultoras, contabMovimentos, contabNotas, OPERACAO, planilhaVarias, vendasLista, type LinhaNota,
} from "@/lib/comissoes";
import { botaoChip, Cartao, COR, Dica, EIXO, eixoValor, Kpi, Legenda } from "@/components/admin/financeiro/relatorios/comum";
import { useAtraso } from "./CentralComissoes";

const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-1.5 pr-3 align-middle";
const btn = "inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 text-xs font-semibold text-ledger-text hover:bg-cream-2 disabled:opacity-40";
const OPS: [string | null, string][] = [[null, "Todas"], ["remessa", "Remessa"], ["devolucao", "Retorno"], ["venda", "Venda"], ["perda", "Perda"]];
const COR_OP: Record<string, string> = { remessa: COR.s1, devolucao: COR.s2, venda: COR.s3, perda: COR.s4 };

function baixar(nome: string, dados: BlobPart, tipo: string) {
  const url = URL.createObjectURL(new Blob([dados], { type: tipo }));
  const a = document.createElement("a");
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const nomeXml = (n: LinhaNota) => `${n.operacao}-${n.numero ?? "sn"}-${n.chave ?? n.ref}.xml`;

export function Contabilidade({ de, ate }: { de: string; ate: string }) {
  const [aba, setAba] = React.useState<"notas" | "pacote">("notas");
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Contabilidade" className="flex gap-1.5">
        <button type="button" role="tab" aria-selected={aba === "notas"} className={botaoChip(aba === "notas")} onClick={() => setAba("notas")}>Notas fiscais e XML</button>
        <button type="button" role="tab" aria-selected={aba === "pacote"} className={botaoChip(aba === "pacote")} onClick={() => setAba("pacote")}>Pacote do contador</button>
      </div>
      {aba === "notas" ? <Notas de={de} ate={ate} /> : <Pacote de={de} ate={ate} />}
    </div>
  );
}

function Notas({ de, ate }: { de: string; ate: string }) {
  const [operacao, setOperacao] = React.useState<string | null>(null);
  const [fonte, setFonte] = React.useState("todas");
  const [buscaTxt, setBusca] = React.useState("");
  const busca = useAtraso(buscaTxt);
  const q = useQuery({ queryKey: ["contab", "notas", de, ate, operacao, fonte, busca], queryFn: () => contabNotas(de, ate, operacao, busca, fonte), placeholderData: keepPreviousData });
  const xmlFn = useServerFn(focusDanfeXml);
  const arqFn = useServerFn(focusArquivos);
  const [lote, setLote] = React.useState<{ feito: number; total: number } | null>(null);

  async function umXml(n: LinhaNota) {
    try { const r = await xmlFn({ data: { ref: n.ref! } }); baixar(nomeXml(n), r.xml, "application/xml"); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function danfe(n: LinhaNota) {
    try { const r = await arqFn({ data: { ref: n.ref! } }); if (r.danfe) window.open(r.danfe, "_blank", "noopener"); else toast.error("DANFE ainda não disponível."); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function loteXml() {
    const alvo = (q.data?.linhas ?? []).filter((n) => n.fonte === "cloud" && n.tem_xml && n.ref && n.ambiente === "producao");
    if (!alvo.length) { toast.error("Nenhuma nota autorizada com XML no filtro."); return; }
    const arquivos: Record<string, Uint8Array> = {};
    const falhas: string[] = [];
    setLote({ feito: 0, total: alvo.length });
    for (let i = 0; i < alvo.length; i += 4) {
      await Promise.all(alvo.slice(i, i + 4).map(async (n) => {
        try { const r = await xmlFn({ data: { ref: n.ref! } }); arquivos[`${n.operacao}/${nomeXml(n)}`] = strToU8(r.xml); }
        catch (e) { falhas.push(`${n.operacao} nº ${n.numero ?? "—"}: ${(e as Error).message}`); }
      }));
      setLote({ feito: Math.min(i + 4, alvo.length), total: alvo.length });
    }
    if (falhas.length) arquivos["LEIA-falhas.txt"] = strToU8(falhas.join("\n"));
    baixar(`xml-lardan-${de}-a-${ate}.zip`, zipSync(arquivos, { level: 6 }) as Uint8Array<ArrayBuffer>, "application/zip");
    setLote(null);
    if (falhas.length) toast.warning(`${alvo.length - falhas.length} XMLs no .zip; ${falhas.length} não baixaram (lista no arquivo LEIA-falhas.txt).`);
    else toast.success(`${alvo.length} XMLs no .zip.`);
  }

  const n = q.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {OPS.map(([k, r]) => <button key={r} type="button" className={botaoChip(operacao === k)} onClick={() => setOperacao(k)}>{r}</button>)}
        <span className="mx-1 text-xs text-ledger-muted">·</span>
        {([["todas", "Cloud + SmallData"], ["cloud", "Cloud"], ["smalldata", "SmallData"]] as const).map(([k, r]) =>
          <button key={k} type="button" className={botaoChip(fonte === k)} onClick={() => setFonte(k)}>{r}</button>)}
        <input className="h-9 min-w-[14rem] flex-1 rounded-[10px] border border-line bg-surface px-3 text-sm outline-none focus:border-champagne"
          placeholder="Número, chave, consultora, VEN-… ou MAL-…" value={buscaTxt} onChange={(e) => setBusca(e.target.value)} />
        <button type="button" className={btn} disabled={!!lote || !n} onClick={() => void loteXml()}>
          {lote ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : <Archive aria-hidden className="size-3.5" />}
          {lote ? `Baixando ${lote.feito}/${lote.total}…` : "Baixar XMLs do período (.zip)"}
        </button>
      </div>
      {q.error && <ErrorState message={(q.error as Error).message} />}
      {!n ? <div className="space-y-2"><Skeleton className="h-24" /><Skeleton className="h-64" /></div> : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-5">
            <Kpi destaque rotulo="Notas no período" valor={String(n.totais.notas)} detalhe={`${n.totais.autorizadas} autorizadas · ${n.totais.canceladas} canceladas`} />
            {["remessa", "devolucao", "venda", "perda"].map((op) => {
              const o = n.totais.por_operacao.find((x) => x.operacao === op);
              return <Kpi key={op} rotulo={OPERACAO[op]!} valor={compacto(o?.valor_cents ?? 0)} detalhe={`${o?.notas ?? 0} notas · ${o?.pecas ?? 0} peças`} />;
            })}
          </div>
          {(n.totais.com_problema > 0 || n.totais.homologacao > 0) && (
            <p className="rounded-[10px] bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
              {n.totais.com_problema > 0 && `${n.totais.com_problema} nota(s) com erro ou rejeição — não entram nos totais. `}
              {n.totais.homologacao > 0 && `${n.totais.homologacao} nota(s) de homologação (teste) — sem valor fiscal.`}
            </p>
          )}
          <div className="grid gap-4 xl:grid-cols-3">
            <Cartao className="xl:col-span-2" titulo="Valor das notas por mês" sub="Autorizadas, por movimento"
              acao={<Legenda itens={["remessa", "devolucao", "venda", "perda"].map((k) => ({ cor: COR_OP[k]!, rotulo: OPERACAO[k]!.split(" (")[0]! }))} />}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={n.totais.por_mes.map((m) => ({ ...m, rot: rotuloMes(m.mes) }))} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                    <CartesianGrid stroke={COR.grade} vertical={false} />
                    <XAxis dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} />
                    <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={eixoValor} width={64} />
                    <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
                    {["remessa", "devolucao", "venda", "perda"].map((k) => <Bar key={k} name={OPERACAO[k]!.split(" (")[0]!} dataKey={k} fill={COR_OP[k]} radius={[4, 4, 0, 0]} maxBarSize={16} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Cartao>
            <Cartao titulo="Por CFOP" sub="Notas autorizadas">
              {!n.totais.por_cfop.length ? <p className="text-sm text-ledger-muted">—</p> : (
                <table className="w-full text-sm"><thead><tr><th className={th}>CFOP</th><th className={th}>Notas</th><th className={th}>Valor</th></tr></thead>
                  <tbody>{n.totais.por_cfop.map((c) => <tr key={c.cfop} className="border-t border-line-soft"><td className={`${td} font-semibold`}>{c.cfop}</td><td className={`${td} tabular-nums`}>{c.notas}</td><td className={`${td} tabular-nums`}>{brl(c.valor_cents)}</td></tr>)}</tbody></table>
              )}
            </Cartao>
          </div>
          <Cartao titulo="Notas fiscais" sub="Cada movimento da maleta com a sua nota: remessa, retorno, venda e perda">
            {!n.linhas.length ? <EmptyState title="Nenhuma nota no período" description="Mude o período, o movimento ou a busca." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr>{["Data", "Movimento", "Nº / série", "Destinatário", "Maleta / venda", "Peças", "Valor", "Situação", "Arquivos"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>{n.linhas.map((l, i) => (
                    <tr key={`${l.fonte}${l.ref ?? i}`} className={`border-t border-line-soft ${l.status !== "autorizado" ? "text-ledger-muted" : ""}`}>
                      <td className={`${td} tabular-nums`}>{dataBR(l.data)}</td>
                      <td className={td}><span className="inline-flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm" style={{ background: COR_OP[l.operacao] ?? COR.mudo }} />{OPERACAO[l.operacao]?.split(" (")[0] ?? l.operacao}</span>
                        <span className="block text-[11px] text-ledger-muted">CFOP {l.cfop ?? "—"}{l.fonte === "smalldata" ? " · SmallData" : ""}</span></td>
                      <td className={`${td} tabular-nums`}>{l.numero ?? "—"}{l.serie ? ` / ${l.serie}` : ""}{l.chave ? <span className="block max-w-[11rem] truncate text-[10px] text-ledger-muted" title={l.chave}>{l.chave}</span> : null}</td>
                      <td className={td}>{l.destinatario ?? "—"}</td>
                      <td className={td}>{l.maleta ?? "—"}{l.venda && l.operacao === "venda" ? <span className="block text-[11px] font-semibold">{l.venda}</span> : null}{l.remessa ? <span className="block text-[11px] text-ledger-muted">rem. {l.remessa}</span> : null}</td>
                      <td className={`${td} tabular-nums`}>{l.pecas}</td>
                      <td className={`${td} tabular-nums font-semibold`}>{brl(l.valor_cents)}</td>
                      <td className={`${td} text-xs`}>{l.status}{l.ambiente === "homologacao" ? " · teste" : ""}{l.anulada ? " · anulada" : ""}</td>
                      <td className={td}>
                        {l.fonte === "cloud" && l.ref ? (
                          <div className="flex gap-1">
                            <button type="button" className={btn} disabled={!l.tem_xml} onClick={() => void umXml(l)} title="Baixar XML"><FileCode2 aria-hidden className="size-3.5" />XML</button>
                            <button type="button" className={btn} disabled={!l.tem_danfe && !l.tem_xml} onClick={() => void danfe(l)} title="Abrir DANFE"><FileText aria-hidden className="size-3.5" />DANFE</button>
                          </div>
                        ) : <span className="text-[11px] text-ledger-muted">arquivo no SmallData</span>}
                      </td>
                    </tr>))}</tbody>
                </table>
              </div>
            )}
          </Cartao>
        </>
      )}
    </div>
  );
}

function Pacote({ de, ate }: { de: string; ate: string }) {
  const [gerando, setGerando] = React.useState(false);
  async function gerar() {
    setGerando(true);
    try {
      const f = { de, ate, remessa: null, busca: "" };
      const [notas, vendas, com, ace, mov] = await Promise.all([
        contabNotas(de, ate, null, "", "todas"), vendasLista(f, "todas", null), comissoesConsultoras(f), acertosResultado(f), contabMovimentos(de, ate),
      ]);
      planilhaVarias(`contabilidade-lardan-${de}-a-${ate}`, [
        { nome: "Notas fiscais", linhas: notas.linhas.map((n) => ({ ...n, operacao: OPERACAO[n.operacao] ?? n.operacao })) as unknown as Record<string, unknown>[], colunas: [
          { chave: "data", titulo: "Data", tipo: "data" }, { chave: "operacao", titulo: "Movimento" }, { chave: "cfop", titulo: "CFOP" },
          { chave: "numero", titulo: "Número" }, { chave: "serie", titulo: "Série" }, { chave: "chave", titulo: "Chave de acesso" }, { chave: "status", titulo: "Situação" },
          { chave: "ambiente", titulo: "Ambiente" }, { chave: "destinatario", titulo: "Destinatário" }, { chave: "maleta", titulo: "Maleta" }, { chave: "venda", titulo: "Venda" },
          { chave: "remessa", titulo: "Remessa" }, { chave: "pecas", titulo: "Peças" }, { chave: "valor_cents", titulo: "Valor da nota", tipo: "brl" }, { chave: "fonte", titulo: "Fonte" }] },
        { nome: "Vendas", linhas: vendas.linhas.map((v) => ({ ...v, nf_numero: v.nf?.numero ?? null, nf_chave: v.nf?.chave ?? null })) as unknown as Record<string, unknown>[], colunas: [
          { chave: "data", titulo: "Data", tipo: "data" }, { chave: "venda", titulo: "Venda" }, { chave: "maleta", titulo: "Maleta" }, { chave: "consultora", titulo: "Consultora" },
          { chave: "codigo", titulo: "Código" }, { chave: "remessa", titulo: "Remessa" }, { chave: "pecas_vendidas", titulo: "Peças" },
          { chave: "vendido_cents", titulo: "Venda bruta (varejo)", tipo: "brl" }, { chave: "comissao_cents", titulo: "Comissão da consultora", tipo: "brl" },
          { chave: "liquido_cents", titulo: "Líquido Lardan", tipo: "brl" }, { chave: "valor_fiscal_cents", titulo: "Valor fiscal (1/3)", tipo: "brl" },
          { chave: "nf_numero", titulo: "NF de venda" }, { chave: "nf_chave", titulo: "Chave NF de venda" }, { chave: "fonte", titulo: "Fonte" }] },
        { nome: "Comissões", linhas: com.linhas as unknown as Record<string, unknown>[], colunas: [
          { chave: "consultora", titulo: "Consultora" }, { chave: "codigo", titulo: "Código" }, { chave: "vendas", titulo: "Vendas" },
          { chave: "vendido_cents", titulo: "Vendido", tipo: "brl" }, { chave: "comissao_cents", titulo: "Comissão", tipo: "brl" },
          { chave: "comissao_paga_cents", titulo: "Paga", tipo: "brl" }, { chave: "comissao_a_liberar_cents", titulo: "A liberar", tipo: "brl" }] },
        { nome: "Acertos", linhas: ace.linhas as unknown as Record<string, unknown>[], colunas: [
          { chave: "data", titulo: "Data", tipo: "data" }, { chave: "consultora", titulo: "Consultora" }, { chave: "vendas", titulo: "Vendas" },
          { chave: "a_pagar_cents", titulo: "A pagar", tipo: "brl" }, { chave: "dinheiro_cents", titulo: "Dinheiro", tipo: "brl" },
          { chave: "cheque_compensado_cents", titulo: "Cheque compensado", tipo: "brl" }, { chave: "cheque_custodia_cents", titulo: "Cheque em custódia", tipo: "brl" },
          { chave: "pix_cents", titulo: "Pix", tipo: "brl" }, { chave: "cartao_cents", titulo: "Cartão", tipo: "brl" }, { chave: "boleto_cents", titulo: "Boleto", tipo: "brl" },
          { chave: "outro_cents", titulo: "Outros", tipo: "brl" }, { chave: "saldo_cents", titulo: "Saldo", tipo: "brl" }] },
        { nome: "Recebimentos e pagamentos", linhas: mov as unknown as Record<string, unknown>[], colunas: [
          { chave: "data", titulo: "Data", tipo: "data" }, { chave: "tipo", titulo: "Tipo" }, { chave: "valor_cents", titulo: "Valor", tipo: "brl" },
          { chave: "conta_bancaria", titulo: "Conta bancária" }, { chave: "conta_contabil", titulo: "Conta contábil" }, { chave: "conta_contabil_nome", titulo: "Nome da conta" },
          { chave: "pessoa", titulo: "Pessoa" }, { chave: "titulo", titulo: "Título" }, { chave: "documento", titulo: "Documento" }, { chave: "descricao", titulo: "Descrição" },
          { chave: "competencia", titulo: "Competência", tipo: "data" }, { chave: "referencia", titulo: "Referência" }] },
      ]);
      toast.success("Pacote do contador gerado.");
    } catch (e) { toast.error((e as Error).message); } finally { setGerando(false); }
  }
  return (
    <Cartao titulo="Pacote do contador" sub={`${dataBR(de)} a ${dataBR(ate)} · um Excel com tudo o que se mexeu no período`}>
      <ul className="mb-4 grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-5">
        {[["Notas fiscais", "Remessa, retorno, venda e perda, com CFOP e chave"], ["Vendas", "Cada VEN: bruto, comissão, líquido e valor fiscal (1/3)"],
          ["Comissões", "Por consultora: paga e a liberar"], ["Acertos", "Como cada acerto foi pago"], ["Recebimentos e pagamentos", "Baixas por conta bancária e conta contábil"]].map(([t, d]) => (
          <li key={t} className="rounded-[10px] bg-cream-2 px-3 py-2"><span className="block font-semibold">{t}</span><span className="text-xs text-ledger-muted">{d}</span></li>))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={gerando} onClick={() => void gerar()}>
          {gerando ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : <Package aria-hidden className="size-3.5" />}{gerando ? "Gerando…" : "Gerar pacote (.xlsx)"}
        </button>
        <span className="inline-flex items-center gap-1 text-xs text-ledger-muted"><Download aria-hidden className="size-3.5" />Os XMLs vão no .zip da aba "Notas fiscais e XML".</span>
      </div>
    </Cartao>
  );
}
