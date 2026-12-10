import * as React from "react";
import { ConsumoComercialConsultora, useConsumoComercial } from "@/components/admin/cobranca/ConsumoComercialConsultora";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { TituloSheet } from "@/components/admin/financeiro/TituloSheet";
import { cockpitFinanceiro, notasEFechamentos, brl, dataBR, hojeSP, rotuloEtapa } from "@/lib/cobranca";
import { CobrarParcelaAsaas } from "@/components/admin/financeiro/CobrarParcelaAsaas";
import { LiquidarDividaDialog } from "@/components/admin/financeiro/LiquidarDivida";
import { useCapabilities } from "@/lib/capabilities";
import { FinanceiroSmallData, ResumoSmallData, useFinanceiroSmallData } from "./FinanceiroSmallData";
import { useCobrancaSomenteLeitura } from "@/lib/cobranca-leitura";
import { CobrancasAsaasConsultora, useCobrancasAsaas } from "./CobrancasAsaasConsultora";
import { DividaRepetidaAviso } from "./DividaRepetidaAviso";
import { CobrancaConsultora, useCobrancaPessoa } from "./CobrancaConsultora";

type Aba = "abertas" | "cobranca" | "recebimentos" | "comissoes" | "maletas" | "fechamentos" | "notas" | "smalldata" | "comercial";
const TIPO_NF: Record<string, string> = { remessa: "Remessa", devolucao: "Devolução", venda: "Venda", perda: "Perda", retorno: "Retorno", acrescimo: "Acréscimo", devolucao_simbolica: "Devolução simbólica" };
const SIT_FECH: Record<string, string> = { fechada: "Fechada", aberta: "Na rua", perdida: "Perdida", encerrada: "Acerto encerrado", pendencia: "Com pendência",
  aguardando_pagamento: "Fechada · falta pagar", aguardando_conferencia: "Paga · falta conferir", aberta_app: "Lançando", operacao: "Na rua", recebida: "Na rua", acerto: "Em acerto", expedida: "Enviada", transito: "Em trânsito" };
const SIT_NF: Record<string, string> = { autorizada: "Autorizada", autorizado: "Autorizada", cancelada: "Cancelada", inutilizada: "Inutilizada", sem_retorno: "Sem retorno" };
const SIT: Record<string, string> = { nao_liquidado: "Em aberto", parcial: "Parcial", liquidado: "Pago", excedente: "Pago a mais" };

