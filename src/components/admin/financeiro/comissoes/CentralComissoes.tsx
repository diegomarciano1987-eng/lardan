/**
 * 0455 — Central de Comissões: Comissões (por consultora), Acertos (resultado e formas de pagamento) e Vendas (VEN).
 * Todo acerto de maleta é uma venda: MAL-00738 → VEN-00738. Números do motor do acerto (kit_pre_baixas).
 */
import * as React from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FileText, Receipt, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/admin/ui";
import { brl, compacto, dataBR, pct, rotuloMes } from "@/lib/relatorios";
import {
  acertoContabilReprocessar, acertosResultado, comissoesConsultoras, comissoesDreConferencia, ORIGEM, smalldataAcertos, SITUACAO_ACERTO, SITUACAO_VENDA, vendaDetalhe, vendasLista, type FiltroCentral,
} from "@/lib/comissoes";
import { BarraFina, botaoChip, Cartao, COR, Dica, EIXO, eixoValor, Exportar, Kpi, Legenda } from "@/components/admin/financeiro/relatorios/comum";

const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-1.5 pr-3 align-middle";
const inputCls = "h-9 rounded-[10px] border border-line bg-surface px-3 text-sm text-ledger-text outline-none focus:border-champagne";
const carregando = <div className="space-y-2"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;

/** Barra de filtros comum: remessa e busca inteligente (nome, código da consultora, VEN ou MAL). */
export function FiltrosCentral({ remessa, setRemessa, busca, setBusca, placeholder }: {
  remessa: string; setRemessa: (v: string) => void; busca: string; setBusca: (v: string) => void; placeholder?: string | undefined;
}) {
  return (
    <div className="rel-sem-impressao flex flex-wrap items-center gap-2">
      <label className="relative min-w-[16rem] flex-1">
        <Search aria-hidden className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ledger-muted" />
        <input className={`${inputCls} w-full pl-8`} placeholder={placeholder ?? "Nome ou código da consultora, VEN-… ou MAL-…"} value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>
      <input className={`${inputCls} w-36`} inputMode="numeric" placeholder="Nº da remessa" value={remessa} onChange={(e) => setRemessa(e.target.value.replace(/\D/g, ""))} />
    </div>
  );
}

/** Atraso de digitação para a busca não consultar a cada letra. */
export function useAtraso<T>(v: T, ms = 350) {
  const [x, setX] = React.useState(v);
  React.useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return x;
}

