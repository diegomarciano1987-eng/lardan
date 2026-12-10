/**
 * 0498 (Diego, 10/12/2026): cobrança lançada direto no Asaas, ainda sem título no Lardan, vira dívida por decisão
 * de quem gerencia contas a receber. A partir daí ela aceita abatimento e o Asaas passa a cobrar só o saldo.
 */
import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { formatBRLFromCents } from "@/components/admin/ui";
import { criarTituloDaCobranca } from "@/lib/mesa-conciliacao";

export type CobrancaSemTitulo = { id: string; external_id: string; valor_cents: number; vencimento: string | null };
const dataBR = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR");

export function CriarTituloCobrancaAsaas({ cobranca, onFechar, onFeito }: {
  cobranca: CobrancaSemTitulo | null; onFechar: () => void; onFeito: (r: { title_id: string; installment_id: string }) => void;
}) {
  const [motivo, setMotivo] = React.useState("");
  const [pedeConfirmacao, setPedeConfirmacao] = React.useState<string | null>(null);
  const [confirmo, setConfirmo] = React.useState(false);
  React.useEffect(() => { setMotivo(""); setPedeConfirmacao(null); setConfirmo(false); }, [cobranca?.id]);
  const criar = useMutation({
    mutationFn: () => criarTituloDaCobranca(cobranca!.id, motivo.trim(), confirmo),
    onSuccess: (r) => {
      toast.success("Dívida criada no Lardan e ligada à cobrança do Asaas.");
      onFeito(r);
      onFechar();
    },
    onError: (e: Error) => {
      if (e.message.includes("dívida antiga")) setPedeConfirmacao(e.message);
      else toast.error(e.message);
    },
  });
  return (
    <Dialog open={!!cobranca} onOpenChange={(v) => !v && !criar.isPending && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Criar dívida no Lardan</DialogTitle>
          <DialogDescription>
            {cobranca ? `Cobrança do Asaas de ${formatBRLFromCents(cobranca.valor_cents)}${cobranca.vencimento ? `, vence ${dataBR(cobranca.vencimento)}` : ""}. ` : ""}
            Ela passa a ser uma dívida da pessoa no Lardan, no mesmo valor e vencimento. Nenhum dinheiro é lançado. Depois de um abatimento, o Asaas troca a cobrança pelo saldo.
          </DialogDescription>
        </DialogHeader>
        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">Motivo (fica registrado)</span>
          <Textarea className="mt-1.5" rows={3} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ex.: fatura lançada no Asaas pela equipe" autoFocus data-testid="motivo-criar-divida" />
        </label>
        {pedeConfirmacao && (
          <div className="rounded-[10px] border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <p className="text-destructive">{pedeConfirmacao}</p>
            <label className="mt-2 flex items-start gap-2 font-medium">
              <Checkbox checked={confirmo} onCheckedChange={(v) => setConfirmo(v === true)} className="mt-0.5" />
              <span>Conferi: esta cobrança é uma dívida nova, não é a mesma dívida antiga.</span>
            </label>
          </div>
        )}
        <DialogFooter>
          <button type="button" className="admin-btn" disabled={criar.isPending} onClick={onFechar}>Voltar</button>
          <button type="button" data-testid="btn-confirmar-criar-divida"
            className="rounded-[10px] bg-asaas px-4 py-2 text-sm font-semibold text-asaas-foreground disabled:opacity-50"
            disabled={motivo.trim().length < 5 || criar.isPending || (!!pedeConfirmacao && !confirmo)} onClick={() => criar.mutate()}>
            {criar.isPending ? "Criando…" : "Criar dívida"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