/** Rastro financeiro completo da consultora: débitos, fiado (lastro da planilha), pagamentos, comissões e maletas. */
/** naCobranca: já está dentro da tela de cobrança (esconde o atalho para ela mesma). */
export function CockpitFinanceiroConsultora({ partyId, naCobranca }: { partyId: string; naCobranca?: boolean }) {
  const leitura = useCobrancaSomenteLeitura();
  const q = useQuery({ queryKey: ["cob", "cockpit-fin", partyId], queryFn: () => cockpitFinanceiro(partyId) });
  const sd = useFinanceiroSmallData(partyId);
  const nf = useQuery({ queryKey: ["cob", "notas-fechamentos", partyId], queryFn: () => notasEFechamentos(partyId) });
  const asaas = useCobrancasAsaas(partyId);
  const cobranca = useCobrancaPessoa(partyId);
  const comercial = useConsumoComercial(partyId);
  const [aba, setAba] = React.useState<Aba | null>(null);
  // 0301: todo título do cockpit abre a ficha oficial (parcelas, baixas, Asaas e histórico)
  const [tituloAberto, setTituloAberto] = React.useState<{ id: string; parcela?: string | null | undefined } | null>(null);
  // 22/11: liquidar dívida direto do cockpit (Larissa, Daniel, Master — quem gerencia contas a receber)
  const caps = useCapabilities();
  const podeLiquidar = caps.includes("finance.receivable.manage");
  const [liquidando, setLiquidando] = React.useState<{ titleId: string; installmentId: string; descricao: string; saldoCents: number } | null>(null);
  if (q.isLoading) return <p className="p-5 text-sm text-muted-foreground">Carregando o financeiro…</p>;
  if (q.error) return <p className="p-5 text-sm text-destructive">{(q.error as Error).message}</p>;
  const d = q.data!;
  const r = d.resumo;
  // sem nada no Lardan e com histórico no SmallData: abre direto no SmallData (0149)
  const lardanVazio = !d.parcelas.length && !d.fiado.length && !d.recebimentos.length && !d.maletas.length;
  // sem débito em aberto: abre direto nos fechamentos (0161); sem nada no Lardan e com histórico no SmallData: SmallData (0149)
  // 0498: cobrança do Asaas em aberto e sem título também é débito desta pessoa (uma aba só)
  const asaasSemTitulo = (asaas.data ?? []).filter((c) => c.aberta && !c.title_id);
  const asaasSemTituloCents = asaasSemTitulo.reduce((s, c) => s + Number(c.valor_cents), 0);
  const abaAtual: Aba = aba ?? (d.parcelas.length || asaasSemTitulo.length ? "abertas"
    : (nf.data?.fechamentos.length ?? 0) > 0 ? "fechamentos"
    : lardanVazio && (sd.data?.acertos.length ?? 0) > 0 ? "smalldata" : "abertas");
  const hoje = hojeSP();
  const Kpi = ({ t, v, alerta }: { t: string; v: string; alerta?: boolean }) => (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{t}</p>
      <p className={`mt-1 font-mono text-lg tabular-nums ${alerta ? "text-destructive" : ""}`}>{v}</p>
    </div>
  );
  const AbrirTitulo = ({ id, numero, parcela }: { id?: string | null | undefined; numero?: string | null | undefined; parcela?: string | null | undefined }) =>
    id && !leitura ? (
      <button type="button" onClick={() => setTituloAberto({ id, parcela })} title="Abrir a ficha do título"
        className="font-mono font-semibold text-primary underline-offset-2 hover:underline">{numero ?? "Abrir título"}</button>
    ) : <>{numero ?? "—"}</>;
  const AbrirMaleta = ({ cycleId, texto }: { cycleId?: string | null | undefined; texto: React.ReactNode }) =>
    cycleId ? (
      <Link to="/admin/maletas/$id" params={{ id: cycleId }} title="Abrir a ficha da maleta"
        className="font-semibold text-primary underline-offset-2 hover:underline">{texto}</Link>
    ) : <>{texto}</>;
  // maleta Lardan → ciclo (para as notas, que trazem só o código da maleta)
  const cicloDaMaleta = new Map<string, string>();
  for (const f of nf.data?.fechamentos ?? []) if (f.origem === "lardan" && f.maleta) cicloDaMaleta.set(`${f.remessa ?? ""}|${f.maleta}`, f.id);
  // Débito e fiado são a mesma dívida: cada parcela aberta mostra de qual linha do fiado veio
  const lastroPorTitulo = new Map<string, string>();
  for (const f of d.fiado) if (f.title_id) lastroPorTitulo.set(f.title_id, `Lote ${f.lote} · linha ${f.linha}`);
  const fiadoSemAberto = d.fiado.filter((f) => !f.title_id || !d.parcelas.some((p) => p.title_id === f.title_id));
  const vazio = (t: string) => <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{t}</p>;
  const Tabela = ({ cab, linhas }: { cab: string[]; linhas: React.ReactNode[][] }) => (
    <div className="overflow-auto rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground"><tr>{cab.map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => <tr key={i} className="border-t border-border">{l.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      {!leitura && <DividaRepetidaAviso partyId={partyId} onFeito={() => void q.refetch()} />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Kpi t="Vencido" v={brl(Number(r.vencido_cents))} alerta={Number(r.vencido_cents) > 0} />
        <Kpi t="A vencer" v={brl(Number(r.a_vencer_cents))} />
        <Kpi t="Parcelas em aberto" v={String(r.parcelas_abertas)} />
        <Kpi t="Maior atraso" v={`${r.maior_atraso} dias`} />
        <Kpi t="Já pagou (baixas reais)" v={brl(Number(r.recebido_cents))} />
        <Kpi t="Comissões de indicação" v={brl(Number(r.comissao_cents))} />
      </div>
      {sd.data && (sd.data.acertos.length > 0 || Number(sd.data.resumo.fiado_aberto_cents) > 0 || Number(sd.data.resumo.venda_bruta_cents) > 0) && <ResumoSmallData d={sd.data} />}
      {asaasSemTitulo.length > 0 && (
        <button type="button" onClick={() => setAba("abertas")} data-testid="aviso-asaas-sem-titulo"
          className="w-full rounded-xl border border-asaas/50 bg-asaas/5 px-4 py-2.5 text-left text-sm">
          <b className="text-asaas">Mais {brl(asaasSemTituloCents)} em {asaasSemTitulo.length} {asaasSemTitulo.length === 1 ? "cobrança lançada" : "cobranças lançadas"} direto no Asaas</b>
          <span className="text-muted-foreground"> · ainda não {asaasSemTitulo.length === 1 ? "é dívida" : "são dívidas"} no Lardan, por isso não {asaasSemTitulo.length === 1 ? "entra" : "entram"} nos números acima.</span>
        </button>
      )}
      <p className="text-xs text-muted-foreground">
        Praça: <b>{r.praca ? `${r.praca.codigo} · ${r.praca.nome}` : "Não informada"}</b> · Representante: <b>{r.representante ?? "Não informado"}</b> · Código do cliente: <b>{r.codigo_legado ?? "Não informado"}</b>
        {cobranca.data?.tem ? <> · Cobrança: <button type="button" onClick={() => setAba("cobranca")} className="font-semibold text-primary underline-offset-2 hover:underline">{cobranca.data.codigo ?? "ver"}{r.etapa_cobranca ? ` · ${rotuloEtapa(r.etapa_cobranca)}` : ""}</button></> : r.etapa_cobranca ? <> · Cobrança: <b>{rotuloEtapa(r.etapa_cobranca)}</b></> : null}
      </p>
      <div className="flex flex-wrap gap-1 border-b border-border">
        {([["abertas", `Débitos e fiados (${d.parcelas.length + asaasSemTitulo.length})`], ...(cobranca.data?.tem ? [["cobranca", `Cobrança (${cobranca.data.codigo ?? "sem número"})`] as const] : []), ["recebimentos", `Pagamentos (${d.recebimentos.length})`], ["comissoes", `Comissões (${d.comissoes.length})`], ["maletas", `Maletas (${d.maletas.length})`], ["comercial", `Consumo comercial (${comercial.data ? comercial.data.total_itens : "…"})`], ["fechamentos", `Fechamentos (${nf.data ? nf.data.fechamentos.length : "…"})`], ["notas", `Notas fiscais (${nf.data ? nf.data.notas.length : "…"})`], ["smalldata", `SmallData (${sd.data ? sd.data.acertos.length + sd.data.fiados.length : "…"})`]] as const).map(([k, t]) => (
          <button key={k} onClick={() => setAba(k)} data-testid={`aba-${k}`} className={`border-b-2 px-4 py-2 text-sm ${abaAtual === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{t}</button>
        ))}
      </div>
      {abaAtual === "abertas" && (d.parcelas.length ? <Tabela cab={["Título", "Descrição", "Origem", "Vencimento", "Valor", "Saldo", "Atraso", "Ações"]} linhas={d.parcelas.map((p) => [
        <AbrirTitulo id={p.title_id} numero={p.numero} parcela={p.installment_id} />, p.descricao,
        p.origem === "fiado_historico" ? <span>Fiado SmallData{p.title_id && lastroPorTitulo.get(p.title_id) ? <span className="block text-xs text-muted-foreground">{lastroPorTitulo.get(p.title_id)}</span> : null}</span> : p.origem ?? "Manual",
        <span className={p.vencimento < hoje ? "text-destructive" : ""}>{dataBR(p.vencimento)}</span>,
        <span className="font-mono tabular-nums">{brl(Number(p.valor_cents))}</span>, <span className="font-mono tabular-nums">{brl(Number(p.saldo_cents))}</span>,
        p.atraso ? `${p.atraso} dias` : "—",
        <div className={leitura ? "hidden" : "flex flex-wrap items-center gap-1.5"}>
          <CobrarParcelaAsaas installmentId={p.installment_id} saldoCents={Number(p.saldo_cents)} vencimento={p.vencimento} compacto />
          {podeLiquidar && p.title_id ? (
            <button type="button" className="admin-btn min-h-8 px-2.5 text-xs text-destructive"
              onClick={() => setLiquidando({ titleId: p.title_id as string, installmentId: p.installment_id, saldoCents: Number(p.saldo_cents), descricao: `${p.numero ?? "Título"} · ${p.descricao ?? ""}` })}>
              Liquidar
            </button>
          ) : null}
        </div>])} /> : asaasSemTitulo.length ? null : vazio("Sem débitos em aberto."))}
      {abaAtual === "abertas" && <CobrancasAsaasConsultora partyId={partyId} leitura={leitura} somente="sem_titulo" onAbrirTitulo={(id, parcela) => setTituloAberto({ id, parcela })} />}
      {abaAtual === "abertas" && fiadoSemAberto.length > 0 && (
        <details className="rounded-xl border border-border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium">Fiados já quitados ou sem título ({fiadoSemAberto.length})</summary>
          <div className="mt-3"><Tabela cab={["Lote / linha", "Título", "Data da cobrança", "Vencimento", "Parcela", "Valor", "Situação hoje"]} linhas={fiadoSemAberto.map((f) => [
            `${f.lote} · ${f.linha}`, <AbrirTitulo id={f.title_id} numero={f.titulo ?? (f.title_id ? "Abrir título" : null)} />, dataBR(f.data_cobranca), dataBR(f.vencimento), String(f.parcela),
            <span className="font-mono tabular-nums">{brl(Number(f.valor_cents))}</span>, SIT[f.situacao_titulo ?? ""] ?? "—"])} /></div>
        </details>
      )}
      {abaAtual === "cobranca" && <CobrancaConsultora partyId={partyId} parcelasAbertas={d.parcelas.length} naCobranca={naCobranca} leitura={leitura} onAbrirTitulo={(id) => setTituloAberto({ id })} />}
      {abaAtual === "abertas" && (asaas.data?.length ?? 0) > 0 && (
        <details className="rounded-xl border border-asaas/40 bg-card p-4" data-testid="historico-asaas">
          <summary className="cursor-pointer text-sm font-semibold text-asaas">Histórico de cobranças no Asaas ({asaas.data!.length})</summary>
          <div className="mt-3"><CobrancasAsaasConsultora partyId={partyId} leitura={leitura} onAbrirTitulo={(id, parcela) => setTituloAberto({ id, parcela })} /></div>
        </details>
      )}
      {abaAtual === "recebimentos" && (d.recebimentos.length ? <Tabela cab={["Data", "Título", "Referência", "Valor"]} linhas={d.recebimentos.map((x) => [
        dataBR(x.data), <AbrirTitulo id={x.title_id} numero={x.titulo} />, x.referencia ?? "—",
        <span className={`font-mono tabular-nums ${x.estorno ? "text-destructive" : ""}`}>{x.estorno ? "− " : ""}{brl(Number(x.valor_cents))}</span>])} /> : vazio("Sem pagamentos registrados."))}
      {abaAtual === "comissoes" && (d.comissoes.length ? <Tabela cab={["Data", "Indicada", "Venda da maleta", "%", "Comissão", "Situação"]} linhas={d.comissoes.map((c) => [
        dataBR(c.data), c.indicada_id ? <Link to="/admin/cobranca/$id" params={{ id: c.indicada_id }} title="Abrir o cockpit da indicada" className="font-semibold text-primary underline-offset-2 hover:underline">{c.indicada ?? "—"}</Link> : (c.indicada ?? "—"), <span className="font-mono tabular-nums">{brl(Number(c.venda_cents))}</span>, `${c.percentual}%`,
        <span className="font-mono tabular-nums">{brl(Number(c.comissao_cents))}</span>, c.status])} /> : vazio("Sem comissões de indicação."))}
      {abaAtual === "smalldata" && (sd.isLoading ? <p className="p-5 text-sm text-muted-foreground">Carregando o histórico do SmallData…</p>
        : sd.error ? <p className="p-5 text-sm text-destructive">{(sd.error as Error).message}</p>
        : sd.data ? <FinanceiroSmallData d={sd.data} /> : null)}
      {(abaAtual === "fechamentos" || abaAtual === "notas") && (nf.isLoading ? <p className="p-5 text-sm text-muted-foreground">Carregando notas e fechamentos…</p>
        : nf.error ? <p className="p-5 text-sm text-destructive">{(nf.error as Error).message}</p> : null)}
      {abaAtual === "fechamentos" && nf.data && (nf.data.fechamentos.length ? <>
        <p className="text-xs text-muted-foreground">Cada maleta que ela recebeu, do SmallData e da Lardan: o que foi, o que voltou, o que vendeu, o acerto e as notas.</p>
        <Tabela cab={["Origem", "Remessa / maleta / venda", "Enviada", "Fechamento", "Situação", "Peças env. / dev. / vend.", "Enviado", "Vendido", "Comissão", "A pagar / pago", "Notas"]} linhas={nf.data.fechamentos.map((f) => [
          f.origem === "lardan" ? "Lardan" : "SmallData",
          <span>{f.remessa ?? "—"} · <AbrirMaleta cycleId={f.origem === "lardan" ? f.id : null} texto={f.maleta} />{f.venda ? <Link to="/admin/financeiro/comissoes" search={{ aba: "vendas", q: f.venda }} className="ml-1 rounded-full border border-line px-1.5 py-0.5 text-[11px] font-semibold hover:border-champagne" title="Abrir a venda na Central de Comissões">{f.venda}</Link> : null}</span>,
          dataBR(f.enviada), dataBR(f.fechamento),
          <span className={f.acerto_divergente ? "text-destructive" : ""}>{SIT_FECH[f.situacao] ?? f.situacao}{f.acerto_divergente ? " · divergente" : ""}{f.sem_cobranca ? " · sem cobrança" : ""}</span>,
          <span className="font-mono tabular-nums">{f.pecas_enviadas ?? "—"} / {f.pecas_devolvidas ?? "—"} / {f.pecas_vendidas ?? "—"}</span>,
          <span className="font-mono tabular-nums">{f.valor_enviado_cents != null ? brl(Number(f.valor_enviado_cents)) : "—"}</span>,
          <span className="font-mono tabular-nums">{f.vendido_cents != null ? brl(Number(f.vendido_cents)) : "—"}</span>,
          <span className="font-mono tabular-nums">{f.cobranca?.comissao_cents != null ? brl(Number(f.cobranca.comissao_cents)) : "—"}</span>,
          <span className="font-mono tabular-nums">{f.cobranca?.venda_liquida_cents != null ? brl(Number(f.cobranca.venda_liquida_cents)) : "—"}{f.cobranca?.pago_cents != null ? ` / ${brl(Number(f.cobranca.pago_cents))}` : ""}</span>,
          Object.entries(f.notas ?? {}).map(([k, v]) => `${TIPO_NF[k] ?? k} ${v}`).join(" · ") || "—"])} />
      </> : vazio("Nenhum fechamento de maleta encontrado."))}
      {abaAtual === "notas" && nf.data && (nf.data.notas.length ? <>
        <p className="text-xs text-muted-foreground">Todas as notas fiscais lançadas contra ela, do SmallData e da Lardan, inclusive as canceladas.</p>
        <Tabela cab={["Origem", "Data", "Número / série", "Tipo", "CFOP", "Remessa / maleta", "Peças", "Valor", "Situação"]} linhas={nf.data.notas.map((n) => [
          n.origem === "lardan" ? `Lardan${n.simulada ? " (simulada)" : ""}` : "SmallData",
          n.data ? new Date(n.data).toLocaleDateString("pt-BR") : "—",
          `${n.numero ?? "—"}${n.serie ? ` / ${n.serie}` : ""}`,
          TIPO_NF[n.tipo] ?? n.natureza ?? n.tipo,
          n.cfop ?? "—",
          <span>{n.remessa ?? "—"}{n.maleta ? <> · <AbrirMaleta cycleId={n.origem === "lardan" ? cicloDaMaleta.get(`${n.remessa ?? ""}|${n.maleta}`) : null} texto={n.maleta} /></> : null}</span>,
          n.pecas ?? "—",
          <span className={`font-mono tabular-nums ${n.situacao === "cancelada" ? "line-through text-muted-foreground" : ""}`}>{brl(Number(n.valor_cents))}</span>,
          <span className={n.situacao === "cancelada" ? "text-destructive" : ""}>{SIT_NF[n.situacao ?? ""] ?? n.situacao ?? "—"}</span>])} />
      </> : vazio("Nenhuma nota fiscal encontrada para ela."))}
      {abaAtual === "comercial" && <ConsumoComercialConsultora partyId={partyId} />}
      {abaAtual === "maletas" && (d.maletas.length ? <Tabela cab={["Maleta", "Situação", "Peças", "Valor de referência", "Recebida", "Fechada"]} linhas={d.maletas.map((m) => [
        <AbrirMaleta cycleId={m.id} texto={m.codigo ? `${m.codigo} · ciclo ${m.ciclo}` : `Ciclo ${m.ciclo}`} />, m.status, String(m.pecas ?? "—"), <span className="font-mono tabular-nums">{m.valor_cents != null ? brl(Number(m.valor_cents)) : "—"}</span>,
        dataBR(m.recebida), dataBR(m.fechada)])} /> : vazio("Sem maletas."))}
      <LiquidarDividaDialog alvo={liquidando} onOpenChange={(v) => !v && setLiquidando(null)} onFeito={() => void q.refetch()} />
      <TituloSheet id={tituloAberto?.id ?? null} parcelaInicial={tituloAberto?.parcela ?? null}
        onOpenChange={(v) => { if (!v) { setTituloAberto(null); void q.refetch(); void asaas.refetch(); void cobranca.refetch(); } }} />
    </div>
  );
}
