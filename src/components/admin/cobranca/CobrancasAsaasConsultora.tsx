/**
 * 0459 (Daniel, 03/12/2026): cobranças da consultora no Asaas, direto na ficha financeira dela.
 * Mostra também as que ainda não têm título no Lardan. "Cancelar no Asaas" usa a rotina oficial:
 * confere no Asaas antes (paga nunca é excluída), registra o motivo e não dá baixa em nada.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { cobrancasAsaasDaPessoa, brl, dataBR, hojeSP, type CobrancaAsaasPessoa } from "@/lib/cobranca";
import { cancelarCobrancaAsaas } from "@/lib/asaas/cancelar-cobranca.functions";
import { useCapabilities } from "@/lib/capabilities";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { CriarTituloCobrancaAsaas, type CobrancaSemTitulo } from "@/components/admin/financeiro/CriarTituloCobrancaAsaas";

const SITUACAO: Record<string, string> = {
  PENDING: "Aguardando pagamento", OVERDUE: "Vencida", RECEIVED: "Recebida", CONFIRMED: "Confirmada",
  RECEIVED_IN_CASH: "Recebida em dinheiro", REFUNDED: "Estornada", REFUND_REQUESTED: "Estorno pedido",
  DUNNING_REQUESTED: "Em negativação", CHARGEBACK_REQUESTED: "Contestação no cartão",
};
const FORMA: Record<string, string> = { PIX: "Pix", BOLETO: "Boleto", CREDIT_CARD: "Cartão", UNDEFINED: "Link de pagamento" };

export const chaveCobrancasAsaas = (partyId: string) => ["cob", "cobrancas-asaas", partyId] as const;
export const useCobrancasAsaas = (partyId: string) =>
  useQuery({ queryKey: chaveCobrancasAsaas(partyId), queryFn: () => cobrancasAsaasDaPessoa(partyId) });

/**
 * 0498: as cobranças do Asaas ficam dentro de "Débitos e fiados". `somente="sem_titulo"` mostra só as que estão
 * em aberto e ainda não viraram dívida no Lardan (com o botão para criar a dívida); sem a prop, o histórico inteiro.
 */
