/**
 * 0469 (Diego/Daniel, 04/12/2026) — aviso "mesma dívida duas vezes" na ficha financeira.
 * Quando o fiado antigo também nasceu como título do Asaas (mesmo vencimento), a ficha abre este aviso
 * para o financeiro decidir. O sistema nunca escolhe sozinho; tudo é feito pelas rotinas oficiais
 * (Liquidar dívida e conciliação), com motivo e registro de quem fez. Nada é apagado.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { brl, dataBR, dividaRepetida } from "@/lib/cobranca";
import { opcoesDividaRepetida, type DecisaoDivida } from "@/lib/divida-repetida";
import { decidirDividaRepetida } from "@/lib/asaas/divida-repetida.functions";

export function DividaRepetidaAviso({ partyId, onFeito }: { partyId: string; onFeito?: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["cob", "divida-repetida", partyId], queryFn: () => dividaRepetida(partyId) });
  const decidir = useServerFn(decidirDividaRepetida);
  const [aberto, setAberto] = React.useState(false);
  const [decisao, setDecisao] = React.useState<DecisaoDivida | null>(null);
  const [obs, setObs] = React.useState("");
  const jaAbriu = React.useRef(false);
  const caso = q.data ?? null;

  // o aviso abre sozinho uma vez ao entrar na ficha; depois fica na faixa, com o botão "Decidir"
  React.useEffect(() => {
    if (caso && !jaAbriu.current) { jaAbriu.current = true; setAberto(true); }
  }, [caso]);

  const m = useMutation({
    mutationFn: () => {
      if (!decisao) throw new Error("Escolha uma das opções.");
      return decidir({ data: { partyId, decisao, observacao: obs } });
    },
    onSuccess: (r) => {
      const falhas = r.liquidados.flatMap((l) => l.asaas).filter((a) => a.resultado === "falhou").length;
      const pagas = r.liquidados.flatMap((l) => l.asaas).filter((a) => a.resultado === "paga_no_asaas").length;
      const partes = [`Ela fica devendo ${brl(r.fica_devendo_cents)} nestes títulos.`];
      if (r.movido_cents > 0) partes.push(`${brl(r.movido_cents)} passaram para a fatura nova.`);
      if (pagas) partes.push(`${pagas} cobrança(s) já estava(m) paga(s) no Asaas: nada foi cancelado lá. Confira a baixa.`);
      if (falhas) partes.push(`Não consegui cancelar ${falhas} cobrança(s) no Asaas agora; o sistema tenta de novo em até 1 minuto.`);
      (falhas || pagas ? toast.warning : toast.success)("Decisão registrada.", { description: partes.join(" ") });
      for (const k of [["cob"], ["fin-title"], ["fin-titles"], ["fin-pagar-receber"], ["fin-overview"], ["asaas"], ["asaas-espelho-diferencas"]]) {
        void qc.invalidateQueries({ queryKey: k });
      }
      setAberto(false); setDecisao(null); setObs("");
      onFeito?.();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!caso) return null;
  const opcoes = opcoesDividaRepetida(caso);
  const linhas = [
    { papel: "Fiado antigo", t: caso.antigo, extra: Number(caso.antigo.pago_cents) > 0 ? `já pagou ${brl(Number(caso.antigo.pago_cents))}` : "sem pagamento" },
    { papel: "Cobrança repetida (mesmo vencimento)", t: caso.repetido, extra: "sem pagamento" },
    ...(caso.novo ? [{ papel: "Fatura nova", t: caso.novo, extra: "a vencer ou mais recente" }] : []),
  ];

  return (
    <>
      <div role="alert" data-testid="aviso-divida-repetida"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-warning/60 bg-warning/10 p-4">
        <div className="flex min-w-0 items-start gap-3">
          <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">A mesma dívida aparece duas vezes nesta ficha</p>
            <p className="text-muted-foreground">
              O fiado {caso.antigo.numero} ({brl(Number(caso.antigo.saldo_cents))} em aberto) e o título {caso.repetido.numero} ({brl(Number(caso.repetido.saldo_cents))}) vencem no mesmo dia, {dataBR(caso.antigo.vencimento)}.
              {caso.novo ? ` Há uma fatura nova de ${brl(Number(caso.novo.saldo_cents))}.` : ""} Nada muda até alguém do financeiro decidir.
            </p>
          </div>
        </div>
        <button type="button" className="admin-btn admin-btn-primary shrink-0" onClick={() => setAberto(true)}>Decidir</button>
      </div>

      <Dialog open={aberto} onOpenChange={(v) => !m.isPending && setAberto(v)}>
        <DialogContent className="admin-scope max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="dialogo-divida-repetida">
          <DialogHeader>
            <DialogTitle>A mesma dívida aparece duas vezes. O que fazer?</DialogTitle>
            <DialogDescription>
              O fiado antigo veio da planilha e a mesma cobrança foi importada do Asaas como outro título, com o mesmo vencimento. Escolha como a ficha deve ficar. Nada é apagado: fica registrado quem decidiu, quando e o motivo.
            </DialogDescription>
          </DialogHeader>

          <div className="overflow-auto rounded-[10px] border border-line-soft">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ledger-muted"><tr>{["O que é", "Título", "Vencimento", "Em aberto", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.t.title_id} className="border-t border-line-soft">
                    <td className="px-3 py-2 font-medium">{l.papel}</td>
                    <td className="px-3 py-2 font-mono">{l.t.numero ?? "—"}</td>
                    <td className="px-3 py-2">{dataBR(l.t.vencimento)}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">{brl(Number(l.t.saldo_cents))}</td>
                    <td className="px-3 py-2 text-xs text-ledger-muted">{l.extra}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div role="radiogroup" aria-label="Decisão" className="space-y-2">
            {opcoes.map((o) => (
              <button key={o.decisao} type="button" role="radio" aria-checked={decisao === o.decisao} disabled={!o.disponivel || m.isPending}
                data-testid={`opcao-${o.decisao}`}
                onClick={() => setDecisao(o.decisao)}
                className={`flex w-full items-start justify-between gap-4 rounded-[10px] border p-3 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-55 ${decisao === o.decisao ? "border-2 border-champagne bg-champagne/10" : "border-line-soft hover:bg-surface-muted"}`}>
                <span className="min-w-0">
                  <span className="block font-semibold">{o.titulo}</span>
                  <span className="block text-xs text-ledger-muted">{o.disponivel ? o.explicacao : o.porque_nao}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[11px] uppercase tracking-wide text-ledger-muted">Fica devendo</span>
                  <span className="block font-mono text-base font-semibold tabular-nums">{brl(o.fica_devendo_cents)}</span>
                </span>
              </button>
            ))}
          </div>
          {Number(caso.outros_abertos_cents) > 0 && (
            <p className="text-xs text-ledger-muted">Fora destes títulos, ela tem mais {brl(Number(caso.outros_abertos_cents))} em aberto, que não mudam.</p>
          )}

          <label className="block text-sm">
            <span className="text-xs font-medium text-ledger-muted">Observação (opcional, fica no registro)</span>
            <input className="admin-input mt-1 w-full" maxLength={120} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: confirmado com a consultora por telefone" />
          </label>
          <ul className="space-y-1 rounded-[10px] border border-line-soft p-3 text-xs text-ledger-muted">
            <li>Cobrança aberta no Asaas dos títulos que saem é cancelada na hora (se ela já pagou lá, nada é cancelado).</li>
            <li>Nenhum dinheiro é lançado em conta. O que ela já pagou continua registrado.</li>
          </ul>

          <DialogFooter>
            <button type="button" className="admin-btn" disabled={m.isPending} onClick={() => setAberto(false)}>Decidir depois</button>
            <button type="button" className="admin-btn admin-btn-primary" data-testid="btn-confirmar-divida-repetida" disabled={!decisao || m.isPending} onClick={() => m.mutate()}>
              {m.isPending ? "Aplicando…" : "Confirmar decisão"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