// ───────────────────────────── COMISSÕES ─────────────────────────────
export function AbaComissoes({ f }: { f: FiltroCentral }) {
  const q = useQuery({ queryKey: ["com", "comissoes", f], queryFn: () => comissoesConsultoras(f), placeholderData: keepPreviousData });
  const sd = useQuery({ queryKey: ["com", "smalldata", f], queryFn: () => smalldataAcertos(f), placeholderData: keepPreviousData });
  const [fonte, setFonte] = React.useState<"todas" | "cloud" | "smalldata">("todas");
  if (q.error) return <ErrorState message={(q.error as Error).message} />;
  const c = q.data;
  if (!c) return carregando;
  type Linha = { chave: string; fonte: "cloud" | "smalldata"; consultora: string; codigo: string | null; praca: string | null; representante: string | null;
    remessas: string | null; vendas: number; vendido_cents: number; comissao_cents: number | null; pct_medio: number | null; paga_cents: number | null;
    a_pagar_cents: number | null; pendentes: number; sem_registro: number; ultimo: string };
  const cloud: Linha[] = c.linhas.map((l) => ({ chave: `c${l.party_id}`, fonte: "cloud", consultora: l.consultora, codigo: l.codigo, praca: l.praca, representante: l.representante,
    remessas: l.remessas, vendas: l.vendas, vendido_cents: l.vendido_cents, comissao_cents: l.comissao_cents, pct_medio: l.pct_medio, paga_cents: l.comissao_paga_cents,
    a_pagar_cents: l.comissao_a_pagar_cents ?? l.comissao_a_liberar_cents, pendentes: l.pendentes ?? 0, sem_registro: 0, ultimo: l.ultimo_acerto }));
  const legado: Linha[] = (sd.data?.por_consultora ?? []).map((l) => ({ chave: `s${l.codcli}`, fonte: "smalldata", consultora: l.consultora, codigo: l.codigo, praca: l.praca,
    representante: l.representante, remessas: l.remessas, vendas: l.acertos, vendido_cents: l.vendido_cents, comissao_cents: l.comissao_cents, pct_medio: l.pct_medio,
    paga_cents: l.comissao_cents, a_pagar_cents: null, pendentes: 0, sem_registro: l.sem_registro, ultimo: l.ultimo_acerto }));
  const linhas = [...(fonte !== "smalldata" ? cloud : []), ...(fonte !== "cloud" ? legado : [])].sort((a, b) => (b.comissao_cents ?? 0) - (a.comissao_cents ?? 0));
  const sdTot = sd.data?.totais ?? {};
  const totCom = (fonte !== "smalldata" ? c.totais.comissao_cents : 0) + (fonte !== "cloud" ? Number(sdTot["comissao_cents"] ?? 0) : 0);
  const totVend = (fonte !== "smalldata" ? c.totais.vendido_cents : 0) + (fonte !== "cloud" ? Number(sdTot["vendido_cents"] ?? 0) : 0);
  const aPagar = fonte !== "smalldata" ? (c.totais.comissao_a_pagar_cents ?? c.totais.comissao_a_liberar_cents) : 0;
  const max = Math.max(1, ...linhas.map((l) => l.comissao_cents ?? 0));
  return (
    <div className="space-y-4">
      <div className="rel-sem-impressao flex flex-wrap gap-2">
        {([["todas", "Cloud + SmallData"], ["cloud", "Só Cloud"], ["smalldata", "Só SmallData"]] as const).map(([k, r]) =>
          <button key={k} type="button" className={botaoChip(fonte === k)} onClick={() => setFonte(k)}>{r}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-5">
        <Kpi destaque rotulo="Comissão das consultoras" valor={compacto(totCom)} detalhe={totVend ? `${pct((100 * totCom) / totVend)} do vendido` : undefined} />
        <Kpi rotulo="Já paga" valor={compacto(totCom - aPagar)} detalhe="retida no acerto (compensação) ou paga pelo financeiro" />
        <Kpi rotulo="A pagar às consultoras" valor={compacto(aPagar)} tom={aPagar > 0 ? "alerta" : undefined} detalhe="conta a pagar em aberto: app/Pix pagaram mais que o líquido" />
        <Kpi rotulo="Vendido pela rede" valor={compacto(totVend)} detalhe="entra inteiro em 3.1.1" />
        <Kpi rotulo="Consultoras" valor={String(new Set(linhas.map((l) => l.consultora)).size)} detalhe={`faixas: ${c.faixas.map((x) => `${x.percentual}% a partir de ${compacto(x.min_cents)}`).join(" · ")}`} />
      </div>
      {fonte !== "smalldata" && <ConferenciaDre de={f.de} ate={f.ate} />}
      {c.por_mes.length > 1 && fonte !== "smalldata" && (
        <Cartao titulo="Comissão por mês (Cloud)" sub="Acertos fechados no mês" acao={<Legenda itens={[{ cor: COR.s1Suave, rotulo: "Vendido" }, { cor: COR.s1, rotulo: "Comissão" }]} />}>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c.por_mes.map((m) => ({ ...m, rot: rotuloMes(m.mes) }))} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} />
                <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={eixoValor} width={64} />
                <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
                <Bar name="Vendido" dataKey="vendido_cents" fill={COR.s1Suave} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar name="Comissão" dataKey="comissao_cents" fill={COR.s1} radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
      )}
      <Cartao titulo="Comissão por consultora" sub="Cloud e SmallData, cada acerto na sua data"
        acao={<Exportar nome="comissoes-consultoras" linhas={linhas as unknown as Record<string, unknown>[]} colunas={[
          { chave: "fonte", titulo: "Fonte" }, { chave: "consultora", titulo: "Consultora" }, { chave: "codigo", titulo: "Código" }, { chave: "praca", titulo: "Praça" },
          { chave: "representante", titulo: "Representante" }, { chave: "remessas", titulo: "Remessas" }, { chave: "vendas", titulo: "Acertos" },
          { chave: "vendido_cents", titulo: "Vendido", tipo: "brl" }, { chave: "comissao_cents", titulo: "Comissão", tipo: "brl" },
          { chave: "pct_medio", titulo: "% médio", tipo: "pct" }, { chave: "paga_cents", titulo: "Comissão paga", tipo: "brl" },
          { chave: "a_pagar_cents", titulo: "A pagar à consultora", tipo: "brl" }, { chave: "ultimo", titulo: "Último acerto", tipo: "data" }]} />}>
        {!linhas.length ? <EmptyState title="Nenhum acerto no período" description="A comissão nasce no fechamento do acerto da maleta." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>{["Consultora", "Remessa", "Acertos", "Vendido", "Faixa", "Comissão", "", "Paga", "A pagar", "Último acerto"].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
              <tbody>{linhas.map((l) => (
                <tr key={l.chave} className="border-t border-line-soft">
                  <td className={td}><span className="font-medium">{l.consultora}</span>{l.codigo ? <span className="ml-1 text-xs text-ledger-muted">{l.codigo}</span> : null}
                    {l.fonte === "smalldata" ? <span className="ml-1 rounded-full bg-cream-2 px-1.5 py-0.5 text-[10px] font-semibold text-ledger-muted">SmallData</span> : null}
                    <span className="block text-[11px] text-ledger-muted">{l.praca ?? "sem praça"} · {l.representante ?? "sem representante"}</span></td>
                  <td className={`${td} tabular-nums text-ledger-muted`}>{l.remessas ?? "—"}</td>
                  <td className={`${td} tabular-nums`}>{l.vendas}</td>
                  <td className={`${td} tabular-nums`}>{brl(l.vendido_cents)}</td>
                  <td className={`${td} tabular-nums`}>{pct(l.pct_medio, 0)}</td>
                  <td className={`${td} tabular-nums font-semibold`}>{l.comissao_cents == null ? "—" : brl(l.comissao_cents)}
                    {l.sem_registro ? <span className="block text-[11px] font-normal text-ledger-muted">{l.sem_registro} acerto(s) sem pagamento registrado</span> : null}</td>
                  <td className={`${td} w-24`}><BarraFina valor={l.comissao_cents ?? 0} max={max} /></td>
                  <td className={`${td} tabular-nums`} style={{ color: l.paga_cents ? COR.sobe : undefined }}>{l.paga_cents == null ? "—" : brl(l.paga_cents)}</td>
                  <td className={`${td} tabular-nums`} style={{ color: l.a_pagar_cents ? COR.desce : undefined }}>{l.a_pagar_cents == null ? "—" : brl(l.a_pagar_cents)}
                    {l.pendentes ? <span className="block text-[11px] text-amber-700">{l.pendentes} a conferir</span> : null}</td>
                  <td className={`${td} tabular-nums text-ledger-muted`}>{dataBR(l.ultimo)}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </Cartao>
      <p className="text-xs text-ledger-muted">
        Cloud: cada acerto lança a venda inteira em 3.1.1 e a comissão como conta a pagar em 4.3.2, que já nasce paga (ela reteve a comissão ao pagar o líquido).
        Quando as clientes pagaram pelo app mais do que o líquido, o que sobra da comissão fica a pagar à consultora.
        SmallData: comissão = valor do acerto − o que ela pagou (dinheiro, cheque, a prazo, boleto e cartão); sem pagamento registrado, a comissão não é estimada. O SmallData só aparece aqui, não no DRE.
      </p>
    </div>
  );
}

/** 0466: a comissão no DRE mês a mês — automática (acertos do Cloud), manuais guardadas fora do DRE e o que ainda pede conferência. */
function ConferenciaDre({ de, ate }: { de: string; ate: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["com", "dre-conf", de, ate], queryFn: () => comissoesDreConferencia(de, ate), placeholderData: keepPreviousData });
  const rep = useMutation({
    mutationFn: (chave: string | null) => acertoContabilReprocessar(chave),
    onSuccess: (r) => { toast.success(`${r.reprocessados} acerto(s) reprocessado(s)${r.falhas ? `, ${r.falhas} ainda com problema` : ""}.`); void qc.invalidateQueries({ queryKey: ["com"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const d = q.data;
  if (!d) return null;
  const meses = d.meses.filter((m) => m.automatica_cents || m.manual_no_dre_cents || m.manual_guardada_cents || m.smalldata_cents);
  if (!meses.length && !d.pendentes.length) return null;
  return (
    <Cartao titulo="Comissão no DRE" sub="4.3.2 por mês: a automática dos acertos; as lançadas à mão (Conta Azul) ficam guardadas fora do DRE para não contar em dobro">
      {meses.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{["Mês", "Venda dos acertos (3.1.1)", "Comissão automática", "Manual guardada", "Manual ainda no DRE", "SmallData (só informativo)"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>{meses.map((m) => (
              <tr key={m.mes} className="border-t border-line-soft">
                <td className={`${td} font-medium`}>{rotuloMes(m.mes)}</td>
                <td className={`${td} tabular-nums`}>{brl(m.venda_cloud_cents)}</td>
                <td className={`${td} tabular-nums font-semibold`}>{brl(m.automatica_cents)}</td>
                <td className={`${td} tabular-nums text-ledger-muted`}>{brl(m.manual_guardada_cents)}</td>
                <td className={`${td} tabular-nums`} style={{ color: m.manual_no_dre_cents && m.automatica_cents ? COR.desce : undefined }}>{brl(m.manual_no_dre_cents)}
                  {m.manual_no_dre_cents > 0 && m.automatica_cents > 0 ? <span className="block text-[11px]">confira: pode estar em dobro</span> : null}</td>
                <td className={`${td} tabular-nums text-ledger-muted`}>{brl(m.smalldata_cents)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {d.pendentes.length > 0 && (
        <div className="mt-3 rounded-[10px] bg-amber-500/10 px-3 py-2 text-sm text-amber-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{d.pendentes.length} acerto(s) com a comissão para conferir</span>
            {d.pode_reprocessar && <button type="button" className="rounded-full border border-amber-700/40 px-3 py-1 text-xs font-semibold" disabled={rep.isPending} onClick={() => rep.mutate(null)}>Reprocessar todos</button>}
          </div>
          <ul className="mt-1 space-y-1 text-xs">{d.pendentes.slice(0, 8).map((p) => (
            <li key={p.chave}>{p.situacao === "divergente" ? "Divergência" : "Erro"}{p.competencia ? ` · ${dataBR(p.competencia)}` : ""}: {p.erro}</li>))}</ul>
        </div>
      )}
    </Cartao>
  );
}

// ───────────────────────────── ACERTOS ─────────────────────────────
const FORMAS: { chave: string; rot: string; cor: string }[] = [
  { chave: "dinheiro_cents", rot: "Dinheiro", cor: COR.s3 }, { chave: "cheque_compensado_cents", rot: "Cheque compensado", cor: COR.s5 },
  { chave: "pix_cents", rot: "Pix", cor: COR.s1 }, { chave: "cartao_cents", rot: "Cartão", cor: COR.s2 }, { chave: "boleto_cents", rot: "Boleto", cor: COR.s4 },
  { chave: "outro_cents", rot: "Outros (conciliação)", cor: COR.mudo },
];

export function AbaAcertos({ f, abrirVenda }: { f: FiltroCentral; abrirVenda: (preBaixa: string) => void }) {
  const q = useQuery({ queryKey: ["com", "acertos", f], queryFn: () => acertosResultado(f), placeholderData: keepPreviousData });
  const sd = useQuery({ queryKey: ["com", "smalldata", f], queryFn: () => smalldataAcertos(f), placeholderData: keepPreviousData });
  if (q.error) return <ErrorState message={(q.error as Error).message} />;
  const a = q.data;
  if (!a) return carregando;
  const t = a.totais;
  const pago = FORMAS.reduce((s, x) => s + Number(t[x.chave] ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-5">
        <Kpi destaque rotulo="Acertos fechados" valor={String(t["acertos"] ?? 0)}
          detalhe={`${t["feitos_em_campo"] ?? 0} pelo representante · ${t["feitos_na_lardan"] ?? 0} na Lardan · ${t["feitos_pela_consultora"] ?? 0} pela consultora`} />
        <Kpi rotulo="Vendido" valor={compacto(t["vendido_cents"])} detalhe={`comissão ${compacto(t["comissao_cents"])}`} />
        <Kpi rotulo="A receber dos acertos" valor={compacto(t["a_pagar_cents"])} detalhe={`clientes pagaram no app ${compacto(t["app_asaas_cents"])} · Pix adiantado ${compacto(t["adiantado_cents"])}`} />
        <Kpi rotulo="Recebido" valor={compacto(pago)} detalhe={`cheques em custódia ${compacto(t["cheque_custodia_cents"])}`} />
        <Kpi rotulo="Saldo em aberto" valor={compacto(t["saldo_cents"])} tom={Number(t["saldo_cents"]) > 0 ? "alerta" : undefined}
          detalhe={Number(t["cheque_devolvido_cents"]) ? `cheques devolvidos ${compacto(t["cheque_devolvido_cents"])}` : undefined} />
      </div>
      <Cartao titulo="Como as consultoras pagaram" sub="Recebimentos dos acertos do período, por forma">
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-surface-muted" role="img" aria-label="Distribuição por forma de pagamento">
          {FORMAS.map((x) => {
            const v = Number(t[x.chave] ?? 0);
            return v > 0 ? <div key={x.chave} style={{ width: `${(100 * v) / Math.max(1, pago)}%`, background: x.cor }} title={`${x.rot}: ${brl(v)}`} className="border-r-2 border-surface last:border-r-0" /> : null;
          })}
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 xl:grid-cols-6">
          {FORMAS.map((x) => (
            <li key={x.chave} className="rounded-[10px] bg-cream-2 px-3 py-2">
              <span className="flex items-center gap-1.5 text-xs text-ledger-muted"><span className="inline-block size-2.5 rounded-sm" style={{ background: x.cor }} />{x.rot}</span>
              <span className="font-semibold tabular-nums">{brl(t[x.chave])}</span>
            </li>
          ))}
        </ul>
      </Cartao>
      <Cartao titulo="Acertos" sub="Um item por acerto (maletas que fecham juntas aparecem juntas)"
        acao={<Exportar nome="acertos" linhas={a.linhas as unknown as Record<string, unknown>[]} colunas={[
          { chave: "data", titulo: "Data", tipo: "data" }, { chave: "consultora", titulo: "Consultora" }, { chave: "codigo", titulo: "Código" },
          { chave: "remessa", titulo: "Remessa" }, { chave: "vendas", titulo: "Vendas" }, { chave: "vendido_cents", titulo: "Vendido", tipo: "brl" },
          { chave: "comissao_cents", titulo: "Comissão", tipo: "brl" }, { chave: "app_asaas_cents", titulo: "Pago pelas clientes no app", tipo: "brl" },
          { chave: "adiantado_cents", titulo: "Pix adiantado", tipo: "brl" }, { chave: "a_pagar_cents", titulo: "A pagar no acerto", tipo: "brl" },
          { chave: "dinheiro_cents", titulo: "Dinheiro", tipo: "brl" }, { chave: "cheque_compensado_cents", titulo: "Cheque compensado", tipo: "brl" },
          { chave: "cheque_custodia_cents", titulo: "Cheque em custódia", tipo: "brl" }, { chave: "pix_cents", titulo: "Pix", tipo: "brl" },
          { chave: "cartao_cents", titulo: "Cartão", tipo: "brl" }, { chave: "boleto_cents", titulo: "Boleto", tipo: "brl" }, { chave: "outro_cents", titulo: "Outros", tipo: "brl" },
          { chave: "saldo_cents", titulo: "Saldo", tipo: "brl" }, { chave: "situacao", titulo: "Situação" }, { chave: "bipado_por", titulo: "Bipado por" },
          { chave: "fechado_por", titulo: "Fechado por" }, { chave: "recebido_por", titulo: "Recebido por" }, { chave: "representante", titulo: "Representante" }]} />}>
        {!a.linhas.length ? <EmptyState title="Nenhum acerto no período" description="Mude o período, a remessa ou a busca." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>{["Data", "Consultora", "Vendas", "Vendido", "Comissão", "A pagar", "Dinheiro", "Cheque", "Pix / cartão", "Saldo", "Quem fez"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>{a.linhas.map((l, i) => (
                <tr key={i} className="border-t border-line-soft align-top">
                  <td className={`${td} tabular-nums`}>{dataBR(l.data)}<span className="block text-[11px] text-ledger-muted">rem. {l.remessa ?? "—"}</span></td>
                  <td className={td}><span className="font-medium">{l.consultora}</span>{l.codigo ? <span className="ml-1 text-xs text-ledger-muted">{l.codigo}</span> : null}
                    <span className={`mt-0.5 block w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${l.situacao === "quitado" || l.situacao === "nada_a_pagar" ? "bg-emerald-500/10 text-emerald-700" : l.situacao === "cheque_a_compensar" ? "bg-violet-500/10 text-violet-700" : "bg-amber-500/15 text-amber-800"}`}>{SITUACAO_ACERTO[l.situacao]}</span></td>
                  <td className={td}>{l.itens.map((x) => (
                    <button key={x.pre_baixa_id} type="button" onClick={() => abrirVenda(x.pre_baixa_id)} className="mr-1 mb-1 rounded-full border border-line px-2 py-0.5 text-xs font-semibold text-ledger-text hover:border-champagne">{x.venda}</button>))}</td>
                  <td className={`${td} tabular-nums`}>{brl(l.vendido_cents)}</td>
                  <td className={`${td} tabular-nums`}>{brl(l.comissao_cents)}</td>
                  <td className={`${td} tabular-nums`}>{brl(l.a_pagar_cents)}{l.app_asaas_cents ? <span className="block text-[11px] text-ledger-muted">app {compacto(l.app_asaas_cents)}</span> : null}</td>
                  <td className={`${td} tabular-nums`}>{l.dinheiro_cents ? brl(l.dinheiro_cents) : "—"}</td>
                  <td className={`${td} tabular-nums`}>{l.cheque_compensado_cents ? brl(l.cheque_compensado_cents) : "—"}
                    {l.cheque_custodia_cents ? <span className="block text-[11px] text-violet-700">custódia {compacto(l.cheque_custodia_cents)}</span> : null}</td>
                  <td className={`${td} tabular-nums`}>{l.pix_cents + l.cartao_cents + l.boleto_cents ? brl(l.pix_cents + l.cartao_cents + l.boleto_cents) : "—"}</td>
                  <td className={`${td} tabular-nums font-semibold`} style={{ color: l.saldo_cents > 0 ? COR.desce : undefined }}>{brl(l.saldo_cents)}</td>
                  <td className={`${td} text-[11px] text-ledger-muted`}>
                    {l.origem ? <span className="block text-ledger-text">{l.origem.split(",").map((o) => ORIGEM[o] ?? o).join(" / ")}</span> : <span className="block text-ledger-text">Consultora (app)</span>}
                    {l.bipado_por ? <span className="block">bipou: {l.bipado_por}</span> : null}
                    {l.fechado_por ? <span className="block">fechou: {l.fechado_por}</span> : null}
                    {l.recebido_por ? <span className="block">recebeu: {l.recebido_por}</span> : null}
                  </td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </Cartao>
      <AcertosSmallData d={sd.data} />
    </div>
  );
}

/** Acertos do SmallData, cada um na sua data, com o que a consultora pagou em cada forma. */
function AcertosSmallData({ d }: { d: import("@/lib/comissoes").SmallDataAcertos | undefined }) {
  if (!d || !d.linhas.length) return null;
  const t = d.totais;
  const formas: [string, string][] = [["dinheiro_cents", "Dinheiro"], ["cheque_cents", "Cheque"], ["prazo_cents", "A prazo (fiado)"], ["boleto_cents", "Boleto"], ["cartao_cents", "Cartão"]];
  return (
    <Cartao titulo="Acertos do SmallData" sub={`${t["acertos"] ?? 0} acerto(s) · vendido ${compacto(t["vendido_cents"])} · comissão ${compacto(t["comissao_cents"])}${t["sem_registro"] ? ` · ${t["sem_registro"]} sem pagamento registrado` : ""}`}
      acao={<Exportar nome="acertos-smalldata" linhas={d.linhas as unknown as Record<string, unknown>[]} colunas={[
        { chave: "data", titulo: "Data", tipo: "data" }, { chave: "remessa", titulo: "Remessa" }, { chave: "consultora", titulo: "Consultora" }, { chave: "codigo", titulo: "Código" },
        { chave: "vendas", titulo: "Vendas" }, { chave: "vendido_cents", titulo: "Vendido", tipo: "brl" }, { chave: "comissao_cents", titulo: "Comissão", tipo: "brl" },
        { chave: "dinheiro_cents", titulo: "Dinheiro", tipo: "brl" }, { chave: "cheque_cents", titulo: "Cheque", tipo: "brl" }, { chave: "prazo_cents", titulo: "A prazo", tipo: "brl" },
        { chave: "boleto_cents", titulo: "Boleto", tipo: "brl" }, { chave: "cartao_cents", titulo: "Cartão", tipo: "brl" }, { chave: "representante", titulo: "Representante" }]} />}>
      <ul className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
        {formas.map(([k, r]) => <li key={k} className="rounded-[10px] bg-cream-2 px-3 py-2"><span className="block text-xs text-ledger-muted">{r}</span><span className="font-semibold tabular-nums">{brl(t[k])}</span></li>)}
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr>{["Data", "Consultora", "Vendas", "Vendido", "Comissão", "Dinheiro", "Cheque", "A prazo", "Boleto / cartão"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>{d.linhas.slice(0, 500).map((l) => (
            <tr key={`${l.remessa}-${l.codcli}`} className="border-t border-line-soft">
              <td className={`${td} tabular-nums`}>{dataBR(l.data)}<span className="block text-[11px] text-ledger-muted">rem. {l.remessa}</span></td>
              <td className={td}><span className="font-medium">{l.consultora}</span>{l.codigo ? <span className="ml-1 text-xs text-ledger-muted">{l.codigo}</span> : null}
                <span className="block text-[11px] text-ledger-muted">{l.representante ?? ""}</span></td>
              <td className={`${td} text-xs text-ledger-muted`}>{l.vendas ?? "—"}</td>
              <td className={`${td} tabular-nums`}>{brl(l.vendido_cents)}</td>
              <td className={`${td} tabular-nums`}>{l.comissao_cents == null ? <span className="text-xs text-ledger-muted">sem registro</span> : brl(l.comissao_cents)}</td>
              <td className={`${td} tabular-nums`}>{l.dinheiro_cents ? brl(l.dinheiro_cents) : "—"}</td>
              <td className={`${td} tabular-nums`}>{l.cheque_cents ? brl(l.cheque_cents) : "—"}</td>
              <td className={`${td} tabular-nums`}>{l.prazo_cents ? brl(l.prazo_cents) : "—"}</td>
              <td className={`${td} tabular-nums`}>{l.boleto_cents + l.cartao_cents ? brl(l.boleto_cents + l.cartao_cents) : "—"}</td>
            </tr>))}</tbody>
        </table>
        {d.linhas.length > 500 && <p className="mt-2 text-xs text-ledger-muted">Mostrando 500 de {d.linhas.length}. O Excel traz todos.</p>}
      </div>
    </Cartao>
  );
}

// ───────────────────────────── VENDAS ─────────────────────────────
export function AbaVendas({ f, abrirVenda }: { f: FiltroCentral; abrirVenda: (preBaixa: string) => void }) {
  const [fonte, setFonte] = React.useState<"todas" | "cloud" | "smalldata">("todas");
  const [situacao, setSituacao] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ["com", "vendas", f, fonte, situacao], queryFn: () => vendasLista(f, fonte, situacao), placeholderData: keepPreviousData });
  const v = q.data;
  return (
    <div className="space-y-4">
      <div className="rel-sem-impressao flex flex-wrap gap-2">
        {([["todas", "Cloud + SmallData"], ["cloud", "Só Cloud (VEN)"], ["smalldata", "Só SmallData"]] as const).map(([k, r]) =>
          <button key={k} type="button" className={botaoChip(fonte === k)} onClick={() => setFonte(k)}>{r}</button>)}
        <span className="mx-1 self-center text-xs text-ledger-muted">·</span>
        {([[null, "Todas"], ["a_receber", "A receber"], ["quitada", "Quitadas"], ["pendencia", "Pendência"]] as const).map(([k, r]) =>
          <button key={r} type="button" className={botaoChip(situacao === k)} onClick={() => setSituacao(k)}>{r}</button>)}
      </div>
      {q.error && <ErrorState message={(q.error as Error).message} />}
      {!v ? carregando : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-5">
            <Kpi destaque rotulo="Vendas" valor={String(v.totais["vendas"] ?? 0)} detalhe={`${v.totais["cloud"] ?? 0} no Cloud · ${v.totais["smalldata"] ?? 0} do SmallData · ${v.totais["pecas"] ?? 0} peças`} />
            <Kpi rotulo="Vendido (varejo)" valor={compacto(v.totais["vendido_cents"])} />
            <Kpi rotulo="Comissão" valor={compacto(v.totais["comissao_cents"])} detalhe={`líquido Lardan ${compacto(v.totais["liquido_cents"])}`} />
            <Kpi rotulo="Valor fiscal (1/3)" valor={compacto(v.totais["valor_fiscal_cents"])} detalhe="soma das notas de venda" />
            <Kpi rotulo="Sem NF de venda autorizada" valor={String(v.totais["sem_nf"] ?? 0)} tom={Number(v.totais["sem_nf"]) > 0 ? "alerta" : undefined} detalhe="vendas do Cloud" />
          </div>
          <Cartao titulo="Vendas" sub="Cada maleta acertada é uma venda da Lardan · clique para ver itens, pagamentos e notas"
            acao={<Exportar nome="vendas" linhas={v.linhas.map((l) => ({ ...l, nf_numero: l.nf?.numero ?? null, nf_status: l.nf?.status ?? null })) as unknown as Record<string, unknown>[]} colunas={[
              { chave: "venda", titulo: "Venda" }, { chave: "maleta", titulo: "Maleta" }, { chave: "fonte", titulo: "Fonte" }, { chave: "data", titulo: "Data", tipo: "data" },
              { chave: "consultora", titulo: "Consultora" }, { chave: "codigo", titulo: "Código" }, { chave: "praca", titulo: "Praça" }, { chave: "representante", titulo: "Representante" },
              { chave: "remessa", titulo: "Remessa" }, { chave: "pecas_vendidas", titulo: "Peças" }, { chave: "vendido_cents", titulo: "Vendido", tipo: "brl" },
              { chave: "comissao_cents", titulo: "Comissão", tipo: "brl" }, { chave: "liquido_cents", titulo: "Líquido Lardan", tipo: "brl" },
              { chave: "app_asaas_cents", titulo: "Pago no app", tipo: "brl" }, { chave: "a_pagar_cents", titulo: "A pagar no acerto", tipo: "brl" },
              { chave: "saldo_cents", titulo: "Saldo", tipo: "brl" }, { chave: "valor_fiscal_cents", titulo: "Valor fiscal (1/3)", tipo: "brl" },
              { chave: "nf_numero", titulo: "NF de venda" }, { chave: "nf_status", titulo: "Situação da NF" }]} />}>
            {!v.linhas.length ? <EmptyState title="Nenhuma venda no período" description="A venda nasce quando o acerto da maleta é fechado." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr>{["Venda", "Data", "Consultora", "Peças", "Vendido", "Comissão", "Líquido", "Saldo", "Fiscal (1/3)", "NF"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>{v.linhas.map((l) => (
                    <tr key={`${l.fonte}${l.venda}`} className="border-t border-line-soft">
                      <td className={td}>
                        {l.pre_baixa_id ? <button type="button" onClick={() => abrirVenda(l.pre_baixa_id!)} className="font-bold text-ledger-text underline-offset-2 hover:underline">{l.venda}</button>
                          : <span className="font-semibold text-ledger-muted">{l.venda}</span>}
                        <span className="block text-[11px] text-ledger-muted">{l.fonte === "cloud" ? `${l.maleta} · ${SITUACAO_VENDA[l.situacao] ?? l.situacao}` : "SmallData"}{l.remessa ? ` · rem. ${l.remessa}` : ""}</span>
                      </td>
                      <td className={`${td} tabular-nums`}>{dataBR(l.data)}</td>
                      <td className={td}>{l.consultora}{l.codigo ? <span className="ml-1 text-xs text-ledger-muted">{l.codigo}</span> : null}</td>
                      <td className={`${td} tabular-nums`}>{l.pecas_vendidas}</td>
                      <td className={`${td} tabular-nums font-semibold`}>{brl(l.vendido_cents)}</td>
                      <td className={`${td} tabular-nums`}>{l.comissao_cents == null ? "—" : brl(l.comissao_cents)}{l.comissao_pct ? <span className="block text-[11px] text-ledger-muted">{pct(l.comissao_pct, 0)}</span> : null}</td>
                      <td className={`${td} tabular-nums`}>{l.liquido_cents == null ? "—" : brl(l.liquido_cents)}</td>
                      <td className={`${td} tabular-nums`} style={{ color: (l.saldo_cents ?? 0) > 0 ? COR.desce : undefined }}>{l.saldo_cents == null ? "—" : brl(l.saldo_cents)}</td>
                      <td className={`${td} tabular-nums`}>{brl(l.valor_fiscal_cents)}</td>
                      <td className={`${td} text-xs`}>{l.nf ? <span className={l.nf.status === "autorizado" ? "text-emerald-700" : "text-amber-700"}>nº {l.nf.numero ?? "—"} · {l.nf.status}</span>
                        : <span className="text-ledger-muted">sem nota</span>}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            )}
          </Cartao>
          <p className="text-xs text-ledger-muted">
            Valor fiscal: a nota de venda (CFOP 5114/6114) sai a 1/3 do preço de varejo de cada peça vendida, arredondado por peça — a mesma regra das notas de remessa.
            O SmallData não guardava comissão por acerto; o valor mostrado dele é o do acerto.
          </p>
        </>
      )}
    </div>
  );
}

// ───────────────────────────── DETALHE DA VENDA ─────────────────────────────
const FORMA_ROT: Record<string, string> = { dinheiro: "Dinheiro", cheque: "Cheque", pix: "Pix", cartao: "Cartão", boleto: "Boleto", asaas: "Asaas", outro: "Conciliação / outro" };
export function DetalheVendaDialog({ preBaixa, onClose }: { preBaixa: string | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ["com", "venda", preBaixa], queryFn: () => vendaDetalhe(preBaixa!), enabled: !!preBaixa });
  const d = q.data;
  const v = d?.venda as Record<string, number | string | null> | undefined;
  return (
    <Dialog open={!!preBaixa} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[94vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Receipt aria-hidden className="size-5" /> Venda {d?.venda.venda ?? "…"}</DialogTitle>
          <DialogDescription>{d ? `${d.venda.consultora} · maleta ${d.venda.maleta} · ${dataBR(String(v?.["data"] ?? ""))}` : "Carregando…"}</DialogDescription>
        </DialogHeader>
        {q.error && <ErrorState message={(q.error as Error).message} />}
        {d && v && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Kpi rotulo="Vendido" valor={brl(Number(v["vendido_cents"]))} />
              <Kpi rotulo={`Comissão ${pct(Number(v["comissao_pct"]), 0)}`} valor={brl(Number(v["comissao_cents"]))} />
              <Kpi rotulo="Líquido Lardan" valor={brl(Number(v["liquido_cents"]))} detalhe={Number(v["app_asaas_cents"]) ? `${brl(Number(v["app_asaas_cents"]))} pagos no app` : undefined} />
              <Kpi rotulo="Saldo" valor={brl(d.saldo_cents)} tom={d.saldo_cents > 0 ? "alerta" : undefined} />
            </div>
            <div>
              <h4 className="mb-1 font-semibold">Peças vendidas</h4>
              <table className="w-full text-sm">
                <thead><tr>{["Peça", "Qtd", "Preço", "Total", "Fiscal (1/3)"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody>{d.itens.map((i, n) => (
                  <tr key={n} className="border-t border-line-soft">
                    <td className={td}>{i.produto}{i.variante ? ` · ${i.variante}` : ""}{i.referencia ? <span className="ml-1 text-xs text-ledger-muted">{i.referencia}</span> : null}{i.app ? <span className="ml-1 text-[11px] text-sky-700">{i.app} no app</span> : null}</td>
                    <td className={`${td} tabular-nums`}>{i.qtd}</td><td className={`${td} tabular-nums`}>{brl(i.preco_cents)}</td>
                    <td className={`${td} tabular-nums font-semibold`}>{brl(i.total_cents)}</td><td className={`${td} tabular-nums text-ledger-muted`}>{brl(i.fiscal_total_cents)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-1 font-semibold">Recebimentos</h4>
                {!d.recebimentos.length && !d.cheques.length ? <p className="text-ledger-muted">Nada recebido ainda.</p> : (
                  <ul className="space-y-1">
                    {d.recebimentos.map((r, n) => <li key={n} className="flex justify-between gap-2"><span>{dataBR(r.data)} · {FORMA_ROT[r.forma] ?? r.forma}{r.por ? <span className="text-xs text-ledger-muted"> · {r.por}</span> : null}</span><span className="tabular-nums">{brl(r.valor_cents)}</span></li>)}
                    {d.cheques.map((c, n) => <li key={`c${n}`} className="flex justify-between gap-2 text-ledger-muted"><span>Cheque nº {c.numero} · {c.situacao} · bom para {dataBR(c.bom_para)}</span><span className="tabular-nums">{brl(c.valor_cents)}</span></li>)}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="mb-1 font-semibold">Notas fiscais da maleta</h4>
                {!d.notas.length ? <p className="text-ledger-muted">Nenhuma nota emitida.</p> : (
                  <ul className="space-y-1">{d.notas.map((n) => (
                    <li key={n.ref} className="flex justify-between gap-2"><span><FileText aria-hidden className="mr-1 inline size-3.5" />{n.operacao} nº {n.numero ?? "—"} · {n.status}{n.ambiente === "homologacao" ? " (teste)" : ""}</span><span className="tabular-nums">{brl(n.valor_cents)}</span></li>))}</ul>
                )}
              </div>
            </div>
            <Link to="/admin/maletas/$id" params={{ id: d.venda.cycle_id }} className="inline-block text-sm font-semibold text-champagne underline-offset-2 hover:underline">Abrir a maleta {d.venda.maleta}</Link>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
