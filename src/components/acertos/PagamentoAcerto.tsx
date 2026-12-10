/**
 * 0444 — Tela de pagamento do acerto: Pix à vista, cartão (1x a 12x; até 3x sem juros), dinheiro e cheque.
 * 0506 — Várias formas no mesmo acerto: dinheiro e cheques entram um a um (quantos precisar) e o que sobrar sai pelo Asaas
 *        em UMA forma (Pix à vista, Pix a prazo ou cartão), sempre pelo saldo oficial que o banco recalcula.
 * 0504 — Pix a prazo: boleto com Pix para a data escolhida (até 90 dias); fica como débito em aberto da consultora até pagar.
 * Representante: dinheiro sai no recibo dele (conta "Retido Representante"). Equipe: conta "Caixa Acertos".
 * O pagamento pelo Asaas baixa sozinho quando o Asaas avisa; dinheiro e cheque ficam registrados na hora.
 */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, CalendarClock, Copy, CreditCard, ExternalLink, FileText, QrCode } from "lucide-react";
import { acertoCheque, acertoDinheiro, PIX_PRAZO_MAX_DIAS, type Conferido } from "@/lib/acertos";
import { acertoCobrar, type ResultadoCobrancaAcerto } from "@/lib/acertos.functions";
import { PARCELAS_MAX, PARCELAS_SEM_JUROS, simularParcelas } from "@/lib/cartao-parcelas";
import { imprimirRecibo } from "@/lib/recibo-representante";
import type { Recibo } from "@/lib/representante";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { DateField } from "@/components/premium/DateField";
import { useServerFn } from "@tanstack/react-start";
import { brl, dataBR } from "@/components/acertos/ConferidoResumo";
import { partePixAcerto } from "@/lib/acerto-misto";

type Aba = "pix" | "prazo" | "cartao" | "dinheiro" | "cheque";
const ABAS: { k: Aba; rot: string; Icon: typeof QrCode }[] = [
  { k: "pix", rot: "Pix à vista", Icon: QrCode }, { k: "prazo", rot: "Pix a prazo", Icon: CalendarClock }, { k: "cartao", rot: "Cartão", Icon: CreditCard },
  { k: "dinheiro", rot: "Dinheiro", Icon: Banknote }, { k: "cheque", rot: "Cheque", Icon: FileText },
];
const reais = (s: string) => Math.round(Number(s.replace(/\./g, "").replace(",", ".")) * 100);
const FORMA_ASAAS: Record<string, string> = { PIX: "Pix", CREDIT_CARD: "Cartão", BOLETO: "Pix a prazo (boleto)", UNDEFINED: "Link" };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const emDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

