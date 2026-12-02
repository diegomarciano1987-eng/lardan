/**
 * 0444 — Módulo ACERTOS: a lista de acertos (por remessa e por consultora) e a tela do acerto.
 * Usado pela equipe (botão ACERTOS em Remessas, na remessa e na consultora) e pelo representante (aba Acertos).
 * O banco filtra: representante vê só a carteira dele.
 */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ScanBarcode, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SITUACAO_ACERTO, acertosLista, type AcertoLinha, type SituacaoAcerto } from "@/lib/acertos";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { AcertoTela } from "@/components/acertos/AcertoTela";
import { brl, dataBR } from "@/components/acertos/ConferidoResumo";

const FILTROS: [string, string][] = [["abertos", "Em aberto"], ["a_fazer", "A fazer"], ["conferido", "Conferidos"], ["a_receber", "A receber"],
  ["a_conferir", "Falta conferir"], ["pendencia", "Pendência"], ["encerrado", "Encerrados"], ["", "Todos"]];
const COR: Record<SituacaoAcerto, string> = {
  a_fazer: "bg-muted text-foreground", lancando: "bg-asaas/10 text-asaas", conferido: "bg-primary/10 text-primary",
  a_receber: "bg-warning/15 text-warning", a_conferir: "bg-primary/10 text-primary", pendencia: "bg-destructive/10 text-destructive",
  encerrado: "bg-success/10 text-success",
};

export function ListaAcertos({ remessa, consultora, rep, abrirDireto }: { remessa?: string | null | undefined; consultora?: string | null | undefined; rep?: string | null | undefined; abrirDireto?: string | null | undefined }) {
  const [busca, setBusca] = React.useState("");
  const [situacao, setSituacao] = React.useState("abertos");
  const [aberto, setAberto] = React.useState<string | null>(abrirDireto ?? null);
  const q = useQuery({
    queryKey: ["acertos", "lista", remessa ?? null, consultora ?? null, rep ?? null, busca, situacao],
    queryFn: () => acertosLista({ remessa, consultora, rep, busca, situacao }),
  });
  const lista = q.data ?? [];
  const vencidos = lista.filter((l) => l.vencido).length;
  const aReceber = lista.reduce((s, l) => s + Number(l.saldo_cents ?? 0), 0);

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-[12rem] flex-1 items-center gap-2 rounded-lg border border-border px-3">
          <Search aria-hidden className="size-4 text-muted-foreground" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, código da consultora ou maleta" className="h-10 min-w-0 flex-1 bg-transparent outline-none" />
        </label>
        <SmartSelect value={situacao} onChange={setSituacao} options={FILTROS.map(([value, label]) => ({ value, label }))} />
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-muted px-3 py-1">{lista.length} acerto(s)</span>
        {vencidos > 0 && <span className="flex items-center gap-1 rounded-full bg-destructive/10 px-3 py-1 font-semibold text-destructive"><AlertTriangle className="size-3.5" /> {vencidos} vencido(s)</span>}
        {aReceber > 0 && <span className="rounded-full bg-warning/15 px-3 py-1 font-semibold text-warning">A receber {brl(aReceber)}</span>}
      </div>
      {q.error && <p className="text-destructive">{(q.error as Error).message}</p>}
      {q.isLoading && <p className="text-muted-foreground">Carregando…</p>}
      {!q.isLoading && lista.length === 0 && <p className="rounded-lg bg-muted px-4 py-3 text-muted-foreground">Nenhum acerto com este filtro.</p>}
      <ul className="divide-y divide-border rounded-lg border border-border">
        {lista.map((l: AcertoLinha) => (
          <li key={l.cycle_id} className={`flex flex-wrap items-center justify-between gap-3 px-3 py-3 ${l.vencido ? "bg-destructive/5" : ""}`}>
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate font-medium">{l.consultora}</p>
              <p className="text-xs text-muted-foreground">
                {l.n_maletas > 1 ? `${l.n_maletas} maletas (${l.maletas.join(" + ")})` : `Maleta ${l.maletas[0]}`}
                {l.remessa ? ` · remessa ${l.remessa}` : ""} · {l.pecas} peças · {brl(l.valor_cents)}{l.representante ? ` · rep. ${l.representante}` : ""}
              </p>
              <p className={`text-xs ${l.vencido ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                {l.acerto_em ? (l.vencido ? `Acerto venceu em ${dataBR(l.acerto_em)}` : `Acerto em ${dataBR(l.acerto_em)}${l.dias != null && l.dias >= 0 ? ` · faltam ${l.dias} dia(s)` : ""}`) : "Sem data de acerto"}
                {l.origem === "campo" ? " · feito em campo" : l.origem === "balcao" ? " · feito na Lardan" : ""}
              </p>
              {l.pendencia && <p className="text-xs text-destructive">{l.pendencia}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${COR[l.situacao]}`}>{SITUACAO_ACERTO[l.situacao]}</span>
              {l.saldo_cents != null && l.saldo_cents > 0 && <span className="text-xs font-semibold tabular-nums">{brl(l.saldo_cents)}</span>}
              <Button type="button" onClick={() => setAberto(l.cycle_id)} className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                <ScanBarcode className="size-3.5" /> {["a_fazer", "lancando", "conferido"].includes(l.situacao) ? "Fazer acerto" : l.situacao === "a_receber" ? "Receber" : "Ver"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <AcertoTela cycle={aberto} onClose={() => setAberto(null)} />
    </div>
  );
}

/** Botão ACERTOS que abre o módulo (com filtro opcional de remessa ou consultora). */
export function BotaoAcertos({ remessa, consultora, rotulo = "ACERTOS", className }: { remessa?: string | null | undefined; consultora?: string | null | undefined; rotulo?: string | undefined; className?: string | undefined }) {
  const [aberto, setAberto] = React.useState(false);
  return (
    <>
      <Button type="button" onClick={() => setAberto(true)}
        className={className ?? "inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold tracking-wide text-primary-foreground"}>
        <ScanBarcode aria-hidden className="size-4" /> {rotulo}
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[94dvh] w-[calc(100%-1rem)] max-w-3xl min-w-0 grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle>Acertos</DialogTitle>
            <DialogDescription>Bipe o que voltou, confira vendido, comissão e vendas pelo app no Asaas, feche e receba.</DialogDescription>
          </DialogHeader>
          {aberto && <ListaAcertos remessa={remessa} consultora={consultora} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
