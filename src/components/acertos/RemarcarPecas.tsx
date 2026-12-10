/**
 * 0502 (Diego, 10/12/2026) — REMARCAR PEÇA, no fim do acerto (depois do pagamento).
 * A consultora vai receber maleta nova e fica com algumas peças da antiga: a peça não é venda, não volta para a Lardan
 * e entra na maleta nova dela como "remarcada". Sem maleta nova na hora, fica guardada e entra sozinha na próxima.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Minus, Plus, Repeat2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NomePeca } from "@/components/NomePeca";
import { acertoRemarcacaoCancelar, acertoRemarcadas, acertoRemarcar, type Remarcadas } from "@/lib/acertos";
import { brl } from "@/components/acertos/ConferidoResumo";

export function RemarcarPecas({ cycle, podeEscrever }: { cycle: string; podeEscrever: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["acertos", "remarcadas", cycle], queryFn: () => acertoRemarcadas(cycle) });
  const [aberto, setAberto] = React.useState(false);
  const [qtd, setQtd] = React.useState<Record<string, number>>({});
  const [desfazendo, setDesfazendo] = React.useState<string | null>(null);
  const [motivo, setMotivo] = React.useState("");
  const d = q.data;
  const escolhidas = Object.values(qtd).reduce((a, n) => a + n, 0);
  const atualizar = (r: Remarcadas) => {
    qc.setQueryData(["acertos", "remarcadas", cycle], r);
    void qc.invalidateQueries({ queryKey: ["maletas"] }); void qc.invalidateQueries({ queryKey: ["rep"] });
  };
  const gravar = useMutation({
    mutationFn: () => acertoRemarcar(cycle, Object.entries(qtd).filter(([, n]) => n > 0).map(([variant_id, n]) => ({ variant_id, qtd: n }))),
    onSuccess: (r) => {
      atualizar(r); setQtd({}); setAberto(false);
      const n = r.remarcadas_agora ?? 0;
      toast.success((r.entraram_na_maleta ?? 0) > 0
        ? `${n} peça(s) remarcada(s): já estão na maleta nova ${r.maleta_nova?.maleta ?? ""} e no app dela.`
        : `${n} peça(s) remarcada(s). Ficam com ela e entram sozinhas na próxima maleta.`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const desfazer = useMutation({
    mutationFn: () => acertoRemarcacaoCancelar(desfazendo ?? "", motivo.trim()),
    onSuccess: (r) => { atualizar(r); setDesfazendo(null); setMotivo(""); toast.success("Remarcação desfeita: a peça volta com a maleta."); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!d || !d.fechado) return null;
  if (d.disponiveis.length === 0 && d.remarcadas.length === 0) return null;

  return (
    <section data-testid="remarcar-pecas" className="space-y-3 rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold"><Repeat2 aria-hidden className="size-4" />Remarcar peça</p>
          <p className="text-xs text-muted-foreground">Peça que voltou e vai ficar com ela: não é venda, não volta para a Lardan e entra na maleta nova.</p>
        </div>
        {podeEscrever && d.disponiveis.length > 0 && !aberto && (
          <Button type="button" data-testid="btn-remarcar" onClick={() => setAberto(true)} className="rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground">Remarcar peças</Button>
        )}
      </div>

      {d.remarcadas.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border" data-testid="lista-remarcadas">
          {d.remarcadas.map((r) => (
            <li key={r.id} className="space-y-2 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium"><NomePeca variantId={r.variant_id} nome={`${r.produto}${r.variante && r.variante !== "Padrão" ? ` · ${r.variante}` : ""}`} /></span>
                  <span className="text-xs text-muted-foreground">
                    {r.quantidade} un · {brl(r.preco_cents)} · {r.status === "na_maleta" ? `Remarcada · na maleta ${r.maleta_destino ?? "nova"}` : "Remarcada · entra na próxima maleta dela"}
                  </span>
                </span>
                {podeEscrever && r.status === "aguardando_maleta" && desfazendo !== r.id && (
                  <Button type="button" onClick={() => { setDesfazendo(r.id); setMotivo(""); }} className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">Desfazer</Button>
                )}
              </div>
              {desfazendo === r.id && (
                <div className="flex flex-wrap gap-2">
                  <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (fica no histórico)" aria-label="Motivo para desfazer"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm" />
                  <Button type="button" onClick={() => setDesfazendo(null)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold">Voltar</Button>
                  <Button type="button" disabled={desfazer.isPending || motivo.trim().length < 5} onClick={() => desfazer.mutate()}
                    className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">{desfazer.isPending ? "Desfazendo…" : "Desfazer remarcação"}</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {aberto && (
        <div className="space-y-3 rounded-lg border-2 border-primary p-3" data-testid="remarcar-escolha">
          <p className="rounded-lg bg-muted px-3 py-2 text-xs">
            {d.maleta_nova
              ? <>Entram agora na maleta nova <strong>{d.maleta_nova.maleta}</strong>, pelo preço da etiqueta, e aparecem no app e na vitrine dela.</>
              : <>Ela ainda não tem maleta nova: as peças ficam com ela como remarcadas e entram sozinhas na próxima maleta que ficar pronta.</>}
          </p>
          <ul className="max-h-[40vh] divide-y divide-border overflow-auto rounded-lg border border-border">
            {d.disponiveis.map((p) => {
              const n = qtd[p.variant_id] ?? 0;
              return (
                <li key={p.variant_id} className={`flex items-center justify-between gap-2 px-3 py-2 ${n ? "bg-primary/5" : ""}`}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium"><NomePeca variantId={p.variant_id} nome={`${p.produto}${p.variante && p.variante !== "Padrão" ? ` · ${p.variante}` : ""}`} /></span>
                    <span className="text-xs text-muted-foreground">{brl(p.preco_cents)} · voltaram {p.disponivel}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    <Button type="button" disabled={!n} onClick={() => setQtd({ ...qtd, [p.variant_id]: n - 1 })} aria-label="Tirar uma"
                      className="grid size-8 place-items-center rounded-full border border-border disabled:opacity-30"><Minus className="size-3.5" /></Button>
                    <span className="w-6 text-center font-semibold">{n}</span>
                    <Button type="button" disabled={n >= p.disponivel} onClick={() => setQtd({ ...qtd, [p.variant_id]: n + 1 })} aria-label="Fica mais uma com ela"
                      className="grid size-8 place-items-center rounded-full border border-border disabled:opacity-30"><Plus className="size-3.5" /></Button>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => { setAberto(false); setQtd({}); }} className="rounded-lg border border-border px-4 py-2.5 font-semibold">Voltar</Button>
            <Button type="button" data-testid="btn-confirmar-remarcar" disabled={!escolhidas || gravar.isPending} onClick={() => gravar.mutate()}
              className="h-auto min-w-0 flex-1 whitespace-normal rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-50">
              {gravar.isPending ? "Remarcando…" : escolhidas ? `Remarcar ${escolhidas} peça(s): ficam com ela` : "Escolha as peças que ficam com ela"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
