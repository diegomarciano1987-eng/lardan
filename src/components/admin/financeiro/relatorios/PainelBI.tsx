/**
 * 0450 — Tela principal da Central de Relatórios: os números que mandam no negócio, com comparação e 12 meses.
 * Fonte única: rel_painel (vendas SmallData + Cloud; dinheiro pelos motores do Financeiro).
 */
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell, LabelList } from "recharts";
import { AlertTriangle, Lightbulb } from "lucide-react";
import { ErrorState, Skeleton } from "@/components/admin/ui";
import { brl, compacto, pct, relPainel, rotuloMes, variacao, type Filtros, type Painel } from "@/lib/relatorios";
import { COMISSAO_MINIMA_PCT, comissaoAbaixoDoMinimo, comissaoPctDaReceita, diasDeCaixa } from "@/lib/relatorios-alertas";
import { Exportar, BarraFina, Cartao, COR, Dica, EIXO, eixoValor, Kpi, Legenda } from "./comum";

const st = (v: number, e: number) => (e > 0 ? (100 * v) / e : null);

function insights(p: Painel): { tom: "bom" | "alerta" | "info"; texto: string }[] {
  const out: { tom: "bom" | "alerta" | "info"; texto: string }[] = [];
  const dv = variacao(p.vendas.vendido_cents, p.vendas_cmp.vendido_cents);
  if (dv !== null) out.push({ tom: dv >= 0 ? "bom" : "alerta", texto: `Vendas ${dv >= 0 ? "subiram" : "caíram"} ${pct(Math.abs(dv))} contra o período de comparação (${compacto(p.vendas.vendido_cents)} × ${compacto(p.vendas_cmp.vendido_cents)}).` });
  const s1 = st(p.vendas.vendido_cents, p.vendas.enviado_cents), s0 = st(p.vendas_cmp.vendido_cents, p.vendas_cmp.enviado_cents);
  if (s1 !== null && s0 !== null && Math.abs(s1 - s0) >= 1) out.push({ tom: s1 > s0 ? "bom" : "alerta", texto: `Sell-through ${s1 > s0 ? "melhorou" : "piorou"}: ${pct(s1)} das peças enviadas viraram venda (antes ${pct(s0)}).` });
  if (p.carteira.maletas_perdidas_cents > 0) out.push({ tom: "info", texto: `${compacto(p.carteira.maletas_perdidas_cents)} em maletas perdidas ficam fora da inadimplência — painel à parte, como pediu o relatório.` });
  const inad = st(p.carteira.vencido_30_sem_perdidas_cents, p.carteira.carteira_sem_perdidas_cents);
  if (inad !== null) out.push({ tom: inad > 30 ? "alerta" : "info", texto: `Inadimplência acima de 30 dias (sem maletas perdidas): ${pct(inad)} da carteira.` });
  const semComissao = p.serie.filter((m) => m.receita_cents > 0 && m.comissao_cents === 0).map((m) => rotuloMes(m.mes));
  if (semComissao.length) out.push({ tom: "alerta", texto: `Sem comissão de consultoras (4.3.2) lançada em: ${semComissao.slice(-3).join(", ")}. A DRE desses meses está sem a maior despesa comercial.` });
  const comissaoBaixa = p.serie.filter((m) => m.comissao_cents > 0 && comissaoAbaixoDoMinimo(m.receita_cents, m.comissao_cents))
    .map((m) => `${rotuloMes(m.mes)} (${pct(comissaoPctDaReceita(m.receita_cents, m.comissao_cents) ?? 0)})`);
  if (comissaoBaixa.length) out.push({ tom: "alerta", texto: `Comissão de consultoras (4.3.2) abaixo de ${COMISSAO_MINIMA_PCT}% da receita em: ${comissaoBaixa.slice(-3).join(", ")}. Provavelmente falta lançar a comissão desses meses.` });
  const saldo = Number(p.financeiro["saldo_contas_cents"] ?? 0);
  const saidas = Number(p.financeiro["pago_periodo_cents"] ?? 0);
  // as saídas pagas só existem até hoje: o ritmo é medido pelos dias já corridos do período
  const fimPago = Math.min(new Date(`${p.periodo.ate}T12:00`).getTime(), Date.now());
  const dias = Math.max(1, Math.floor((fimPago - new Date(`${p.periodo.de}T12:00`).getTime()) / 864e5) + 1);
  const cobre = diasDeCaixa(saldo, saidas, dias);
  if (cobre !== null) out.push({ tom: cobre < 15 ? "alerta" : "info", texto: `Caixa em contas cobre ${cobre} dias de todas as saídas pagas no período (despesas, custos, comissões, empréstimos e demais pagamentos).` });
  return out;
}

