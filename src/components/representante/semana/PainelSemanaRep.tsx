/**
 * 0515 — Painel (sempre por semana): praças do representante, consultoras da praça da semana com a situação
 * do acerto e da cobrança, e o acerto dele com a empresa (comissão + gastos de viagem = total a receber,
 * pago ou pendente), com o histórico das semanas. Os números da semana são os mesmos da tela Acertos.
 */
import * as React from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { brl, dm, dmy, nomesPracas, pct, tituloPraca, repPainelSemana, repSemana, repSemanaDesfazer, repSemanaPagar, type AcertoSemanaRep } from "@/lib/rep-semana";
import { Cabecalho, ChipsSemana, Indicador, Selo, Vazio } from "./comum";

export function PainelSemanaRep({ rep, financeiro }: { rep: string; financeiro: boolean }) {
  const [inicio, setInicio] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ["rep", rep, "painel", inicio], queryFn: () => repPainelSemana(rep, inicio), placeholderData: keepPreviousData });
  const s = useQuery({ queryKey: ["rep", rep, "semana", inicio], queryFn: () => repSemana(rep, inicio), placeholderData: keepPreviousData });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando o painel…</p>;
  if (q.error) return <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{(q.error as Error).message}</p>;
  const d = q.data!;
  const ind = s.data?.indicadores;
  const praca = nomesPracas(d.pracas_semana);
  return (
    <div className="space-y-6">
      <Cabecalho eyebrow={`Semana em foco · ${dm(d.inicio)} a ${dm(d.fim)}`} titulo={praca ? `Painel · praça ${praca}` : "Painel"}
        sub={!d.atual ? <button type="button" onClick={() => setInicio(null)} className="text-sm text-primary underline underline-offset-4">Voltar para a semana atual</button> : undefined} />
      <ChipsSemana semanas={d.semanas} inicio={d.inicio} onEscolher={setInicio} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Consultoras na praça" valor={String(d.resumo.consultoras)} sub={praca ? `praça ${praca}` : "sem praça nesta semana"} />
        <Indicador rotulo="Acertos feitos" valor={ind ? `${ind.feitos}` : "—"} sufixo={ind ? `de ${ind.total}` : undefined} sub="na semana" />
        <Indicador rotulo="Vendido bruto" valor={ind ? brl(ind.vendido_cents) : "—"} tom="verde" sub="acertos feitos" />
        <Indicador rotulo="Recebido" valor={ind ? brl(ind.recebido_cents) : "—"} tom="verde"
          sub={ind && ind.vendido_cents > 0 ? `${Math.round((100 * ind.recebido_cents) / ind.vendido_cents)}% do vendido` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MeuAcerto rep={rep} a={d.acerto} financeiro={financeiro} />
        <section className="rounded-2xl border border-border bg-card p-5">
          <h3 className="font-semibold">Minhas praças</h3>
          {d.minhas_pracas.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nenhuma praça ligada a você.</p> : (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="py-2 font-normal">Praça</th><th className="py-2 font-normal">Consultoras</th><th className="py-2 font-normal">Maletas em campo</th></tr></thead>
              <tbody className="divide-y divide-border">
                {d.minhas_pracas.map((p) => (
                  <tr key={p.id}><td className="py-2.5">{tituloPraca(p.nome)}{p.da_semana ? <span className="ml-2 text-xs text-success">da semana</span> : null}</td>
                    <td className="py-2.5 tabular-nums">{p.consultoras}</td><td className="py-2.5 tabular-nums">{p.maletas_campo}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-semibold">Histórico semanal do meu acerto</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[42rem] text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
              {["Semana", "Praça", "Vendido bruto", "Recebido", "Comissão", "Gastos", "Total a receber", "Situação"].map((h) => <th key={h} className="py-2 pr-3 font-normal">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {d.historico.map((h) => (
                <tr key={h.inicio}>
                  <td className="py-2.5 pr-3 whitespace-nowrap">{dm(h.inicio)} a {dm(h.fim)}</td>
                  <td className="py-2.5 pr-3">{nomesPracas(h.pracas) || "—"}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{brl(h.bruto_cents)}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{brl(h.recebido_cents)}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{h.comissao_cents == null ? (h.recebido_cents > 0 ? "a definir" : brl(0)) : brl(h.comissao_cents)}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{brl(h.gastos_cents)}</td>
                  <td className="py-2.5 pr-3 font-semibold tabular-nums">{h.total_cents == null ? "—" : brl(h.total_cents)}</td>
                  <td className="py-2.5"><Selo tom={h.situacao === "pago" ? "verde" : "ouro"}>{h.situacao === "pago" ? "Pago" : "Pendente"}</Selo></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-semibold">Consultoras da praça {praca || "da semana"}</h3>
        {d.consultoras.length === 0 ? <div className="mt-3"><Vazio>Nenhuma consultora nesta praça.</Vazio></div> : (
          <ul className="mt-2 divide-y divide-border">
            {d.consultoras.map((c) => (
              <li key={c.party_id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.nome}</p>
                  <p className="text-xs text-muted-foreground">{c.maleta ?? "sem maleta em campo"} · vencido <span className={c.vencido_cents > 0 ? "text-destructive" : ""}>{brl(c.vencido_cents)}</span></p>
                </div>
                {c.maleta && (c.acerto_feito ? <Selo tom="verde">acerto feito</Selo> : <Selo tom={c.acerto && c.acerto < d.inicio ? "rosa" : "ouro"}>acerto {dm(c.acerto)}</Selo>)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function MeuAcerto({ rep, a, financeiro }: { rep: string; a: AcertoSemanaRep; financeiro: boolean }) {
  const qc = useQueryClient();
  const [motivo, setMotivo] = React.useState("");
  const [desfazendo, setDesfazendo] = React.useState(false);
  const recarregar = () => void qc.invalidateQueries({ queryKey: ["rep", rep, "painel"] });
  const pagar = useMutation({ mutationFn: () => repSemanaPagar(rep, a.inicio, ""), onSuccess: () => { toast.success("Semana marcada como paga."); recarregar(); }, onError: (e: Error) => toast.error(e.message) });
  const desfazer = useMutation({ mutationFn: () => repSemanaDesfazer(rep, a.inicio, motivo), onSuccess: () => { toast.success("Pagamento desfeito."); setDesfazendo(false); setMotivo(""); recarregar(); }, onError: (e: Error) => toast.error(e.message) });
  const faixaTxt = a.faixa ? `faixa ${a.faixa}${a.taxa != null ? ` (${pct(a.taxa)})` : ""} · ${pct(a.pct_recebido)} recebido do líquido` : "sem acertos fechados na semana";
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Meu acerto com a empresa</h3>
        <Selo tom={a.situacao === "pago" ? "verde" : "ouro"}>{a.situacao === "pago" ? `Pago em ${dmy(a.pago_em)}` : "Pendente"}</Selo>
      </div>
      <dl className="mt-3 divide-y divide-border text-sm">
        <div className="flex items-start justify-between gap-3 py-3"><dt>Comissão ganha<span className="block text-xs text-muted-foreground">{faixaTxt}</span></dt>
          <dd className="font-semibold tabular-nums">{a.comissao_cents == null ? (a.recebido_cents > 0 ? "faixa a definir" : brl(0)) : brl(a.comissao_cents)}</dd></div>
        <div className="flex items-start justify-between gap-3 py-3"><dt>Gastos de viagem<span className="block text-xs text-muted-foreground">reembolso com comprovante</span></dt>
          <dd className="font-semibold tabular-nums">{brl(a.gastos_cents)}</dd></div>
        <div className="flex items-start justify-between gap-3 py-3"><dt className="font-semibold">Total a receber da empresa</dt>
          <dd className="font-display text-xl text-success tabular-nums">{a.total_cents == null ? "—" : brl(a.total_cents)}</dd></div>
      </dl>
      {financeiro && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {a.situacao === "pendente" ? (
            <button type="button" disabled={pagar.isPending || a.total_cents == null} onClick={() => pagar.mutate()} className="h-10 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {pagar.isPending ? "Marcando…" : "Financeiro: marcar esta semana como paga"}</button>
          ) : desfazendo ? (
            <div className="flex gap-2">
              <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo para desfazer" className="h-10 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-sm" />
              <button type="button" disabled={desfazer.isPending} onClick={() => desfazer.mutate()} className="h-10 rounded-full border border-border px-4 text-sm">Desfazer</button>
            </div>
          ) : (
            <button type="button" onClick={() => setDesfazendo(true)} className="text-xs text-muted-foreground underline underline-offset-4">Desfazer o pagamento desta semana</button>
          )}
        </div>
      )}
    </section>
  );
}
