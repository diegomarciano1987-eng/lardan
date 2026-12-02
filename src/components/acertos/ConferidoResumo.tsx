/**
 * 0444 — "Conferido": o resumo do acerto que a equipe e o representante veem antes de fechar.
 * Os números vêm do mesmo motor da pré-baixa (o que o Fechar grava). As vendas pelo app no Asaas aparecem
 * separadas: pagas à Lardan (abatem), aguardando pagamento (ainda não abatem) e as que ficaram com a consultora.
 */
import { AlertTriangle, CalendarClock, Smartphone } from "lucide-react";
import type { Conferido } from "@/lib/acertos";

export const brl = (c: number | null | undefined) => (Number(c ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBR = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");

const TIPO: Record<string, { rot: string; cls: string }> = {
  pago_lardan: { rot: "Pago à Lardan (Asaas)", cls: "bg-success/10 text-success dark:text-success" },
  aguardando: { rot: "Link aberto · não pagou", cls: "bg-warning/15 text-warning dark:text-warning" },
  com_consultora: { rot: "Recebido pela consultora", cls: "bg-asaas/10 text-asaas dark:text-asaas" },
  sem_pagamento: { rot: "Pedido sem pagamento", cls: "bg-muted text-muted-foreground" },
};
const FORMA: Record<string, string> = { pix: "Pix", cartao: "Cartão", depois: "Boleto/depois", dinheiro: "Dinheiro" };

function Linha({ rot, val, forte, sinal, dica }: { rot: string; val: number; forte?: boolean | undefined; sinal?: "-" | "+" | undefined; dica?: string | undefined }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${forte ? "border-t border-border pt-2 text-base" : ""}`}>
      <span className="min-w-0">{rot}{dica && <span className="block text-xs text-muted-foreground">{dica}</span>}</span>
      <span className={`shrink-0 tabular-nums ${forte ? "font-bold" : ""}`}>{sinal ? `${sinal} ` : ""}{brl(val)}</span>
    </div>
  );
}

export function ConferidoResumo({ c }: { c: Conferido }) {
  const k = c.calculo;
  const app = c.vendas_app;
  const proxima = c.faixas.find((f) => f.min_cents > Number(k.base_faixa_cents));
  const usadoAdi = c.adiantamentos.reduce((s, a) => s + Number(a.usado_neste_cents), 0);
  const adiantado = Number(k.adiantado_consultora_cents ?? 0) || usadoAdi;
  return (
    <div className="space-y-4 text-sm">
      {/* ciclo */}
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-4 py-2.5 ${c.ciclo.vencido && c.status === "aberta" ? "bg-destructive/10 text-destructive" : "bg-muted"}`}>
        <CalendarClock aria-hidden className="size-4 shrink-0" />
        <span>Remessa <strong>{c.ciclo.remessa ?? "—"}</strong></span>
        <span>Recebeu em <strong>{dataBR(c.ciclo.recebida_em)}</strong></span>
        <span>Acerto em <strong>{dataBR(c.ciclo.acerto_em)}</strong>
          {c.status === "aberta" && c.ciclo.dias_para_acerto != null && (c.ciclo.vencido ? ` · venceu há ${Math.abs(c.ciclo.dias_para_acerto)} dia(s)` : ` · faltam ${c.ciclo.dias_para_acerto} dia(s)`)}
        </span>
        <span>{c.maletas.length > 1 ? `${c.maletas.length} maletas: ` : "Maleta "}<strong>{c.maletas.map((m) => m.maleta).join(" + ")}</strong></span>
      </div>

      {/* peças */}
      <div className="grid grid-cols-3 gap-2 text-center">
        {[["Enviadas", c.pecas.enviadas], ["Voltaram", c.pecas.devolvidas], ["Vendidas", c.pecas.vendidas]].map(([r, n]) => (
          <div key={r as string} className="rounded-lg border border-border px-2 py-2">
            <p className="text-xl font-bold tabular-nums">{n as number}</p><p className="text-xs text-muted-foreground">{r as string}</p>
          </div>
        ))}
      </div>

      {/* vendas pelo app */}
      <section className="rounded-lg border-2 border-primary/40 p-3">
        <h3 className="mb-2 flex items-center gap-2 font-semibold"><Smartphone aria-hidden className="size-4 text-primary" /> Vendas pelo app dentro do ciclo</h3>
        {app.pedidos.length === 0 ? <p className="text-muted-foreground">Nenhuma venda pelo app com peças destas maletas.</p> : (
          <>
            <div className="mb-2 grid grid-cols-1 gap-1 sm:grid-cols-3">
              <p className="rounded-lg bg-success/10 px-3 py-1.5"><span className="block text-xs text-muted-foreground">Pagas à Lardan no Asaas</span><strong className="tabular-nums">{brl(app.pago_lardan_cents)}</strong></p>
              <p className="rounded-lg bg-warning/15 px-3 py-1.5"><span className="block text-xs text-muted-foreground">Aguardando a cliente pagar</span><strong className="tabular-nums">{brl(app.aguardando_cents)}</strong></p>
              <p className="rounded-lg bg-asaas/10 px-3 py-1.5"><span className="block text-xs text-muted-foreground">Recebidas pela consultora</span><strong className="tabular-nums">{brl(app.com_consultora_cents)}</strong></p>
            </div>
            <ul className="max-h-48 divide-y divide-border overflow-auto rounded-lg border border-border">
              {app.pedidos.map((p) => (
                <li key={p.pedido} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                  <span className="min-w-0">
                    <span className="font-medium">{p.cliente}</span>
                    <span className="text-xs text-muted-foreground"> · {p.pedido} · {dataBR(p.criado_em)} · {p.pecas} peça(s){p.forma ? ` · ${FORMA[p.forma] ?? p.forma}` : ""}</span>
                    {p.fora_do_ciclo && <span className="ml-1 text-xs font-semibold text-warning">fora do ciclo</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TIPO[p.tipo]?.cls}`}>{TIPO[p.tipo]?.rot ?? p.tipo}</span>
                    <span className="tabular-nums">{brl(p.valor_cents)}</span>
                  </span>
                </li>
              ))}
            </ul>
            {app.aguardando_cents > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-warning dark:text-warning">
                <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                Link em aberto ainda não abate. Se a cliente pagar depois do fechamento, o valor vira crédito da consultora na conferência.
              </p>
            )}
            {app.pago_depois_do_fechamento_cents > 0 && (
              <p className="mt-2 text-xs font-semibold text-success">Pago pelas clientes depois do fechamento: {brl(app.pago_depois_do_fechamento_cents)} (vira crédito na conferência).</p>
            )}
          </>
        )}
      </section>

      {/* conta */}
      <section className="space-y-1.5 rounded-lg bg-muted px-4 py-3">
        <Linha rot="Total vendido" val={k.vendido_cents} dica={app.total_cents > 0 ? `inclui ${brl(app.total_cents)} vendidos pelo app` : undefined} />
        <Linha rot={`Comissão dela (${Number(k.comissao_pct)}%)`} val={k.comissao_cents} sinal="-"
          dica={proxima ? `faixa pela remessa inteira · faltaram ${brl(proxima.min_cents - Number(k.base_faixa_cents))} para ${proxima.percentual}%` : "faixa pela remessa inteira"} />
        {Number(k.recebido_lardan_cents) > 0 && <Linha rot="Clientes já pagaram à Lardan (Asaas)" val={k.recebido_lardan_cents} sinal="-" />}
        {adiantado > 0 && <Linha rot="Pix que ela já pagou pelo app" val={adiantado} sinal="-" />}
        <Linha rot="Saldo que ela paga à Lardan" val={Math.max(Number(k.valor_pagar_cents), 0)} forte />
        {Number(k.valor_pagar_cents) < 0 && <p className="text-xs font-semibold text-success">A Lardan deve {brl(-Number(k.valor_pagar_cents))} a ela (vira crédito).</p>}
      </section>

      {c.final && (
        <section className="rounded-lg border border-border px-4 py-3">
          <p className="font-semibold">Conferência da maleta {c.final.conferida_em ? `em ${dataBR(c.final.conferida_em)}` : ""}</p>
          <p className="text-muted-foreground">Vendido conferido {brl(c.final.vendido_final_cents)} · a pagar {brl(c.final.valor_final_cents)}
            {Number(c.final.diferenca_cents) !== 0 ? ` · diferença ${brl(c.final.diferenca_cents)}` : " · sem diferença"}</p>
          {c.final.motivo && <p className="text-destructive">{c.final.motivo}</p>}
        </section>
      )}
    </div>
  );
}
