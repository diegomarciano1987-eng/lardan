/**
 * 0501 (Diego, 10/12/2026): situação do processo judicial na ficha de cobrança. A trava "cliente judicial" só vale com
 * acordo judicial vigente ou dívida que já existia no encaminhamento; aqui a equipe encerra (quitado/encerrado) ou reabre.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Gavel } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { brl, dataBR, encerrarProcessoJudicial, reabrirProcessoJudicial, situacaoJudicial } from "@/lib/cobranca";

export function ProcessoJudicialSituacao({ partyId, leitura }: { partyId: string; leitura: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["cob", "jud-situacao", partyId], queryFn: () => situacaoJudicial(partyId) });
  const [acao, setAcao] = React.useState<"encerrar" | "reabrir" | null>(null);
  const [tipo, setTipo] = React.useState<"quitado" | "encerrado">("quitado");
  const [motivo, setMotivo] = React.useState("");
  const gravar = useMutation({
    mutationFn: () => (acao === "reabrir" ? reabrirProcessoJudicial(partyId, motivo.trim()) : encerrarProcessoJudicial(partyId, tipo, motivo.trim())),
    onSuccess: () => {
      toast.success(acao === "reabrir" ? "Processo reaberto." : tipo === "quitado" ? "Processo marcado como quitado." : "Processo encerrado.");
      setAcao(null); setMotivo("");
      void qc.invalidateQueries({ queryKey: ["cob"] }); void qc.invalidateQueries({ queryKey: ["mesa-dividas-pessoa"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const s = q.data;
  if (!s?.tem_processo) return null;
  const numeros = s.processos.length ? s.processos.join(", ") : "sem número informado";

  return (
    <section data-testid="processo-judicial-situacao" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bronze/50 bg-bronze/10 px-5 py-3 text-sm text-ledger-text">
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-semibold"><Gavel aria-hidden className="size-4 text-bronze" />Processo judicial: {numeros}</p>
        <p className="mt-0.5 text-ledger-muted">
          {s.encerrado
            ? `${s.encerrado_tipo === "quitado" ? "Quitado" : "Encerrado"}${s.encerrado_em ? ` em ${dataBR(s.encerrado_em.slice(0, 10))}` : ""}${s.encerrado_por ? ` por ${s.encerrado_por}` : ""}${s.encerrado_motivo ? ` · ${s.encerrado_motivo}` : ""}. Cobranças comuns seguem o caminho normal.`
            : s.acordo_vigente
              ? "Há acordo judicial vigente: recebimentos e cobranças desta pessoa passam pelo Judicial."
              : s.divida_judicial_cents > 0
                ? `Dívida judicial em aberto de ${brl(s.divida_judicial_cents)}: recebimentos e cobranças desta pessoa passam pelo Judicial.`
                : "Sem acordo e sem dívida judicial em aberto: cobranças comuns do Asaas seguem o caminho normal."}
        </p>
      </div>
      {!leitura && (s.encerrado
        ? <button type="button" data-testid="btn-reabrir-processo" onClick={() => { setAcao("reabrir"); setMotivo(""); }} className="h-10 rounded-lg border border-line px-4 text-sm font-semibold">Reabrir processo</button>
        : <button type="button" data-testid="btn-encerrar-processo" onClick={() => { setAcao("encerrar"); setMotivo(""); }} className="h-10 rounded-lg border border-bronze bg-surface px-4 text-sm font-semibold text-bronze">Encerrar processo</button>)}

      <Dialog open={acao !== null} onOpenChange={(v) => { if (!v) setAcao(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{acao === "reabrir" ? "Reabrir o processo judicial" : "Encerrar o processo judicial"}</DialogTitle>
            <DialogDescription>
              {acao === "reabrir"
                ? "A pessoa volta a ser tratada como cliente judicial quando houver acordo ou dívida judicial em aberto."
                : "Depois de encerrado, o processo deixa de travar cobranças e baixas comuns desta pessoa. Nenhuma dívida é baixada ou cancelada por aqui."}
            </DialogDescription>
          </DialogHeader>
          {acao === "encerrar" && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Como o processo terminou">
              {([["quitado", "Quitado", "A dívida do processo foi paga"], ["encerrado", "Encerrado", "Arquivado, extinto ou desistência"]] as const).map(([k, r, d]) => (
                <button key={k} type="button" role="radio" aria-checked={tipo === k} onClick={() => setTipo(k)}
                  className={`rounded-lg border p-3 text-left text-sm ${tipo === k ? "border-bronze bg-bronze/10" : "border-line"}`}>
                  <span className="block font-semibold">{r}</span><span className="block text-xs text-ledger-muted">{d}</span>
                </button>
              ))}
            </div>
          )}
          {acao === "encerrar" && s.divida_judicial_cents > 0 && (
            <p className="rounded-lg border border-warning/60 bg-surface-muted p-3 text-xs">Ainda há {brl(s.divida_judicial_cents)} de dívida do processo em aberto no Lardan. Ela continua em aberto e passa a ser cobrada como dívida comum.</p>
          )}
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold text-ledger-muted">Motivo (fica no histórico)</span>
            <textarea data-testid="motivo-processo" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} className="w-full rounded-lg border border-line bg-background p-3 text-sm" />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="h-10 px-4 text-sm" onClick={() => setAcao(null)}>Cancelar</button>
            <button type="button" data-testid="btn-confirmar-processo" disabled={gravar.isPending || motivo.trim().length < 5} onClick={() => gravar.mutate()}
              className="h-10 rounded-lg bg-bronze px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {gravar.isPending ? "Gravando…" : acao === "reabrir" ? "Reabrir" : "Encerrar processo"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