export function CobrancasAsaasConsultora({ partyId, leitura, onAbrirTitulo, somente }: {
  partyId: string; leitura: boolean; onAbrirTitulo: (id: string, parcela: string | null) => void; somente?: "sem_titulo";
}) {
  const qc = useQueryClient();
  const q = useCobrancasAsaas(partyId);
  const caps = useCapabilities();
  const podeCancelar = !leitura && caps.includes("finance.receivable.manage");
  const cancelarFn = useServerFn(cancelarCobrancaAsaas);
  const [cancelando, setCancelando] = React.useState<CobrancaAsaasPessoa | null>(null);
  const [motivo, setMotivo] = React.useState("");
  const [criando, setCriando] = React.useState<CobrancaSemTitulo | null>(null);
  const hoje = hojeSP();

  const cancelar = useMutation({
    mutationFn: () => cancelarFn({ data: { chargeId: cancelando!.id, motivo } }),
    onSuccess: (r) => {
      if (r.resultado === "cancelada" || r.resultado === "ja_excluida") {
        toast.success("Cobrança cancelada no Asaas. Nenhuma baixa foi feita: a dívida continua como estava no Lardan.");
        setCancelando(null);
        setMotivo("");
      } else if (r.resultado === "paga_no_asaas") {
        toast.error("Não cancelado: esta cobrança já foi paga no Asaas.");
        setCancelando(null);
      } else toast.error(`Não foi possível cancelar no Asaas agora. ${r.erro ?? ""} Tente de novo em instantes.`);
      void qc.invalidateQueries({ queryKey: chaveCobrancasAsaas(partyId) });
      void qc.invalidateQueries({ queryKey: ["cob", "cockpit-fin", partyId] });
      void qc.invalidateQueries({ queryKey: ["asaas"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <p className="p-5 text-sm text-muted-foreground">Carregando as cobranças do Asaas…</p>;
  if (q.error) return <p className="p-5 text-sm text-destructive">{(q.error as Error).message}</p>;
  const todas = q.data ?? [];
  const abertas = todas.filter((c) => c.aberta);
  const semTitulo = abertas.filter((c) => !c.title_id);
  const itens = somente === "sem_titulo" ? semTitulo : todas;
  if (!itens.length) return somente ? null : <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Sem cobranças no Asaas para esta pessoa.</p>;

  return (
    <div className="space-y-3">
      {somente === "sem_titulo" ? (
        <p className="text-sm">
          <b className="text-asaas">Cobranças no Asaas que ainda não são dívida no Lardan: {semTitulo.length} · {brl(semTitulo.reduce((s, c) => s + Number(c.valor_cents), 0))}</b>
          <span className="block text-xs text-muted-foreground">Foram lançadas direto no Asaas. Para abater um pagamento recebido por fora, crie a dívida: o Asaas passa a cobrar só o saldo.</span>
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {abertas.length} em aberto no Asaas, somando <b>{brl(abertas.reduce((s, c) => s + Number(c.valor_cents), 0))}</b>
          {semTitulo.length > 0 && <> · <b className="text-destructive">{semTitulo.length} sem título no Lardan ({brl(semTitulo.reduce((s, c) => s + Number(c.valor_cents), 0))})</b></>}
          . Cancelar aqui exclui só a cobrança no Asaas: não dá baixa e não mexe na dívida.
        </p>
      )}
      <div className="overflow-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>{["Vencimento", "Valor", "Situação no Asaas", "Forma", "Título no Lardan", "Fatura", "Ações"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {itens.map((c) => (
              <tr key={c.id} className="border-t border-border" data-testid="linha-cobranca-asaas">
                <td className={`px-4 py-3 ${c.aberta && c.vencimento && c.vencimento < hoje ? "text-destructive" : ""}`}>{c.vencimento ? dataBR(c.vencimento) : "—"}</td>
                <td className="px-4 py-3 font-mono tabular-nums">{brl(Number(c.valor_cents))}</td>
                <td className="px-4 py-3">{SITUACAO[c.status ?? ""] ?? c.status ?? "—"}{c.pago_em ? <span className="block text-xs text-muted-foreground">em {dataBR(c.pago_em)}</span> : null}{c.acordo ? <span className="block text-xs text-muted-foreground">Cobrança de acordo</span> : null}</td>
                <td className="px-4 py-3">{FORMA[c.forma ?? ""] ?? c.forma ?? "—"}</td>
                <td className="px-4 py-3">
                  {c.title_id ? (
                    leitura ? (c.titulo ?? "—") : (
                      <button type="button" onClick={() => onAbrirTitulo(c.title_id!, c.installment_id)} title="Abrir a ficha do título"
                        className="font-mono font-semibold text-primary underline-offset-2 hover:underline">{c.titulo ?? "Abrir título"}</button>
                    )
                  ) : c.aberta ? <span className="font-medium text-destructive">Sem título no Lardan</span> : "—"}
                  {c.titulo_status === "cancelado" ? <span className="block text-xs text-muted-foreground">Título cancelado</span> : null}
                </td>
                <td className="px-4 py-3">
                  {c.invoice_url ? <a href={c.invoice_url} target="_blank" rel="noreferrer" className="font-semibold text-asaas underline-offset-2 hover:underline">Abrir fatura</a> : "—"}
                  <span className="block font-mono text-[11px] text-muted-foreground">{c.external_id}</span>
                </td>
                <td className="px-4 py-3">
                  {c.aberta && podeCancelar && !c.acordo && !c.title_id ? (
                    <button type="button" data-testid="btn-criar-divida-asaas"
                      className="mb-1 mr-1 rounded-[8px] bg-asaas px-2.5 py-1 text-xs font-semibold text-asaas-foreground hover:opacity-90"
                      onClick={() => setCriando({ id: c.id, external_id: c.external_id, valor_cents: Number(c.valor_cents), vencimento: c.vencimento })}>
                      Criar dívida no Lardan
                    </button>
                  ) : null}
                  {c.aberta && podeCancelar && !c.acordo ? (
                    <button type="button" data-testid="btn-cancelar-asaas-ficha"
                      className="rounded-[8px] border border-asaas px-2.5 py-1 text-xs font-semibold text-asaas hover:bg-asaas/10"
                      onClick={() => { setMotivo(""); setCancelando(c); }}>
                      Cancelar no Asaas
                    </button>
                  ) : c.aberta && c.acordo ? <span className="text-xs text-muted-foreground">Cancele pelo acordo</span> : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!cancelando} onOpenChange={(v) => !v && !cancelar.isPending && setCancelando(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar cobrança no Asaas</DialogTitle>
            <DialogDescription>
              {cancelando ? `${brl(Number(cancelando.valor_cents))}${cancelando.vencimento ? ` · vence ${dataBR(cancelando.vencimento)}` : ""}. ` : ""}
              A cobrança é excluída no Asaas, sem nenhuma baixa: a dívida fica como está no Lardan. Antes de excluir, o sistema confere no Asaas: se ela já pagou, nada é cancelado.
            </DialogDescription>
          </DialogHeader>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Motivo (fica registrado)</span>
            <Textarea className="mt-1.5" rows={3} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: fatura repetida, a certa é a de 10/12" autoFocus />
          </label>
          <DialogFooter>
            <button type="button" className="admin-btn" disabled={cancelar.isPending} onClick={() => setCancelando(null)}>Voltar</button>
            <button type="button" data-testid="btn-confirmar-cancelar-asaas"
              className="rounded-[10px] border border-destructive bg-destructive/10 px-4 py-2 text-sm font-semibold text-destructive hover:bg-destructive/20 disabled:opacity-50"
              disabled={motivo.trim().length < 5 || cancelar.isPending} onClick={() => cancelar.mutate()}>
              {cancelar.isPending ? "Conferindo no Asaas…" : "Cancelar cobrança"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CriarTituloCobrancaAsaas cobranca={criando} onFechar={() => setCriando(null)} onFeito={() => {
        void qc.invalidateQueries({ queryKey: chaveCobrancasAsaas(partyId) });
        void qc.invalidateQueries({ queryKey: ["cob", "cockpit-fin", partyId] });
      }} />
    </div>
  );
}
