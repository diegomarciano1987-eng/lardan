/**
 * 0530 (Diego, 11/12/2026) — Boletos em aberto da cliente dentro do acerto.
 * Mostra valor, multa e juros até hoje, vencimento e total atualizado; cada boleto tem uma caixa de seleção.
 * Nada marcado = paga só o acerto (os boletos seguem como estão). Marcados = um valor só: o que ela paga agora em dinheiro
 * e, se sobrar, UMA cobrança nova (Pix agora ou fatura com data). Os boletos marcados são cancelados no Asaas na hora.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, ExternalLink, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/premium/DateField";
import { acertoBoletosLer, PIX_PRAZO_MAX_DIAS, type BoletosAcerto as Dados } from "@/lib/acertos";
import { acertoPagarJunto } from "@/lib/acertos-juntos.functions";
import type { ResultadoJunto } from "@/lib/acertos-juntos.server";
import { imprimirRecibo } from "@/lib/recibo-representante";
import type { Recibo } from "@/lib/representante";
import { brl, dataBR } from "@/components/acertos/ConferidoResumo";

const reais = (s: string) => Math.round(Number(s.replace(/\./g, "").replace(",", ".")) * 100);
const emReais = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const somaDias = (base: string, n: number) => { const d = new Date(`${base}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const SITUACAO: Record<string, string> = { PENDING: "aguardando pagamento", OVERDUE: "vencida", RECEIVED: "paga", CONFIRMED: "paga", DELETED: "cancelada", preparada: "sendo gerada", criada: "aguardando pagamento" };
export const chaveBoletos = (cycle: string | null) => ["acertos", "boletos", cycle] as const;

/** `resumo`: só a lista e os totais (etapa 2, antes de fechar). Sem `resumo`: seleção e pagamento (etapa 3). */
export function BoletosAcerto({ cycle, resumo = false, acertoCents, onMudou }: { cycle: string; resumo?: boolean; acertoCents?: number; onMudou?: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: chaveBoletos(cycle), queryFn: () => acertoBoletosLer(cycle) });
  const pagar = useServerFn(acertoPagarJunto);
  const [marcados, setMarcados] = React.useState<string[]>([]);
  const [agora, setAgora] = React.useState("");
  const [forma, setForma] = React.useState<"PIX" | "BOLETO">("BOLETO");
  const [prazo, setPrazo] = React.useState("");
  const [confirmar, setConfirmar] = React.useState(false);
  const [feito, setFeito] = React.useState<ResultadoJunto | null>(null);
  const chave = React.useRef(crypto.randomUUID());
  React.useEffect(() => { setMarcados([]); setAgora(""); setPrazo(""); setConfirmar(false); setFeito(null); chave.current = crypto.randomUUID(); }, [cycle]);

  const d: Dados | undefined = q.data;
  const boletos = d?.boletos ?? [];
  const sel = boletos.filter((b) => marcados.includes(b.installment_id));
  const acerto = resumo && acertoCents != null ? Math.max(acertoCents, 0) : Number(d?.acerto.disponivel_cents ?? 0);
  const principal = sel.reduce((t, b) => t + Number(b.saldo_cents), 0);
  const encargos = sel.reduce((t, b) => t + Number(b.multa_cents) + Number(b.juros_cents), 0);
  const total = acerto + principal + encargos;
  const tudo = acerto + boletos.reduce((t, b) => t + Number(b.total_cents), 0);
  const recebe = Math.max(reais(agora || "0") || 0, 0);
  const restante = total - recebe;
  const erroPrazo = !d || forma !== "BOLETO" || restante <= 0 ? null : !prazo ? "Escolha a data da fatura." : prazo <= d.hoje ? "Escolha uma data depois de hoje."
    : prazo > somaDias(d.hoje, PIX_PRAZO_MAX_DIAS) ? `A data pode ser no máximo ${PIX_PRAZO_MAX_DIAS} dias à frente.` : null;
  const erro = recebe > total ? `O valor passa do total (${brl(total)}).` : restante > 0 && restante < 500 ? "O restante fica abaixo de R$ 5,00, o mínimo do Asaas: receba tudo agora." : erroPrazo;

  const enviar = useMutation({
    mutationFn: () => pagar({ data: { cycle, installments: marcados, dinheiroCents: recebe, forma: restante > 0 ? forma : null, vencimento: restante > 0 && forma === "BOLETO" ? prazo : null, chave: chave.current } }),
    onSuccess: (r) => {
      chave.current = crypto.randomUUID();
      setFeito(r); setMarcados([]); setAgora(""); setPrazo(""); setConfirmar(false);
      toast.success(r.restanteCents > 0 ? `Lançado. ${r.forma === "PIX" ? "Pix" : "Fatura"} de ${brl(r.restanteCents)} gerad${r.forma === "PIX" ? "o" : "a"} com o restante.` : `Recebido ${brl(r.dinheiroCents)}: acerto e boletos marcados quitados.`);
      if (r.canceladas > 0) toast.info(`${r.canceladas} boleto(s) antigo(s) cancelado(s) no Asaas.`);
      if (r.recibo) imprimirRecibo(r.recibo as unknown as Recibo);
      void qc.invalidateQueries({ queryKey: ["acertos"] }); void qc.invalidateQueries({ queryKey: ["rep"] }); onMudou?.();
    },
    onError: (e: Error) => { setConfirmar(false); toast.error(e.message); void q.refetch(); },
  });
  const copiar = (t: string) => { void navigator.clipboard?.writeText(t).then(() => toast.success("Copiado.")); };

  if (!d || (boletos.length === 0 && d.juntos.length === 0)) return null;
  const podeJuntar = !resumo && d.pode_escrever && d.fechado && !d.finalizado && !d.junto_aberto;
  const alternar = (id: string) => { setConfirmar(false); setFeito(null); setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id])); };

  return (
    <section data-testid="acerto-boletos" className="space-y-3 rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="flex items-center gap-2 font-semibold"><ReceiptText aria-hidden className="size-4" />Boletos em aberto dela</p>
        {boletos.length > 0 && <p className="text-xs text-muted-foreground">Multa {String(d.config.multa_pct).replace(".", ",")}% + juros {String(d.config.juros_mes_pct).replace(".", ",")}% ao mês, calculados até hoje</p>}
      </div>

      {boletos.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border" data-testid="acerto-boletos-lista">
          {boletos.map((b) => {
            const marcado = marcados.includes(b.installment_id);
            const enc = Number(b.multa_cents) + Number(b.juros_cents);
            return (
              <li key={b.installment_id} className={`px-3 py-2.5 ${marcado ? "bg-primary/5" : ""}`}>
                <label className={`grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 ${podeJuntar && !b.bloqueio ? "cursor-pointer" : ""}`}>
                  {podeJuntar ? (
                    <input type="checkbox" data-testid="acerto-boleto-marcar" className="mt-1 size-5" checked={marcado} disabled={!!b.bloqueio || enviar.isPending} onChange={() => alternar(b.installment_id)}
                      aria-label={`Pagar agora o boleto de ${brl(b.total_cents)} com vencimento em ${dataBR(b.vencimento)}`} />
                  ) : <span aria-hidden className="mt-1.5 size-2 rounded-full bg-muted-foreground/50" />}
                  <span className="min-w-0 space-y-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-medium">Vencimento {dataBR(b.vencimento)}
                        {b.dias_atraso > 0 ? <span className="ml-2 text-xs font-normal text-destructive">{b.dias_atraso} dia(s) de atraso</span> : <span className="ml-2 text-xs font-normal text-muted-foreground">a vencer</span>}</span>
                      <strong className="tabular-nums">{brl(b.total_cents)}</strong>
                    </span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      Valor original {brl(b.saldo_cents)} · juros e multa até hoje {brl(enc)} · total atualizado {brl(b.total_cents)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{[b.numero ? `nº ${b.numero}` : null, b.descricao, b.boleto_asaas ? "boleto aberto no Asaas" : null].filter(Boolean).join(" · ")}</span>
                    {b.bloqueio && <span className="block text-xs text-warning">{b.bloqueio}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {boletos.length > 0 && (
        <dl className="space-y-1 rounded-lg bg-muted px-3 py-2.5 tabular-nums" data-testid="acerto-boletos-resumo">
          <div className="flex justify-between gap-3"><dt>Acerto atual</dt><dd>{brl(acerto)}</dd></div>
          {!resumo && sel.length > 0 && <>
            <div className="flex justify-between gap-3"><dt>Boletos marcados ({sel.length})</dt><dd>{brl(principal)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Juros e multa</dt><dd>{brl(encargos)}</dd></div>
            <div className="flex justify-between gap-3 border-t border-border pt-1 text-base font-bold"><dt>Total a pagar agora</dt><dd data-testid="acerto-junto-total">{brl(total)}</dd></div>
          </>}
          <div className={`flex justify-between gap-3 ${resumo || sel.length === 0 ? "border-t border-border pt-1 font-bold" : "text-xs text-muted-foreground"}`}>
            <dt>Total em aberto dela (acerto + boletos + juros)</dt><dd data-testid="acerto-total-aberto">{brl(tudo)}</dd></div>
        </dl>
      )}

      {podeJuntar && sel.length > 0 && (
        <div className="space-y-3 rounded-lg border-2 border-primary p-3" data-testid="acerto-junto-form">
          <label className="block"><span className="text-xs text-muted-foreground">Quanto ela paga agora, em dinheiro (R$)</span>
            <input inputMode="decimal" placeholder="0,00" data-testid="acerto-junto-agora" value={agora} onChange={(e) => { setAgora(e.target.value); setConfirmar(false); }}
              className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 tabular-nums" /></label>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => { setAgora(emReais(total)); setConfirmar(false); }} className="h-auto whitespace-normal rounded-lg px-3 py-2 text-xs">Paga tudo agora: {brl(total)}</Button>
            <Button type="button" variant="outline" onClick={() => { setAgora(""); setConfirmar(false); }} className="h-auto whitespace-normal rounded-lg px-3 py-2 text-xs">Nada em dinheiro agora</Button>
          </div>
          {restante > 0 && recebe <= total && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Restante de <strong className="text-foreground tabular-nums">{brl(restante)}</strong> em uma cobrança só:</p>
              <div role="radiogroup" aria-label="Como ela paga o restante" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {([["BOLETO", "Nova fatura com data"], ["PIX", "Pix agora"]] as const).map(([k, rot]) => (
                  <Button key={k} type="button" role="radio" aria-checked={forma === k} variant={forma === k ? "default" : "ghost"} onClick={() => { setForma(k); setConfirmar(false); }}
                    className={`h-auto whitespace-normal rounded-lg px-2 py-2.5 text-xs font-semibold ${forma === k ? "shadow" : "text-muted-foreground"}`}>{rot}</Button>
                ))}
              </div>
              {forma === "BOLETO" && (
                <label className="block"><span className="text-xs text-muted-foreground">Vencimento da nova fatura (no máximo {PIX_PRAZO_MAX_DIAS} dias)</span>
                  <DateField value={prazo ? new Date(`${prazo}T12:00:00`) : undefined} onChange={(v) => { setPrazo(v ? iso(v) : ""); setConfirmar(false); }} /></label>
              )}
            </div>
          )}
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          {sel.some((b) => b.boleto_asaas) && <p className="rounded-lg bg-warning/15 px-3 py-2 text-xs text-warning">Os boletos marcados que estão abertos no Asaas são cancelados lá agora.</p>}
          {!confirmar ? (
            <Button type="button" data-testid="btn-junto" disabled={!!erro || enviar.isPending} onClick={() => setConfirmar(true)}
              className="h-auto w-full whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">
              {restante <= 0 ? `Receber ${brl(total)} agora` : recebe > 0 ? `Receber ${brl(recebe)} agora e gerar ${forma === "PIX" ? "Pix" : "fatura"} de ${brl(restante)}` : `Gerar ${forma === "PIX" ? "Pix" : "fatura"} de ${brl(restante)}`}
            </Button>
          ) : (
            <div role="alertdialog" aria-label="Confirmar pagamento conjunto" data-testid="acerto-junto-confirmar" className="space-y-2 rounded-lg bg-muted p-3">
              <p className="font-semibold">Confirmar: acerto + {sel.length} boleto(s) = {brl(total)}.
                {recebe > 0 ? ` Recebido agora em dinheiro: ${brl(recebe)}.` : ""}
                {restante > 0 ? ` ${forma === "PIX" ? "Pix" : `Nova fatura para ${dataBR(prazo)}`}: ${brl(restante)}.` : ""}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" data-testid="btn-junto-confirmar" disabled={enviar.isPending} onClick={() => enviar.mutate()} className="h-auto whitespace-normal rounded-lg bg-primary px-3 py-3 font-semibold text-primary-foreground disabled:opacity-50">{enviar.isPending ? "Lançando…" : "Confirmar"}</Button>
                <Button type="button" variant="outline" disabled={enviar.isPending} onClick={() => setConfirmar(false)} className="h-auto whitespace-normal rounded-lg px-3 py-3 font-semibold">Voltar</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {feito && (feito.url || feito.qr || feito.avisoCobranca) && (
        <div className="space-y-2 rounded-lg border border-border p-3 text-center" data-testid="acerto-junto-link">
          {feito.avisoCobranca && <p role="status" className="text-xs text-warning">{feito.avisoCobranca}</p>}
          {feito.qr && <img src={feito.qr} alt="QR Code do Pix" className="mx-auto size-48" />}
          {feito.copia && <Button type="button" variant="outline" onClick={() => copiar(feito.copia ?? "")} className="w-full rounded-lg px-3 py-2 text-xs"><Copy className="size-3.5" /> Copiar Pix copia e cola</Button>}
          {feito.url && (
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => copiar(feito.url ?? "")} className="rounded-lg px-3 py-2 text-xs"><Copy className="size-3.5" /> Copiar link</Button>
              <a href={feito.url} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1 rounded-lg border border-border px-3 py-2 text-xs"><ExternalLink className="size-3.5" /> Abrir</a>
            </div>
          )}
        </div>
      )}

      {!resumo && d.juntos.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-border px-3 py-2 text-xs" data-testid="acerto-juntos">
          {d.juntos.map((j) => (
            <li key={j.id} className="space-y-0.5">
              <div className="flex justify-between gap-2 font-semibold"><span>Pago junto em {new Date(j.em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}{j.por ? ` · ${j.por}` : ""}</span><span className="tabular-nums">{brl(j.total_cents)}</span></div>
              <p className="text-muted-foreground">Acerto {brl(j.acerto_cents)} + boletos {brl(j.principal_cents)} + juros e multa {brl(j.encargos_cents)}
                {j.dinheiro_cents > 0 ? ` · recebido em dinheiro ${brl(j.dinheiro_cents)}` : ""}{j.canceladas > 0 ? ` · ${j.canceladas} boleto(s) cancelado(s) no Asaas` : ""}</p>
              {j.restante_cents > 0 && (
                <p className="text-muted-foreground">{j.forma === "PIX" ? "Pix" : "Nova fatura"} de {brl(j.restante_cents)}{j.forma === "BOLETO" && j.vencimento ? ` · vence ${dataBR(j.vencimento)}` : ""}
                  {j.cobranca?.situacao ? ` · ${SITUACAO[j.cobranca.situacao] ?? j.cobranca.situacao}` : ""}
                  {j.cobranca?.link && j.aberto && <> · <a href={j.cobranca.link} target="_blank" rel="noreferrer" className="text-primary underline">abrir</a></>}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