export function PainelBI({ f }: { f: Filtros }) {
  const q = useQuery({ queryKey: ["rel", "painel", f], queryFn: () => relPainel(f), placeholderData: keepPreviousData });
  if (q.error) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  const p = q.data;
  if (!p) return <div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>;

  const v = p.vendas, c = p.vendas_cmp, fo = p.financeiro, foc = p.financeiro_cmp;
  const res = p.dre.receita_cents - p.dre.deducoes_cents - p.dre.custos_cents - p.dre.despesas_cents;
  const resC = p.dre_cmp.receita_cents - p.dre_cmp.deducoes_cents - p.dre_cmp.custos_cents - p.dre_cmp.despesas_cents;
  const serie = p.serie.map((m) => ({ ...m, rot: rotuloMes(m.mes) }));
  const sv = serie.map((m) => m.vendido_cents);
  const rua = p.estoque_rua.cloud_cents + p.estoque_rua.smalldata_cents;
  const maxTop = Math.max(1, ...p.top_vendedoras.map((t) => t.vendido_cents));
  const comPct = p.dre.receita_cents > 0 ? (100 * p.dre.comissao_consultoras_cents) / p.dre.receita_cents : null;
  const inad30 = st(p.carteira.vencido_30_sem_perdidas_cents, p.carteira.carteira_sem_perdidas_cents);

  return (
    <div className={`rel-root space-y-4 ${q.isFetching ? "opacity-70 transition-opacity" : ""}`}>
      <div className="rel-sem-impressao flex justify-end"><Exportar nome="painel-financeiro" linhas={serie as unknown as Record<string, unknown>[]} colunas={[
        {chave:"mes", titulo:"Mês"}, {chave:"vendido_cents",titulo:"Vendido",tipo:"brl"}, {chave:"enviado_cents",titulo:"Enviado",tipo:"brl"}, {chave:"recebido_cents",titulo:"Recebido",tipo:"brl"}, {chave:"pago_cents",titulo:"Pago",tipo:"brl"}, {chave:"resultado_cents",titulo:"Resultado",tipo:"brl"}
      ]} /></div>
      {/* linha 1: o que a rede vendeu */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <Kpi destaque rotulo="Vendido pela rede" valor={compacto(v.vendido_cents)} atual={v.vendido_cents} base={c.vendido_cents} serie={sv}
          detalhe={`Cloud ${compacto(v.vendido_cloud_cents)} · SmallData ${compacto(v.vendido_smalldata_cents)}`} />
        <Kpi rotulo="Sell-through" valor={pct(st(v.vendido_cents, v.enviado_cents))}
          atual={st(v.vendido_cents, v.enviado_cents) ?? 0} base={st(c.vendido_cents, c.enviado_cents) ?? 0}
          serie={serie.map((m) => m.sell_through ?? 0)} detalhe={`vendido ÷ enviado (${compacto(v.enviado_cents)} enviados)`} />
        <Kpi rotulo="Maletas acertadas" valor={String(v.maletas)} atual={v.maletas} base={c.maletas} serie={serie.map((m) => m.maletas)}
          detalhe={`ticket ${v.maletas ? compacto(v.vendido_cents / v.maletas) : "—"} por maleta`} />
        <Kpi rotulo="Revendedoras que acertaram" valor={String(v.revendedoras)} atual={v.revendedoras} base={c.revendedoras}
          serie={serie.map((m) => m.revendedoras)} detalhe={`${v.pecas_vendidas} peças vendidas`} />
      </div>
      {/* linha 2: dinheiro */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <Kpi rotulo="Recebido no período" valor={compacto(fo["recebido_periodo_cents"])} atual={fo["recebido_periodo_cents"] ?? 0} base={foc["recebido_periodo_cents"] ?? 0}
          serie={serie.map((m) => m.recebido_cents)} detalhe={`pago ${compacto(fo["pago_periodo_cents"])}`} />
        <Kpi rotulo="Resultado (DRE competência)" valor={compacto(res)} atual={res} base={resC} serie={serie.map((m) => m.resultado_cents)}
          tom={res < 0 ? "perigo" : undefined} detalhe={`receita ${compacto(p.dre.receita_cents)}`} />
        <Kpi rotulo="Inadimplência > 30 dias" valor={pct(inad30)} tom={inad30 !== null && inad30 > 30 ? "alerta" : undefined}
          detalhe={`${compacto(p.carteira.vencido_30_sem_perdidas_cents)} de ${compacto(p.carteira.carteira_sem_perdidas_cents)} · sem maletas perdidas`} />
        <Kpi rotulo="Caixa em contas" valor={compacto(fo["saldo_contas_cents"])}
          detalhe={`a pagar no período ${compacto(fo["a_pagar_cents"])} · a receber ${compacto(fo["a_receber_cents"])}`} />
      </div>

      {/* leitura automática */}
      <Cartao titulo="O que os números dizem" sub="Leitura automática do período, contra a comparação escolhida">
        <ul className="grid gap-2 md:grid-cols-2">
          {insights(p).map((i) => (
            <li key={i.texto} className="flex items-start gap-2 rounded-[10px] bg-cream-2 px-3 py-2 text-sm text-ledger-text">
              {i.tom === "alerta" ? <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: COR.desce }} />
                : <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: i.tom === "bom" ? COR.sobe : COR.s1 }} />}
              {i.texto}
            </li>
          ))}
        </ul>
      </Cartao>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao className="xl:col-span-2" titulo="Enviado × vendido, 12 meses" sub="Maletas acertadas no mês (SmallData + Cloud)"
          acao={<Legenda itens={[{ cor: COR.s1Suave, rotulo: "Enviado" }, { cor: COR.s1, rotulo: "Vendido" }]} />}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serie} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} />
                <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={eixoValor} width={64} />
                <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
                <Bar name="Enviado" dataKey="enviado_cents" fill={COR.s1Suave} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar name="Vendido" dataKey="vendido_cents" fill={COR.s1} radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
        <Cartao titulo="Sell-through por mês" sub="% do enviado que virou venda">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={serie} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} />
                <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={(x: number) => `${x}%`} width={40} />
                <Tooltip content={<Dica fmt={(x) => pct(x)} />} />
                <Line name="Sell-through" dataKey="sell_through" stroke={COR.s3} strokeWidth={2} dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao className="xl:col-span-2" titulo="Caixa e resultado, 12 meses" sub="Recebido e pago (baixas) · resultado da DRE por competência"
          acao={<Legenda itens={[{ cor: COR.s3, rotulo: "Recebido" }, { cor: COR.s2, rotulo: "Pago" }, { cor: COR.s5, rotulo: "Resultado DRE" }]} />}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serie} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="rot" tick={EIXO} tickLine={false} axisLine={false} />
                <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={eixoValor} width={64} />
                <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
                <Bar name="Recebido" dataKey="recebido_cents" fill={COR.s3} radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar name="Pago" dataKey="pago_cents" fill={COR.s2} radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Line name="Resultado DRE" dataKey="resultado_cents" stroke={COR.s5} strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
        <Cartao titulo="DRE do período" sub={`competência · comissão consultoras ${pct(comPct)} da receita`}>
          <ul className="space-y-2 text-sm">
            {[
              ["Receita bruta", p.dre.receita_cents, COR.s3],
              ["(−) Deduções", -p.dre.deducoes_cents, COR.s6],
              ["(−) Custos", -p.dre.custos_cents, COR.s6],
              ["(−) Despesas", -p.dre.despesas_cents, COR.s6],
              ["↳ comissão consultoras (4.3.2)", -p.dre.comissao_consultoras_cents, COR.s4],
              ["↳ comissão representantes (4.3.1)", -p.dre.comissao_representantes_cents, COR.s4],
            ].map(([r, val, cor]) => (
              <li key={r as string}>
                <div className="flex justify-between gap-2"><span className="whitespace-pre text-ledger-muted">{r as string}</span><span className="tabular-nums font-semibold">{brl(val as number)}</span></div>
                <BarraFina valor={Math.abs(val as number)} max={Math.max(1, p.dre.receita_cents)} cor={cor as string} />
              </li>
            ))}
            <li className="border-t border-line-soft pt-2">
              <div className="flex justify-between text-base font-bold"><span>Resultado</span><span className="tabular-nums" style={{ color: res < 0 ? COR.desce : COR.sobe }}>{brl(res)}</span></div>
            </li>
          </ul>
        </Cartao>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao className="xl:col-span-2" titulo="Carteira a receber hoje, por atraso" sub={`${compacto(p.carteira.carteira_cents)} no total · ${p.carteira.devedoras} devedoras com vencido`}
          acao={<Legenda itens={[{ cor: COR.s1, rotulo: "Fiado e cobranças" }, { cor: COR.s2, rotulo: "Maletas perdidas (à parte)", hachura: true }]} />}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={p.carteira.faixas} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <defs>
                  <pattern id="rel-hachura" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="6" height="6" fill="var(--rel-2)" fillOpacity={0.3} />
                    <line x1="0" y1="0" x2="0" y2="6" stroke="var(--rel-2)" strokeWidth="3" />
                  </pattern>
                </defs>
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="faixa" tick={EIXO} tickLine={false} axisLine={false} />
                <YAxis tick={EIXO} tickLine={false} axisLine={false} tickFormatter={eixoValor} width={64} />
                <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} rotulo={(l) => `${l} dias`} />} />
                <Bar name="Fiado e cobranças" dataKey="cents" stackId="a" fill={COR.s1} stroke={COR.superficie} strokeWidth={2} maxBarSize={56} />
                <Bar name="Maletas perdidas" dataKey="perdidas_cents" stackId="a" fill="url(#rel-hachura)" stroke={COR.superficie} strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
        <Cartao titulo="De onde vem a carteira" sub="Saldo em aberto por origem">
          <ul className="space-y-2 text-sm">
            {(p.carteira.origens ?? []).map((o) => (
              <li key={o.origem}>
                <div className="flex justify-between gap-2"><span className="truncate">{o.origem}</span><span className="tabular-nums font-semibold">{compacto(o.cents)}</span></div>
                <BarraFina valor={o.cents} max={Math.max(1, ...(p.carteira.origens ?? []).map((x) => x.cents))} cor={o.origem === "Maletas perdidas" ? COR.s2 : COR.s1} />
                <p className="text-[11px] text-ledger-muted">vencido {compacto(o.vencido_cents ?? 0)}</p>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao titulo="Top 10 vendedoras" sub="Vendido no período">
          <ol className="space-y-2 text-sm">
            {p.top_vendedoras.map((t, i) => (
              <li key={`${t.nome}${i}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate"><span className="mr-1.5 inline-block w-5 text-right font-bold text-ledger-muted tabular-nums">{i + 1}</span>{t.nome}</span>
                  <span className="shrink-0 tabular-nums font-semibold">{compacto(t.vendido_cents)}</span>
                </div>
                <BarraFina valor={t.vendido_cents} max={maxTop} />
                <p className="pl-6 text-[11px] text-ledger-muted">{t.maletas} maleta(s) · sell-through {pct(t.sell_through)}</p>
              </li>
            ))}
            {!p.top_vendedoras.length && <li className="text-ledger-muted">Sem acertos no período.</li>}
          </ol>
        </Cartao>
        <Cartao titulo="Vendas por categoria" sub="Valor vendido no período">
          <div style={{ height: Math.max(180, p.categorias.length * 30) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={p.categorias.slice(0, 12)} layout="vertical" margin={{ top: 0, right: 84, bottom: 0, left: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="categoria" tick={EIXO} tickLine={false} axisLine={false} width={96} />
                <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
                <Bar name="Vendido" dataKey="valor_cents" fill={COR.s1} radius={[0, 4, 4, 0]} maxBarSize={18}>
                  <LabelList dataKey="valor_cents" position="right" formatter={(x: number) => compacto(x)} style={{ fontSize: 11, fill: "var(--color-ledger-text)", whiteSpace: "nowrap" }} width={90} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
        <Cartao titulo="Praças" sub="Vendido e sell-through">
          <div style={{ height: Math.max(180, p.pracas.length * 30) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={p.pracas} layout="vertical" margin={{ top: 0, right: 84, bottom: 0, left: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="praca" tick={EIXO} tickLine={false} axisLine={false} width={110} />
                <Tooltip cursor={{ fill: "var(--rel-grid)" }} content={<Dica fmt={(x) => brl(x)} />} />
                <Bar name="Vendido" dataKey="vendido_cents" radius={[0, 4, 4, 0]} maxBarSize={18}>
                  {p.pracas.map((x) => <Cell key={x.praca} fill={COR.s3} />)}
                  <LabelList dataKey="sell_through" position="right" formatter={(x: number) => pct(x)} style={{ fontSize: 11, fill: "var(--color-ledger-text)" }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Cartao>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao className="xl:col-span-2" titulo="Top 10 produtos" sub="Peças vendidas no período">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ledger-muted"><th className="py-1">#</th><th>Produto</th><th>Categoria</th><th className="text-right">Peças</th><th className="text-right">Valor</th><th className="w-32" /></tr></thead>
              <tbody>
                {p.top_produtos.map((x, i) => (
                  <tr key={`${x.nome}${i}`} className="border-t border-line-soft">
                    <td className="py-1.5 pr-2 font-bold text-ledger-muted">{i + 1}</td>
                    <td className="pr-2">{x.nome}{x.referencia ? <span className="ml-1 text-xs text-ledger-muted">{x.referencia}</span> : null}</td>
                    <td className="pr-2 text-ledger-muted">{x.categoria}</td>
                    <td className="text-right tabular-nums font-semibold">{x.qtd}</td>
                    <td className="text-right tabular-nums">{compacto(x.valor_cents)}</td>
                    <td className="pl-3"><BarraFina valor={x.qtd} max={Math.max(1, ...p.top_produtos.map((y) => y.qtd))} cor={COR.s5} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Cartao>
        <Cartao titulo="Estoque na rua agora" sub="Maletas com as consultoras, a preço de venda">
          <p className="text-3xl font-bold tabular-nums">{compacto(rua)}</p>
          <p className="mt-1 text-xs text-ledger-muted">{p.estoque_rua.cloud_maletas + p.estoque_rua.smalldata_maletas} maletas em campo</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li><div className="flex justify-between"><span>Cloud</span><span className="tabular-nums">{compacto(p.estoque_rua.cloud_cents)} · {p.estoque_rua.cloud_maletas}</span></div><BarraFina valor={p.estoque_rua.cloud_cents} max={Math.max(1, rua)} /></li>
            <li><div className="flex justify-between"><span>SmallData</span><span className="tabular-nums">{compacto(p.estoque_rua.smalldata_cents)} · {p.estoque_rua.smalldata_maletas}</span></div><BarraFina valor={p.estoque_rua.smalldata_cents} max={Math.max(1, rua)} cor={COR.s4} /></li>
          </ul>
          <p className="mt-3 text-xs text-ledger-muted">Maletas perdidas na carteira: <strong className="text-ledger-text">{compacto(p.carteira.maletas_perdidas_cents)}</strong></p>
        </Cartao>
      </div>
      <p className="text-xs text-ledger-muted">
        Comparação: {p.periodo.cde.split("-").reverse().join("/")} a {p.periodo.cate.split("-").reverse().join("/")}. Vendas = maletas acertadas (SmallData fechado + acertos do Cloud; a remessa que passou para o Cloud conta uma vez só).
        Dinheiro = mesmos números da Visão geral e da DRE do Financeiro.
      </p>
    </div>
  );
}
