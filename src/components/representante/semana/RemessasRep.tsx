/**
 * 0515 — Informações da remessa: todas as remessas do representante (abertas e concluídas); ao abrir uma,
 * o resultado do atendimento (bruto, líquido, recebido, comissão dele pela faixa do % recebido, gastos de
 * viagem e saldo), os gastos lançados com comprovante e os acertos de cada consultora.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, ChevronDown, Circle, Paperclip, Trash2 } from "lucide-react";
import { fotoReduzida } from "@/lib/promissoria-html";
import { repGastoComprovante, repGastoComprovanteVer } from "@/lib/rep-gastos.functions";
import { brl, dm, dmy, pct, repGastoExcluir, repGastoLancar, repRemessaResultado, repRemessasTodas, tituloPraca, type RemessaRep } from "@/lib/rep-semana";
import { Checklist } from "@/components/representante/AcertosRepresentante";
import { Abas, Cabecalho, Selo, Vazio } from "./comum";

export function RemessasRep({ rep }: { rep: string }) {
  const q = useQuery({ queryKey: ["rep", rep, "remessas-todas"], queryFn: () => repRemessasTodas(rep, "todas") });
  const [filtro, setFiltro] = React.useState<"todas" | "abertas" | "concluidas">("todas");
  const [aberta, setAberta] = React.useState<string | null>(null);
  const lista = q.data ?? [];
  const vis = lista.filter((r) => filtro === "todas" || (filtro === "abertas" ? !r.concluida : r.concluida));
  return (
    <div className="space-y-6">
      <Cabecalho titulo="Informações da remessa" sub={<p className="text-sm text-muted-foreground">Todas as suas remessas, abertas e já feitas. Clique em uma remessa para ver o resultado do atendimento.</p>} />
      <Abas op={[["todas", "Todas", lista.length], ["abertas", "Abertas", lista.filter((r) => !r.concluida).length], ["concluidas", "Concluídas", lista.filter((r) => r.concluida).length]]} valor={filtro} set={setFiltro} />
      {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
      {q.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {!q.isLoading && vis.length === 0 && <Vazio>Nenhuma remessa neste filtro.</Vazio>}
      <ul className="space-y-3">
        {vis.map((r) => (
          <li key={r.id} className="rounded-2xl border border-border bg-card">
            <button type="button" onClick={() => setAberta(aberta === r.id ? null : r.id)} aria-expanded={aberta === r.id}
              className="flex w-full items-center justify-between gap-3 p-4 text-left md:p-5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-display text-xl">
                  Remessa {r.numero} · {r.praca}
                  {r.concluida ? <Selo tom="verde">Concluída</Selo> : <Selo tom="ouro">Aberta</Selo>}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Emissão {dmy(r.data_emissao)} · acerto {dmy(r.data_acerto)} · {r.maletas} maletas · {brl(r.valor_cents)}{r.em_meu_nome ? "" : " · da sua praça"}</p>
                <p className={`mt-1 text-xs ${r.feitos >= r.maletas && r.maletas > 0 ? "text-success" : r.feitos > 0 ? "text-success" : "text-destructive"}`}>{r.feitos} de {r.maletas} acertos feitos</p>
              </div>
              <ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform ${aberta === r.id ? "rotate-180" : ""}`} />
            </button>
            {aberta === r.id && <Resultado rep={rep} r={r} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Caixa({ rotulo, valor, sub, tom }: { rotulo: string; valor: string; sub?: string | undefined; tom?: "verde" | undefined }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted/50 p-3">
      <p className="text-[0.7rem] text-muted-foreground">{rotulo}</p>
      <p className={`mt-0.5 font-semibold tabular-nums ${tom === "verde" ? "text-success" : ""}`}>{valor}</p>
      {sub && <p className="text-[0.7rem] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Resultado({ rep, r }: { rep: string; r: RemessaRep }) {
  const q = useQuery({ queryKey: ["rep", rep, "remessa-resultado", r.id], queryFn: () => repRemessaResultado(rep, r.id) });
  const [anotacoes, setAnotacoes] = React.useState(false);
  if (q.isLoading) return <p className="px-5 pb-5 text-sm text-muted-foreground">Carregando…</p>;
  if (q.error) return <p className="px-5 pb-5 text-sm text-destructive">{(q.error as Error).message}</p>;
  const d = q.data!;
  const x = d.resultado;
  const faixa = x.faixa ? `${x.faixa}${x.taxa != null ? ` · ${pct(x.taxa)}` : ""} · ${pct(x.pct_recebido)} recebido` : undefined;
  return (
    <div className="space-y-5 border-t border-border p-4 md:p-5">
      <section className="space-y-2">
        <p className="text-[0.7rem] uppercase tracking-[0.14em] text-muted-foreground">Resultado do atendimento{r.concluida ? "" : " (parcial, só os acertos já feitos)"}</p>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <Caixa rotulo="Total vendido bruto" valor={brl(x.bruto_cents)} />
          <Caixa rotulo="Total líquido" valor={brl(x.liquido_cents)} sub="bruto − comissão das consultoras" />
          <Caixa rotulo="Recebido" valor={brl(x.recebido_cents)} sub="no ato dos acertos" />
          <Caixa rotulo="Comissão ganha" valor={x.comissao_cents == null ? (x.recebido_cents > 0 ? "Faixa a definir" : brl(0)) : brl(x.comissao_cents)} sub={faixa} tom="verde" />
          <Caixa rotulo="Gastos de viagem" valor={brl(x.gastos_cents)} />
          <Caixa rotulo="Saldo do representante" valor={x.saldo_cents == null ? "—" : brl(x.saldo_cents)} sub="comissão + gastos" tom="verde" />
        </div>
      </section>

      <Gastos rep={rep} remessa={r.id} gastos={d.gastos} />

      <section className="space-y-2">
        <p className="text-[0.7rem] uppercase tracking-[0.14em] text-muted-foreground">Acertos da remessa</p>
        <ul className="divide-y divide-border">
          {d.acertos.map((a) => (
            <li key={`${a.party_id}-${a.maleta}`} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                {a.feito ? <CheckCircle2 className="size-6 shrink-0 text-success" aria-label="acerto feito" /> : <Circle className="size-6 shrink-0 text-muted-foreground" aria-label="acerto a fazer" />}
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.consultora}</p>
                  <p className="text-xs text-muted-foreground">{a.maleta} · acerto {dm(a.feito_dia ?? a.acerto)}</p>
                </div>
              </div>
              {a.feito && (
                <div className="shrink-0 text-right text-xs tabular-nums">
                  <p className="text-muted-foreground">bruto {brl(a.bruto_cents)}</p>
                  <p className="text-muted-foreground">líquido {brl(a.liquido_cents)}</p>
                  <p className="font-semibold text-success">comissão {a.comissao_cents == null ? "a definir" : brl(a.comissao_cents)}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <button type="button" onClick={() => setAnotacoes((v) => !v)} className="text-sm text-muted-foreground underline underline-offset-4">
          {anotacoes ? "Esconder anotações da montagem" : "Ver anotações da montagem (informações para o acerto e quem ficou sem maleta)"}
        </button>
        {anotacoes && <div className="mt-2 rounded-xl border border-border"><Checklist rep={rep} remessa={r.id} /></div>}
      </section>
      <p className="text-[0.7rem] text-muted-foreground">Praça {tituloPraca(d.praca ?? r.praca)} · comissão do representante = faixa do % recebido × líquido recebido no acerto. O que a cobrança recupera depois não entra.</p>
    </div>
  );
}

function Gastos({ rep, remessa, gastos }: { rep: string; remessa: string; gastos: { id: string; data: string; valor_cents: number; descricao: string; comprovante: boolean }[] }) {
  const qc = useQueryClient();
  const [novo, setNovo] = React.useState(false);
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const [data, setData] = React.useState(hoje);
  const [valor, setValor] = React.useState("");
  const [descricao, setDescricao] = React.useState("");
  const [arquivo, setArquivo] = React.useState<File | null>(null);
  const [chave, setChave] = React.useState(() => crypto.randomUUID());
  const enviar = useServerFn(repGastoComprovante);
  const ver = useServerFn(repGastoComprovanteVer);
  const recarregar = () => { void qc.invalidateQueries({ queryKey: ["rep", rep, "remessa-resultado", remessa] }); void qc.invalidateQueries({ queryKey: ["rep", rep, "painel"] }); };
  const lancar = useMutation({
    mutationFn: async () => {
      const v = Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100);
      if (!Number.isFinite(v) || v <= 0) throw new Error("Digite o valor do gasto.");
      const g = await repGastoLancar(rep, remessa, data, v, descricao, chave);
      if (arquivo) {
        const f = arquivo.type === "application/pdf"
          ? { base64: await new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = erro; r.readAsDataURL(arquivo); }), tipo: "application/pdf" }
          : await fotoReduzida(arquivo);
        await enviar({ data: { gastoId: g.id, foto: f.base64, tipo: f.tipo } });
      }
      return g;
    },
    onSuccess: (g) => {
      toast.success(g.repetido ? "Este gasto já estava lançado." : "Gasto lançado.");
      setNovo(false); setValor(""); setDescricao(""); setArquivo(null); setChave(crypto.randomUUID());
      recarregar();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const excluir = useMutation({
    mutationFn: (id: string) => repGastoExcluir(id, "excluído pelo representante"),
    onSuccess: () => { toast.success("Gasto retirado."); recarregar(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.7rem] uppercase tracking-[0.14em] text-muted-foreground">Gastos lançados</p>
        {!novo && <button type="button" onClick={() => setNovo(true)} className="rounded-full border border-border px-3 py-1.5 text-xs">Lançar gasto de viagem</button>}
      </div>
      {gastos.length === 0 && !novo && <p className="text-sm text-muted-foreground">Nenhum gasto lançado nesta remessa.</p>}
      <ul className="divide-y divide-border">
        {gastos.map((g) => (
          <li key={g.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-medium">{g.descricao}</p>
              <p className="text-xs text-muted-foreground">{dm(g.data)}{g.comprovante ? "" : " · sem comprovante"}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-semibold tabular-nums">{brl(g.valor_cents)}</span>
              {g.comprovante && (
                <button type="button" aria-label="Ver comprovante" className="grid size-9 place-items-center rounded-full border border-border"
                  onClick={() => void ver({ data: { gastoId: g.id } }).then((r) => window.open(r.url, "_blank", "noopener")).catch((e: Error) => toast.error(e.message))}>
                  <Paperclip className="size-4" /></button>
              )}
              <button type="button" aria-label="Retirar gasto" disabled={excluir.isPending} onClick={() => excluir.mutate(g.id)} className="grid size-9 place-items-center rounded-full border border-border text-muted-foreground">
                <Trash2 className="size-4" /></button>
            </div>
          </li>
        ))}
      </ul>
      {novo && (
        <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
          <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">O que foi</span>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Combustível, hotel, estacionamento…" className="h-10 w-full rounded-lg border border-border bg-background px-3" /></label>
          <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">Valor (R$)</span>
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="180,00" className="h-10 w-full rounded-lg border border-border bg-background px-3" /></label>
          <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">Data</span>
            <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" /></label>
          <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">Comprovante (foto ou PDF) — o reembolso depende dele</span>
            <input type="file" accept="image/*,application/pdf" capture="environment" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" disabled={lancar.isPending} onClick={() => lancar.mutate()} className="h-10 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {lancar.isPending ? "Lançando…" : "Lançar gasto"}</button>
            <button type="button" onClick={() => setNovo(false)} className="h-10 rounded-full border border-border px-4 text-sm">Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}
