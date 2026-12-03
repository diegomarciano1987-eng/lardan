import { SmartSelect } from "@/components/premium/SmartSelect";
import { Button } from "@/components/ui/button";
/** 0450 — Relatórios detalhados da Central (cada um com tabela, gráfico e exportação). */
import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from "recharts";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { EmptyState, ErrorState, Skeleton } from "@/components/admin/ui";
import {
  brl, compacto, dataBR, pct, relCobranca, relContas, relDreMensal, relProdutos, relRanking, rotuloMes,
  type Criterio, type Filtros,
} from "@/lib/relatorios";
import { COMISSAO_MINIMA_PCT, comissaoAbaixoDoMinimo, comissaoPctDaReceita } from "@/lib/relatorios-alertas";
import { BarraFina, botaoChip, Cartao, COR, Dica, EIXO, eixoValor, Exportar, Kpi, Legenda } from "./comum";

const th = "py-2 pr-3 text-left text-[11px] font-semibold tracking-[0.06em] text-ledger-muted uppercase whitespace-nowrap";
const td = "py-1.5 pr-3 align-middle";
const inputCls = "h-9 rounded-[10px] border border-line bg-surface px-3 text-sm text-ledger-text outline-none focus:border-champagne";
const carregando = <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-64" /></div>;

// ───────────────────────────── Ranking de vendedoras ─────────────────────────────
const CRITERIOS: [Criterio, string][] = [["vendido", "Vendido"], ["sell_through", "Sell-through"], ["maletas", "Nº de maletas"],
  ["ticket", "Ticket por maleta"], ["pecas", "Peças"], ["crescimento", "Crescimento"]];