export function PagamentoAcerto({ c, onPago }: { c: Conferido; onPago: () => void }) {
  const qc = useQueryClient();
  const cobrarNoServidor = useServerFn(acertoCobrar);
  const pg = c.pagamento;
  const saldo = Number(pg?.saldo_cents ?? 0);
  const [aba, setAba] = React.useState<Aba>("pix");
  const custodia = (pg?.cheques ?? []).filter((q) => ["em_maos", "depositado"].includes(q.situacao)).reduce((s, q) => s + Number(q.valor_cents), 0);
  const disponivel = partePixAcerto(saldo, custodia);
  const recebido = (pg?.recebimentos ?? []).reduce((t, r) => t + Number(r.valor_cents), 0);
  const linkAberto = (pg?.cobrancas ?? []).some((x) => ["PENDING", "OVERDUE"].includes(x.situacao));
  const [parcelas, setParcelas] = React.useState(1);
  const [prazo, setPrazo] = React.useState("");
  const erroPrazo = !prazo ? null : prazo <= emDias(0) ? "Escolha uma data depois de hoje." : prazo > emDias(PIX_PRAZO_MAX_DIAS) ? `A data pode ser no máximo ${PIX_PRAZO_MAX_DIAS} dias à frente.` : null;
  const [link, setLink] = React.useState<ResultadoCobrancaAcerto | null>(null);
  const [valor, setValor] = React.useState("");
  const [obs, setObs] = React.useState("");
  const chave = React.useRef(crypto.randomUUID());
  const [chq, setChq] = React.useState({ numero: "", banco: "", agencia: "", conta: "", emitente_nome: "", valor: "", bom_para: "" });
  const depois = () => { void qc.invalidateQueries({ queryKey: ["acertos"] }); void qc.invalidateQueries({ queryKey: ["rep"] }); onPago(); };

  const cobrar = useMutation({
    mutationFn: (forma: "PIX" | "CREDIT_CARD" | "BOLETO") => cobrarNoServidor({ data: { installmentId: (pg?.installment_id ?? ""), forma, ...(forma === "CREDIT_CARD" ? { parcelas } : {}), ...(forma === "BOLETO" ? { vencimento: prazo } : {}) } }),
    onSuccess: (res) => { const r = res as ResultadoCobrancaAcerto; setLink(r); if (r.outraForma) toast.warning(`Já existe um link aberto (${FORMA_ASAAS[r.outraForma.forma] ?? r.outraForma.forma}${r.outraForma.parcelas ? ` ${r.outraForma.parcelas}x` : ""}). Use esse link ou peça ao financeiro para cancelar antes de trocar a forma.`); depois(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const dinheiro = useMutation({
    mutationFn: () => acertoDinheiro((pg?.installment_id ?? ""), reais(valor), chave.current, obs),
    onSuccess: (r) => {
      chave.current = crypto.randomUUID();
      const resta = Math.max(Number(r.saldo_restante_cents) - custodia, 0);
      toast.success(r.repetido ? "Este recebimento já estava registrado." : resta > 0 ? `Dinheiro registrado. Falta ${brl(resta)}: lance a próxima forma.` : "Dinheiro registrado. Acerto quitado.");
      setValor(""); setObs(""); setChq((q) => ({ ...q, valor: "" }));
      if (r.quem === "representante" && (r as unknown as Recibo).numero) imprimirRecibo(r as unknown as Recibo);
      if (r.aviso_asaas) toast.info("Havia link do Asaas aberto: a cobrança recebeu uma tarefa para cancelar.");
      depois();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const cheque = useMutation({
    mutationFn: () => acertoCheque((pg?.installment_id ?? ""), { numero: chq.numero, banco: chq.banco, agencia: chq.agencia, conta: chq.conta,
      emitente_nome: chq.emitente_nome, valor_cents: reais(chq.valor), bom_para: chq.bom_para }),
    onSuccess: () => {
      const resta = Math.max(disponivel - reais(chq.valor), 0);
      toast.success(resta > 0 ? `Cheque registrado. Falta ${brl(resta)}: lance a próxima forma.` : "Cheque registrado. Quando compensar, o acerto baixa sozinho.");
      setChq({ numero: "", banco: "", agencia: "", conta: "", emitente_nome: "", valor: "", bom_para: "" }); setValor("");
      depois();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const copiar = (t: string) => { void navigator.clipboard?.writeText(t).then(() => toast.success("Copiado.")); };
  const sim = simularParcelas(disponivel, parcelas);

  if (!pg) return null;

  return (
    <div className="space-y-3 text-sm">
      <dl className="grid grid-cols-3 gap-2 text-center" data-testid="acerto-pagamento-resumo">
        <div className="rounded-lg border border-border px-2 py-2"><dt className="text-xs text-muted-foreground">Total do acerto</dt><dd className="font-bold tabular-nums">{brl(saldo + recebido)}</dd></div>
        <div className="rounded-lg border border-border px-2 py-2"><dt className="text-xs text-muted-foreground">Já lançado</dt><dd className="font-bold tabular-nums">{brl(recebido + custodia)}</dd>
          {custodia > 0 && <dd className="text-[11px] text-muted-foreground">{brl(custodia)} em cheque a compensar</dd>}</div>
        <div className="rounded-lg bg-primary/10 px-2 py-2"><dt className="text-xs uppercase tracking-wide text-muted-foreground">Falta lançar</dt><dd className="text-xl font-bold tabular-nums">{brl(disponivel)}</dd></div>
      </dl>

      {(pg.recebimentos.length > 0 || pg.cheques.length > 0 || pg.cobrancas.length > 0) && (
        <ul className="space-y-1 rounded-lg border border-border px-3 py-2 text-xs">
          {pg.recebimentos.map((r, i) => <li key={`r${i}`} className="flex justify-between"><span>Recebido {dataBR(r.data)} · {r.conta ?? r.referencia ?? ""}</span><span className="tabular-nums">{brl(r.valor_cents)}</span></li>)}
          {pg.cheques.map((q, i) => <li key={`q${i}`} className="flex justify-between"><span>Cheque nº {q.numero} · bom para {dataBR(q.bom_para)} · {q.situacao}</span><span className="tabular-nums">{brl(q.valor_cents)}</span></li>)}
          {pg.cobrancas.filter((x) => ["PENDING", "OVERDUE"].includes(x.situacao)).slice(0, 3).map((x, i) => (
            <li key={`c${i}`} className="flex justify-between gap-2"><span>Link aberto · {FORMA_ASAAS[x.forma] ?? x.forma}{x.parcelas ? ` ${x.parcelas}x` : ""}{x.forma === "BOLETO" && x.vence ? ` · vence ${dataBR(x.vence)}` : ""}</span>
              {x.link && <a href={x.link} target="_blank" rel="noreferrer" className="text-primary underline">abrir</a>}</li>
          ))}
        </ul>
      )}

      {saldo <= 0 ? <p className="rounded-lg bg-success/10 px-4 py-3 text-center font-semibold text-success">Acerto quitado.</p> : (
        <>
          {disponivel <= 0 ? <p className="rounded-lg bg-muted px-4 py-3 text-center font-semibold">Tudo lançado: falta só os cheques compensarem.</p> : <>
          <p className="rounded-lg bg-muted px-3 py-2 text-xs" data-testid="acerto-varias-formas">
            <strong>Pode dividir em quantas formas precisar.</strong> Lance primeiro o dinheiro e os cheques, um de cada vez, com o valor de cada um. O que sobrar sai em <strong>uma</strong> forma pelo Asaas: Pix à vista, Pix a prazo ou cartão.
          </p>
          {linkAberto && <p role="alert" className="rounded-lg bg-warning/15 px-3 py-2 text-xs text-warning">Já existe link do Asaas aberto para este acerto. Se receber dinheiro ou cheque agora, o financeiro recebe uma tarefa para cancelar o link e gerar outro pelo saldo.</p>}
          <div role="tablist" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 sm:grid-cols-5">
            {ABAS.map(({ k, rot, Icon }) => (
              <Button key={k} role="tab" aria-selected={aba === k} type="button" variant={aba === k ? "default" : "ghost"} onClick={() => { setAba(k); setLink(null); }}
                className={`h-auto min-h-14 flex flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-xs font-semibold ${aba === k ? "shadow" : "text-muted-foreground"}`}>
                <Icon aria-hidden className="size-4" />{rot}
              </Button>
            ))}
          </div>

          {aba === "pix" && (
            <div className="space-y-2">
              <p className="text-muted-foreground">Gera o Pix do que falta lançar pelo Asaas da Lardan. A baixa entra sozinha quando ela pagar.</p>
              <Button type="button" disabled={cobrar.isPending || disponivel < 500} onClick={() => cobrar.mutate("PIX")} className="h-auto w-full whitespace-normal rounded-lg bg-asaas px-4 py-3 font-semibold text-asaas-foreground disabled:opacity-50">
                {cobrar.isPending ? "Gerando…" : `Gerar Pix de ${brl(disponivel)}`}
              </Button>
            </div>
          )}

          {aba === "prazo" && (
            <div className="space-y-2" data-testid="pix-a-prazo">
              <p className="text-muted-foreground">Gera um boleto com Pix do saldo para a data combinada, pelo Asaas da Lardan. Até ela pagar, o valor fica como débito em aberto dela, com esse vencimento. A baixa entra sozinha.</p>
              <label className="block"><span className="text-xs text-muted-foreground">Pagar até (no máximo {PIX_PRAZO_MAX_DIAS} dias)</span>
                <DateField value={prazo ? new Date(`${prazo}T12:00:00`) : undefined} onChange={(v) => { setPrazo(v ? iso(v) : ""); setLink(null); }} /></label>
              {erroPrazo && <p role="alert" className="text-sm text-destructive">{erroPrazo}</p>}
              <Button type="button" data-testid="btn-pix-a-prazo" disabled={cobrar.isPending || disponivel < 500 || !prazo || !!erroPrazo} onClick={() => cobrar.mutate("BOLETO")} className="h-auto w-full whitespace-normal rounded-lg bg-asaas px-4 py-3 font-semibold text-asaas-foreground disabled:opacity-50">
                {cobrar.isPending ? "Gerando…" : prazo && !erroPrazo ? `Gerar Pix a prazo de ${brl(disponivel)} para ${dataBR(prazo)}` : "Escolha a data para gerar o Pix a prazo"}
              </Button>
            </div>
          )}

          {aba === "cartao" && (
            <div className="space-y-2">
              <label className="block">
                <span className="text-xs text-muted-foreground">Parcelas</span>
                <SmartSelect value={String(parcelas)} onChange={(v) => { setParcelas(Number(v)); setLink(null); }} options={Array.from({ length: PARCELAS_MAX }, (_, i) => i + 1).map((n) => { const s = simularParcelas(disponivel, n); return { value: String(n), label: `${n}x de ${brl(s.parcelaCents)}${n <= PARCELAS_SEM_JUROS ? " · sem juros" : ` · total ${brl(s.totalCents)}`}` }; })} />
              </label>
              <p className={`rounded-lg px-3 py-2 text-xs ${sim.semJuros ? "bg-success/10 text-success" : "bg-warning/15 text-warning dark:text-warning"}`}>
                {sim.semJuros ? `Até ${PARCELAS_SEM_JUROS}x sem juros: ela paga ${brl(disponivel)}.`
                  : `De 4x a 12x a taxa do cartão é dela: total ${brl(sim.totalCents)} (${brl(sim.totalCents - disponivel)} de taxa). A Lardan recebe o saldo inteiro.`}
              </p>
              <Button type="button" disabled={cobrar.isPending || disponivel < 500} onClick={() => cobrar.mutate("CREDIT_CARD")} className="h-auto w-full whitespace-normal rounded-lg bg-asaas px-4 py-3 font-semibold text-asaas-foreground disabled:opacity-50">
                {cobrar.isPending ? "Gerando…" : `Gerar link do cartão em ${parcelas}x`}
              </Button>
            </div>
          )}

          {link && (
            <div className="space-y-2 rounded-lg border border-border p-3 text-center">
              {link.qr && <img src={link.qr} alt="QR Code do Pix" className="mx-auto size-48" />}
              {link.copia && <Button type="button" onClick={() => copiar(link.copia ?? "")} className="flex w-full items-center justify-center gap-1 rounded-lg border border-border px-3 py-2 text-xs"><Copy className="size-3.5" /> Copiar Pix copia e cola</Button>}
              {link.url && (
                <div className="flex gap-2">
                  <Button type="button" onClick={() => copiar(link.url ?? "")} className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-border px-3 py-2 text-xs"><Copy className="size-3.5" /> Copiar link</Button>
                  <a href={link.url} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-border px-3 py-2 text-xs"><ExternalLink className="size-3.5" /> Abrir</a>
                </div>
              )}
              {link.vence && !link.outraForma && aba === "prazo" && <p className="text-xs font-semibold">Vence em {dataBR(link.vence)}. Envie o link ou o Pix copia e cola para ela.</p>}
              {link.reaproveitada && !link.outraForma && <p className="text-xs text-muted-foreground">Este acerto já tinha este link: nada foi duplicado.</p>}
            </div>
          )}

          {aba === "dinheiro" && (
            <div className="space-y-2">
              <label className="block"><span className="text-xs text-muted-foreground">Valor recebido em dinheiro (R$) · falta lançar {brl(disponivel)}</span>
                <input inputMode="decimal" placeholder="0,00" data-testid="valor-dinheiro" value={valor} onChange={(e) => setValor(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 tabular-nums" /></label>
              <label className="block"><span className="text-xs text-muted-foreground">Observação (opcional)</span>
                <input value={obs} onChange={(e) => setObs(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" /></label>
              <Button type="button" disabled={dinheiro.isPending || !(reais(valor) > 0)} onClick={() => dinheiro.mutate()} className="h-auto w-full whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">
                {dinheiro.isPending ? "Registrando…" : `Recebi ${brl(reais(valor) || 0)} em dinheiro`}
              </Button>
              <Button type="button" variant="outline" onClick={() => setValor((disponivel / 100).toFixed(2).replace(".", ","))} className="h-auto w-full whitespace-normal rounded-lg px-3 py-2 text-xs">Usar tudo que falta: {brl(disponivel)}</Button>
            </div>
          )}

          {aba === "cheque" && (
            <div className="grid grid-cols-2 gap-2">
              {([["numero", "Nº do cheque"], ["banco", "Banco"], ["agencia", "Agência"], ["conta", "Conta"], ["emitente_nome", "Quem emitiu"], ["valor", "Valor (R$)"]] as const).map(([k, rot]) => (
                <label key={k} className={k === "emitente_nome" ? "col-span-2 block" : "block"}><span className="text-xs text-muted-foreground">{rot}</span>
                  <input value={chq[k]} inputMode={k === "valor" ? "decimal" : undefined} onChange={(e) => setChq({ ...chq, [k]: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3" /></label>
              ))}
              <label className="col-span-2 block"><span className="text-xs text-muted-foreground">Bom para</span>
                <DateField value={chq.bom_para ? new Date(`${chq.bom_para}T12:00:00`) : undefined} onChange={(v) => setChq({ ...chq, bom_para: v ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}` : "" })} /></label>
              <Button type="button" disabled={cheque.isPending} onClick={() => cheque.mutate()} className="h-auto col-span-2 whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">
                {cheque.isPending ? "Registrando…" : "Registrar cheque"}
              </Button>
              <p className="col-span-2 text-xs text-muted-foreground">O cheque fica em custódia ligado a este acerto; o saldo só baixa quando compensar. Pode registrar mais de um cheque.</p>
            </div>
          )}
          </>}
        </>
      )}
    </div>
  );
}