export function RankingVendedoras({ f }: { f: Filtros }) {
  const [criterio, setCriterio] = React.useState<Criterio>("vendido");
  const [limite, setLimite] = React.useState(50);
  const [minimo, setMinimo] = React.useState(1);
  const q = useQuery({ queryKey: ["rel", "ranking", f, criterio, limite, minimo], queryFn: () => relRanking(f, criterio, limite, minimo), placeholderData: keepPreviousData });
  const linhas = q.data?.linhas ?? [];
  const max = Math.max(1, ...linhas.map((l) => l.vendido_cents));
  const top20 = linhas.slice(0, 20).map((l) => ({ ...l, rot: `${l.posicao}. ${l.nome.split(" ").slice(0, 2).join(" ")}` }));
  const conc = linhas.find((l) => l.posicao === Math.min(10, linhas.length))?.acumulado_pct;
  return (
    <div className="space-y-4">
      <div className="rel-sem-impressao flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ledger-muted">Mostrar</span>
        {[10, 50, 100, 2000].map((n) => <Button variant="outline" key={n} type="button" className={botaoChip(limite === n)} onClick={() => setLimite(n)}>{n === 2000 ? "Todas" : `Top ${n}`}</Button>)}
        <span className="ml-3 text-xs font-semibold text-ledger-muted">Ordenar por</span>
        <div className="w-48"><SmartSelect value={criterio} onChange={(v) => setCriterio(v as Criterio)} options={CRITERIOS.map(([value, label]) => ({value, label}))} /></div>
        <label className="ml-3 flex items-center gap-2 text-xs font-semibold text-ledger-muted">Mínimo de maletas
          <div className="w-24"><SmartSelect value={String(minimo)} onChange={(v) => setMinimo(Number(v))} options={[1, 2, 3, 5].map((n) => ({value: String(n), label: String(n)}))} /></div>
        </label>
        <div className="ml-auto"><Exportar nome="ranking-vendedoras" linhas={linhas as unknown as Record<string, unknown>[]} colunas={[
          { chave: "posicao", titulo: "Posição" }, { chave: "nome", titulo: "Vendedora" }, { chave: "codigo", titulo: "Código" },
          { chave: "praca", titulo: "Praça" }, { chave: "representante", titulo: "Representante" }, { chave: "maletas", titulo: "Maletas" },
          { chave: "enviado_cents", titulo: "Enviado", tipo: "brl" }, { chave: "vendido_cents", titulo: "Vendido", tipo: "brl" },
          { chave: "sell_through", titulo: "Sell-through", tipo: "pct" }, { chave: "ticket_cents", titulo: "Ticket por maleta", tipo: "brl" },
          { chave: "pecas", titulo: "Peças" }, { chave: "vendido_cmp_cents", titulo: "Vendido na comparação", tipo: "brl" },
          { chave: "crescimento_pct", titulo: "Crescimento", tipo: "pct" }, { chave: "posicao_cmp", titulo: "Posição anterior" },
          { chave: "participacao_pct", titulo: "Participação", tipo: "pct" }, { chave: "acumulado_pct", titulo: "Acumulado", tipo: "pct" },
          { chave: "ultimo_acerto", titulo: "Último acerto", tipo: "data" }]} /></div>
      </div>
      {q.error && <ErrorState message={(q.error as Error).message} />}
      {!q.data ? carregando : !linhas.length ? <EmptyState title="Sem acertos" description="Nenhuma maleta acertada no período e filtros." /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi rotulo="Vendedoras com acerto" valor={String(q.data.total.vendedoras)} />
            <Kpi rotulo="Vendido no período" valor={compacto(q.data.total.vendido_cents)} />
            <Kpi rotulo={`Concentração no Top ${Math.min(10, linhas.length)}`} valor={pct(conc)} detalhe="da venda total da rede está nessas vendedoras" />
          </div>
          <Cartao titulo={`Top ${Math.min(20, linhas.length)} no gráfico`} sub="Vendido no período">
            <div style={{ height: Math.max(200, top20.length * 26) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={top20} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} width={170} />
                  <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
                  <Bar name="Vendido" dataKey="vendido_cents" fill={COR.s1} radius={[0, 4, 4, 0]} maxBarSize={16}>
                    <LabelList dataKey="vendido_cents" position="right" formatter={(x: number) => compacto(x)} style={{ fontSize: 11, fill: "var(--color-ledger-text)" }} width={90} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Cartao>
          <div className="overflow-x-auto rounded-[14px] border border-line-soft bg-surface px-3">
            <table className="w-full text-sm">
              <thead><tr>{["#", "Vendedora", "Praça", "Maletas", "Vendido", "", "Sell-through", "Ticket", "vs comparação", "Acum."].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {linhas.map((l) => {
                  const subiu = l.posicao_cmp != null && l.posicao_cmp > l.posicao;
                  const caiu = l.posicao_cmp != null && l.posicao_cmp < l.posicao;
                  return (
                    <tr key={`${l.posicao}${l.nome}`} className="border-t border-line-soft">
                      <td className={`${td} font-bold text-ledger-muted tabular-nums`}>{l.posicao}
                        {subiu && <ArrowUp aria-label={`subiu da ${l.posicao_cmp}ª`} className="ml-0.5 inline size-3" style={{ color: COR.sobe }} />}
                        {caiu && <ArrowDown aria-label={`caiu da ${l.posicao_cmp}ª`} className="ml-0.5 inline size-3" style={{ color: COR.desce }} />}
                      </td>
                      <td className={td}><span className="font-medium">{l.nome}</span>{l.codigo ? <span className="ml-1 text-xs text-ledger-muted">{l.codigo}</span> : null}
                        <span className="block text-[11px] text-ledger-muted">{l.representante ?? "sem representante"} · último acerto {dataBR(l.ultimo_acerto)}</span></td>
                      <td className={`${td} text-ledger-muted`}>{l.praca ?? "—"}</td>
                      <td className={`${td} tabular-nums`}>{l.maletas}</td>
                      <td className={`${td} tabular-nums font-semibold`}>{brl(l.vendido_cents)}</td>
                      <td className={`${td} w-28`}><BarraFina valor={l.vendido_cents} max={max} /></td>
                      <td className={`${td} tabular-nums`}>{pct(l.sell_through)}</td>
                      <td className={`${td} tabular-nums`}>{l.ticket_cents ? compacto(l.ticket_cents) : "—"}</td>
                      <td className={`${td} tabular-nums`} style={{ color: (l.crescimento_pct ?? 0) >= 0 ? COR.sobe : COR.desce }}>
                        {l.crescimento_pct == null ? <span className="text-ledger-muted">nova</span> : `${l.crescimento_pct > 0 ? "+" : ""}${pct(l.crescimento_pct)}`}</td>
                      <td className={`${td} tabular-nums text-ledger-muted`}>{pct(l.acumulado_pct)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ───────────────────────────── Produtos por categoria ─────────────────────────────
export function ProdutosVendidos({ f, categorias }: { f: Filtros; categorias: string[] }) {
  const [cat, setCat] = React.useState<string | null>(null);
  const [ordem, setOrdem] = React.useState<"qtd" | "valor">("qtd");
  const [limite, setLimite] = React.useState(50);
  const q = useQuery({ queryKey: ["rel", "produtos", f, cat, ordem, limite], queryFn: () => relProdutos(f, cat, ordem, limite), placeholderData: keepPreviousData });
  const linhas = q.data?.linhas ?? [];
  const cats = q.data?.categorias ?? [];
  const max = Math.max(1, ...linhas.map((l) => (ordem === "qtd" ? l.qtd : l.valor_cents)));
  return (
    <div className="space-y-4">
      <div className="rel-sem-impressao flex flex-wrap items-center gap-2">
        <div className="w-56"><SmartSelect value={cat ?? ""} onChange={(v) => setCat(v || null)} options={[{value: "", label: "Todas as categorias"}, ...[...new Set([...cats.map((c) => c.categoria), ...categorias])].sort().map((c) => ({value: c, label: c}))]} /></div>
        <Button variant="outline" type="button" className={botaoChip(ordem === "qtd")} onClick={() => setOrdem("qtd")}>Mais peças</Button>
        <Button variant="outline" type="button" className={botaoChip(ordem === "valor")} onClick={() => setOrdem("valor")}>Mais faturamento</Button>
        {[20, 50, 200].map((n) => <Button variant="outline" key={n} type="button" className={botaoChip(limite === n)} onClick={() => setLimite(n)}>Top {n}</Button>)}
        <div className="ml-auto"><Exportar nome="produtos-mais-vendidos" linhas={linhas as unknown as Record<string, unknown>[]} colunas={[
          { chave: "posicao", titulo: "Posição" }, { chave: "nome", titulo: "Produto" }, { chave: "referencia", titulo: "Referência" },
          { chave: "categoria", titulo: "Categoria" }, { chave: "qtd", titulo: "Peças" }, { chave: "valor_cents", titulo: "Valor", tipo: "brl" },
          { chave: "preco_medio_cents", titulo: "Preço médio", tipo: "brl" }, { chave: "vendedoras", titulo: "Vendedoras" },
          { chave: "participacao_pct", titulo: "Participação", tipo: "pct" }]} /></div>
      </div>
      {q.error && <ErrorState message={(q.error as Error).message} />}
      {!q.data ? carregando : (
        <>
          <Cartao titulo="Categorias no período" sub="Clique numa barra para ver só a categoria">
            <div style={{ height: Math.max(180, cats.length * 28) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cats} layout="vertical" margin={{ top: 0, right: 110, bottom: 0, left: 0 }}
                  onClick={(e) => { const c = (e?.activePayload?.[0]?.payload as { categoria?: string } | undefined)?.categoria; if (c) setCat(c === cat ? null : c); }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="categoria" tick={EIXO} tickLine={false} axisLine={false} width={110} />
                  <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x, k) => (k === "qtd" ? `${x} peças` : brl(x))} />} />
                  <Bar name="Valor" dataKey="valor_cents" fill={COR.s1} radius={[0, 4, 4, 0]} maxBarSize={16} className="cursor-pointer">
                    <LabelList dataKey="qtd" position="right" formatter={(x: number) => `${x} peças`} style={{ fontSize: 11, fill: "var(--color-ledger-text)" }} width={100} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Cartao>
          {!linhas.length ? <EmptyState title="Sem vendas" description="Nenhuma peça vendida no período e filtros." /> : (
            <div className="overflow-x-auto rounded-[14px] border border-line-soft bg-surface px-3">
              <table className="w-full text-sm">
                <thead><tr>{["#", "Produto", "Categoria", "Peças", "Valor", "", "Preço médio", "Vendedoras", "Part."].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
                <tbody>{linhas.map((l) => (
                  <tr key={`${l.posicao}${l.nome}`} className="border-t border-line-soft">
                    <td className={`${td} font-bold text-ledger-muted`}>{l.posicao}</td>
                    <td className={td}>{l.nome}{l.referencia ? <span className="ml-1 text-xs text-ledger-muted">{l.referencia}</span> : null}</td>
                    <td className={`${td} text-ledger-muted`}>{l.categoria}</td>
                    <td className={`${td} tabular-nums font-semibold`}>{l.qtd}</td>
                    <td className={`${td} tabular-nums`}>{brl(l.valor_cents)}</td>
                    <td className={`${td} w-28`}><BarraFina valor={ordem === "qtd" ? l.qtd : l.valor_cents} max={max} cor={COR.s5} /></td>
                    <td className={`${td} tabular-nums`}>{l.preco_medio_cents ? brl(l.preco_medio_cents) : "—"}</td>
                    <td className={`${td} tabular-nums`}>{l.vendedoras}</td>
                    <td className={`${td} tabular-nums text-ledger-muted`}>{pct(l.participacao_pct)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ───────────────────────────── Contas a receber / a pagar ─────────────────────────────
export function ContasRelatorio({ f, direcao }: { f: Filtros; direcao: "receivable" | "payable" }) {
  const [situacao, setSituacao] = React.useState("aberto");
  const [busca, setBusca] = React.useState("");
  const [b, setB] = React.useState("");
  React.useEffect(() => { const t = setTimeout(() => setB(busca.trim()), 350); return () => clearTimeout(t); }, [busca]);
  const q = useQuery({ queryKey: ["rel", "contas", direcao, f.de, f.ate, situacao, b], queryFn: () => relContas(direcao, f.de, f.ate, situacao, b), placeholderData: keepPreviousData });
  const t = q.data?.totais;
  const linhas = q.data?.linhas ?? [];
  const nome = direcao === "receivable" ? "contas-a-receber" : "contas-a-pagar";
  return (
    <div className="space-y-4">
      <div className="rel-sem-impressao flex flex-wrap items-center gap-2">
        {[["aberto", "Em aberto"], ["vencido", "Vencidas"], ["pago", "Pagas"], ["todos", "Todas"]].map(([k, r]) =>
          <Button variant="outline" key={k} type="button" className={botaoChip(situacao === k)} onClick={() => setSituacao(k ?? "aberto")}>{r}</Button>)}
        <label className="relative">
          <Search aria-hidden className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ledger-muted" />
          <input className={`${inputCls} w-64 pl-8`} placeholder="Pessoa, descrição ou nº do título" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <div className="ml-auto"><Exportar nome={nome} linhas={linhas as unknown as Record<string, unknown>[]} colunas={[
          { chave: "titulo", titulo: "Título" }, { chave: "parcela", titulo: "Parcela" }, { chave: "pessoa", titulo: "Pessoa" }, { chave: "descricao", titulo: "Descrição" },
          { chave: "conta", titulo: "Conta contábil" }, { chave: "conta_nome", titulo: "Nome da conta" }, { chave: "origem", titulo: "Origem" },
          { chave: "vencimento", titulo: "Vencimento", tipo: "data" }, { chave: "valor_cents", titulo: "Valor", tipo: "brl" },
          { chave: "saldo_cents", titulo: "Saldo", tipo: "brl" }, { chave: "atraso", titulo: "Dias de atraso" }, { chave: "situacao", titulo: "Situação" }]} /></div>
      </div>
      {q.error && <ErrorState message={(q.error as Error).message} />}
      {!q.data || !t ? carregando : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Kpi rotulo="Parcelas" valor={String(t.parcelas)} />
            <Kpi rotulo="Valor das parcelas" valor={compacto(t.valor_cents)} />
            <Kpi rotulo="Saldo em aberto" valor={compacto(t.saldo_cents)} destaque />
            <Kpi rotulo="Vencido" valor={compacto(t.vencido_cents)} tom={t.vencido_cents > 0 ? "alerta" : undefined} />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <Cartao titulo="Saldo por semana de vencimento" sub="Para planejar o caixa">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(t.por_semana ?? []).map((s) => ({ ...s, rot: dataBR(s.semana).slice(0, 5) }))} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                    <CartesianGrid stroke={COR.grade} vertical={false} />
                    <XAxis dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} />
                    <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={eixoValor} width={64} />
                    <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} rotulo={(l) => `Semana de ${l}`} />} />
                    <Bar name="Saldo" dataKey="saldo_cents" fill={direcao === "receivable" ? COR.s3 : COR.s2} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Cartao>
            <Cartao titulo="Por conta do plano de contas" sub="Saldo em aberto">
              <ul className="space-y-2 text-sm">
                {(t.por_conta ?? []).map((c) => (
                  <li key={c.conta}><div className="flex justify-between gap-2"><span className="truncate">{c.conta}</span><span className="tabular-nums font-semibold">{compacto(c.saldo_cents)}</span></div>
                    <BarraFina valor={c.saldo_cents} max={Math.max(1, ...(t.por_conta ?? []).map((x) => x.saldo_cents))} cor={direcao === "receivable" ? COR.s3 : COR.s2} /></li>
                ))}
              </ul>
            </Cartao>
          </div>
          <div className="overflow-x-auto rounded-[14px] border border-line-soft bg-surface px-3">
            <table className="w-full text-sm">
              <thead><tr>{["Vencimento", "Título", "Pessoa", "Descrição", "Conta", "Valor", "Saldo", "Atraso"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>{linhas.map((l, i) => (
                <tr key={i} className="border-t border-line-soft">
                  <td className={`${td} tabular-nums`}>{dataBR(l.vencimento)}</td>
                  <td className={`${td} tabular-nums text-ledger-muted`}>{l.titulo ?? "—"}{l.parcela > 1 ? ` · ${l.parcela}` : ""}</td>
                  <td className={td}>{l.pessoa ?? "—"}</td>
                  <td className={`${td} max-w-[280px] truncate text-ledger-muted`} title={l.descricao}>{l.descricao}<span className="block text-[11px]">{l.origem}</span></td>
                  <td className={`${td} text-ledger-muted`}>{l.conta ?? "—"}</td>
                  <td className={`${td} tabular-nums`}>{brl(l.valor_cents)}</td>
                  <td className={`${td} tabular-nums font-semibold`}>{brl(l.saldo_cents)}</td>
                  <td className={`${td} tabular-nums`} style={{ color: l.atraso > 30 ? COR.desce : undefined }}>{l.atraso ? `${l.atraso} d` : "—"}</td>
                </tr>))}</tbody>
            </table>
            {linhas.length >= 3000 && <p className="py-2 text-xs text-ledger-muted">Mostrando as 3.000 primeiras. Refine o período ou a busca; o Excel contém estas mesmas linhas.</p>}
          </div>
        </>
      )}
    </div>
  );
}

// ───────────────────────────── Cobrança ─────────────────────────────
export function CobrancaRelatorio({ f }: { f: Filtros }) {
  const q = useQuery({ queryKey: ["rel", "cobranca", f.de, f.ate], queryFn: () => relCobranca(f.de, f.ate), placeholderData: keepPreviousData });
  if (q.error) return <ErrorState message={(q.error as Error).message} />;
  const c = q.data;
  if (!c) return carregando;
  const rec = c.recebido_por_origem.reduce((s, x) => s + Number(x.cents), 0);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Kpi rotulo="Recebido no período" valor={compacto(rec)} destaque />
        <Kpi rotulo="Recuperado de vencidos" valor={compacto(c.recuperacao.recebido_de_vencidos_cents)}
          detalhe={`+365 dias: ${compacto(c.recuperacao.faixas["+365"])} · 91–365: ${compacto(c.recuperacao.faixas["91-365"])}`} />
        <Kpi rotulo="Promessas no período" valor={String(c.promessas.quantidade)} detalhe={`${compacto(c.promessas.prometido_cents)} prometidos · ${Object.entries(c.promessas.por_status ?? {}).map(([k, v]) => `${v} ${k}`).join(" · ") || "—"}`} />
        <Kpi rotulo="Asaas suspeito de duplicidade" valor={String(c.asaas_suspeitas.length)} tom={c.asaas_suspeitas.length ? "alerta" : undefined}
          detalhe={`${compacto(c.asaas_suspeitas.reduce((s, x) => s + Number(x.excesso_cents), 0))} acima da dívida no Cloud`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Cartao titulo="Recebido por origem" sub="Baixas do período (estornos descontados)">
          <ul className="space-y-2 text-sm">{c.recebido_por_origem.map((o) => (
            <li key={o.origem}><div className="flex justify-between gap-2"><span>{o.origem}</span><span className="tabular-nums font-semibold">{brl(o.cents)}</span></div>
              <BarraFina valor={o.cents} max={Math.max(1, ...c.recebido_por_origem.map((x) => x.cents))} cor={COR.s3} /></li>))}</ul>
        </Cartao>
        <Cartao titulo="Maiores devedoras" sub="Vencido hoje, sem maletas perdidas"
          acao={<Exportar nome="maiores-devedoras" linhas={c.maiores_devedoras as unknown as Record<string, unknown>[]} colunas={[
            { chave: "pessoa", titulo: "Pessoa" }, { chave: "vencido_cents", titulo: "Vencido", tipo: "brl" }, { chave: "maior_atraso", titulo: "Maior atraso (dias)" }, { chave: "parcelas", titulo: "Parcelas" }]} />}>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm"><tbody>{c.maiores_devedoras.map((d, i) => (
              <tr key={i} className="border-t border-line-soft"><td className={`${td} font-bold text-ledger-muted`}>{i + 1}</td><td className={td}>{d.pessoa}</td>
                <td className={`${td} tabular-nums font-semibold`}>{brl(d.vencido_cents)}</td><td className={`${td} tabular-nums text-ledger-muted`}>{d.maior_atraso} d</td></tr>))}</tbody></table>
          </div>
        </Cartao>
      </div>
      <Cartao className="border-asaas" titulo="Cobranças Asaas abertas acima da dívida no Cloud"
        sub="Relatório 13a do Daniel. Só aparece quem tem excesso. “Ainda sem título no Cloud” é fatura criada direto no Asaas que falta lançar: nesses casos vale o valor do Asaas."
        acao={<Exportar nome="asaas-duplicidade" linhas={c.asaas_suspeitas as unknown as Record<string, unknown>[]} colunas={[
          { chave: "pessoa", titulo: "Pessoa" }, { chave: "cobrancas", titulo: "Cobranças abertas" }, { chave: "asaas_cents", titulo: "Soma no Asaas", tipo: "brl" },
          { chave: "divida_cloud_cents", titulo: "Dívida no Cloud", tipo: "brl" }, { chave: "excesso_cents", titulo: "Excesso", tipo: "brl" }, { chave: "sem_titulo_cents", titulo: "Ainda sem título no Cloud", tipo: "brl" }, { chave: "vencimentos", titulo: "Vencimentos" }]} />}>
        {!c.asaas_suspeitas.length ? <p className="text-sm text-ledger-muted">Nenhuma pessoa com cobrança Asaas acima da dívida.</p> : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead><tr>{["Pessoa", "Cobranças", "Soma no Asaas", "Dívida no Cloud", "Excesso", "Ainda sem título no Cloud", "Vencimentos"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>{c.asaas_suspeitas.map((s, i) => (
                <tr key={i} className="border-t border-line-soft">
                  <td className={td}>{s.pessoa ?? "Sem cadastro (cus_)"}</td><td className={`${td} tabular-nums`}>{s.cobrancas}</td>
                  <td className={`${td} tabular-nums`}>{brl(s.asaas_cents)}</td><td className={`${td} tabular-nums`}>{brl(s.divida_cloud_cents)}</td>
                  <td className={`${td} tabular-nums font-semibold`} style={{ color: s.excesso_cents > 0 ? COR.desce : undefined }}>{brl(s.excesso_cents)}</td>
                  <td className={`${td} tabular-nums`}>{brl(s.sem_titulo_cents ?? 0)}</td>
                  <td className={`${td} text-xs text-ledger-muted`}>{s.vencimentos}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </Cartao>
    </div>
  );
}

// ───────────────────────────── DRE por mês e comissão ─────────────────────────────
export function DreMensal({ f }: { f: Filtros }) {
  // DRE mensal mostra pelo menos 12 meses terminando no fim do período
  const fim = f.ate;
  const ini = (() => { const d = new Date(`${fim}T12:00`); d.setDate(1); d.setMonth(d.getMonth() - 11); return d.toISOString().slice(0, 10); })();
  const de = f.de < ini ? f.de : ini;
  const q = useQuery({ queryKey: ["rel", "dre", de, fim], queryFn: () => relDreMensal(de, fim), placeholderData: keepPreviousData });
  if (q.error) return <ErrorState message={(q.error as Error).message} />;
  const m = (q.data ?? []).map((x) => ({ ...x, rot: rotuloMes(x.mes), lucro_cents: x.resultado_cents }));
  if (!q.data) return carregando;
  const semComissao = m.filter((x) => x.alerta_comissao || (x.receita_cents > 0 && x.comissao_consultoras_cents === 0));
  const comissaoBaixa = m.filter((x) => x.comissao_consultoras_cents > 0 && comissaoAbaixoDoMinimo(x.receita_cents, x.comissao_consultoras_cents));
  return (
    <div className="space-y-4">
      {semComissao.length > 0 && (
        <p className="rounded-[12px] border border-warning/50 bg-cream-2 px-3 py-2 text-sm">
          <strong>Comissão das consultoras faltando na DRE:</strong> {semComissao.map((x) => x.rot).join(", ")}. Há receita (ou acertos com comissão calculada) e nenhum título 4.3.2 —
          o resultado desses meses está maior do que o real.
        </p>
      )}
      {comissaoBaixa.length > 0 && (
        <p className="rounded-[12px] border border-warning/50 bg-cream-2 px-3 py-2 text-sm">
          <strong>Comissão das consultoras abaixo de {COMISSAO_MINIMA_PCT}% da receita:</strong>{" "}
          {comissaoBaixa.map((x) => `${x.rot} (${pct(comissaoPctDaReceita(x.receita_cents, x.comissao_consultoras_cents) ?? 0)})`).join(", ")}.
          Provavelmente falta lançar a comissão desses meses — o resultado está maior do que o real.
        </p>
      )}
      <Cartao titulo="Receita, gastos e resultado por mês" sub="Competência (mesmo motor da DRE)"
        acao={<div className="flex items-center gap-3"><Legenda itens={[{ cor: COR.s3, rotulo: "Receita líquida" }, { cor: COR.s2, rotulo: "Custos + despesas" }, { cor: COR.s5, rotulo: "Resultado" }]} />
          <Exportar nome="dre-mensal" linhas={m as unknown as Record<string, unknown>[]} colunas={[
            { chave: "mes", titulo: "Mês" }, { chave: "receita_cents", titulo: "Receita bruta", tipo: "brl" }, { chave: "deducoes_cents", titulo: "Deduções", tipo: "brl" },
            { chave: "custos_cents", titulo: "Custos", tipo: "brl" }, { chave: "despesas_cents", titulo: "Despesas", tipo: "brl" }, { chave: "resultado_cents", titulo: "Resultado", tipo: "brl" },
            { chave: "comissao_consultoras_cents", titulo: "Comissão consultoras (4.3.2)", tipo: "brl" }, { chave: "comissao_representantes_cents", titulo: "Comissão representantes (4.3.1)", tipo: "brl" },
            { chave: "comissao_pct_receita", titulo: "Comissão % receita", tipo: "pct" }, { chave: "comissao_calculada_acertos_cents", titulo: "Comissão calculada nos acertos do Cloud", tipo: "brl" }]} /></div>}>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={m.map((x) => ({ ...x, liquida: x.receita_cents - x.deducoes_cents, gastos: x.custos_cents + x.despesas_cents }))} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
              <CartesianGrid stroke={COR.grade} vertical={false} />
              <XAxis dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} />
              <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={eixoValor} width={64} />
              <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
              <Bar name="Receita líquida" dataKey="liquida" fill={COR.s3} radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar name="Custos + despesas" dataKey="gastos" fill={COR.s2} radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Line name="Resultado" dataKey="resultado_cents" stroke={COR.s5} strokeWidth={2} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Cartao>
      <Cartao titulo="Comissão das consultoras: lançada × calculada" sub="4.3.2 na DRE e % da receita · calculada = comissão dos acertos feitos no Cloud">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{["Mês", "Receita", "Comissão 4.3.2", "% receita", "Calculada nos acertos (Cloud)", "Comissão reps 4.3.1", "Resultado"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>{m.map((x) => (
              <tr key={x.mes} className="border-t border-line-soft">
                <td className={`${td} font-medium`}>{x.rot}</td>
                <td className={`${td} tabular-nums`}>{brl(x.receita_cents)}</td>
                <td className={`${td} tabular-nums font-semibold`} style={{ color: x.receita_cents > 0 && !x.comissao_consultoras_cents ? COR.desce : undefined }}>{brl(x.comissao_consultoras_cents)}</td>
                <td className={`${td} tabular-nums`}>{pct(x.comissao_pct_receita)}</td>
                <td className={`${td} tabular-nums text-ledger-muted`}>{brl(x.comissao_calculada_acertos_cents)}</td>
                <td className={`${td} tabular-nums text-ledger-muted`}>{brl(x.comissao_representantes_cents)}</td>
                <td className={`${td} tabular-nums`} style={{ color: x.resultado_cents < 0 ? COR.desce : COR.sobe }}>{brl(x.resultado_cents)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </Cartao>
    </div>
  );
}
