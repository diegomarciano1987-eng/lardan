/**
 * 0444 — Tela de pagamento do acerto: Pix à vista, dinheiro e cheque.
 * 0507 — Cartão de crédito é na maquininha do representante: a tela só registra valor e parcelas; o valor fica reservado
 *        (não entra como recebido) até o financeiro conciliar com o extrato da Rede. Sem link de cartão do Asaas aqui.
 * 0506 — Várias formas no mesmo acerto: dinheiro e cheques entram um a um (quantos precisar) e o que sobrar sai pelo Asaas
 *        em UMA forma (Pix à vista ou Fatura), sempre pelo saldo oficial que o banco recalcula.
 * 0504 — Fatura (antes "Pix a prazo"): boleto com Pix para a data escolhida (até 90 dias); fica como débito em aberto da consultora até pagar.
 * Representante: dinheiro sai no recibo dele (conta "Retido Representante"). Equipe: conta "Caixa Acertos".
 * O pagamento pelo Asaas baixa sozinho quando o Asaas avisa; dinheiro e cheque ficam registrados na hora.
 */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, CalendarClock, Copy, CreditCard, ExternalLink, FileText, QrCode } from "lucide-react";
import { acertoCartaoMaquina, acertoCartaoRetirar, acertoCheque, acertoDinheiro, PIX_PRAZO_MAX_DIAS, type Conferido } from "@/lib/acertos";
import { acertoCobrar, type ResultadoCobrancaAcerto } from "@/lib/acertos.functions";
import { imprimirRecibo } from "@/lib/recibo-representante";
import type { Recibo } from "@/lib/representante";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { DateField } from "@/components/premium/DateField";
import { useServerFn } from "@tanstack/react-start";
import { brl, dataBR } from "@/components/acertos/ConferidoResumo";
import { partePixAcerto } from "@/lib/acerto-misto";

type Aba = "pix" | "prazo" | "cartao" | "dinheiro" | "cheque";
const ABAS: { k: Aba; rot: string; Icon: typeof QrCode }[] = [
  { k: "pix", rot: "Pix à vista", Icon: QrCode }, { k: "prazo", rot: "Fatura", Icon: CalendarClock }, { k: "cartao", rot: "Cartão de crédito", Icon: CreditCard },
  { k: "dinheiro", rot: "Dinheiro", Icon: Banknote }, { k: "cheque", rot: "Cheque", Icon: FileText },
];
const reais = (s: string) => Math.round(Number(s.replace(/\./g, "").replace(",", ".")) * 100);
const FORMA_ASAAS: Record<string, string> = { PIX: "Pix", CREDIT_CARD: "Cartão", BOLETO: "Fatura", UNDEFINED: "Link" };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const emDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

const SITUACAO_ASAAS: Record<string, string> = { PENDING: "aguardando pagamento", OVERDUE: "vencida", RECEIVED: "paga", CONFIRMED: "paga", RECEIVED_IN_CASH: "paga", REFUNDED: "estornada" };

/** `conferencia` (0509): acerto finalizado — mostra só o que foi lançado, sem lançar, retirar nem trocar forma de pagamento. */
export function PagamentoAcerto({ c, onPago, conferencia = false }: { c: Conferido; onPago: () => void; conferencia?: boolean }) {
  const qc = useQueryClient();
  const cobrarNoServidor = useServerFn(acertoCobrar);
  const pg = c.pagamento;
  const saldo = Number(pg?.saldo_cents ?? 0);
  const [aba, setAba] = React.useState<Aba>("pix");
  const custodia = (pg?.cheques ?? []).filter((q) => ["em_maos", "depositado"].includes(q.situacao)).reduce((s, q) => s + Number(q.valor_cents), 0);
  const cartoes = pg?.cartoes ?? [];
  const noCartao = cartoes.filter((k) => k.situacao === "a_conciliar").reduce((s, k) => s + Number(k.valor_cents) - Number(k.conciliado_cents), 0);
  const reservado = custodia + noCartao;
  const disponivel = partePixAcerto(saldo, reservado);
  const recebido = (pg?.recebimentos ?? []).reduce((t, r) => t + Number(r.valor_cents), 0);
  const linkAberto = (pg?.cobrancas ?? []).some((x) => ["PENDING", "OVERDUE"].includes(x.situacao));
  const [parcelas, setParcelas] = React.useState(1);
  const [prazo, setPrazo] = React.useState("");
  const erroPrazo = !prazo ? null : prazo <= emDias(0) ? "Escolha uma data depois de hoje." : prazo > emDias(PIX_PRAZO_MAX_DIAS) ? `A data pode ser no máximo ${PIX_PRAZO_MAX_DIAS} dias à frente.` : null;
  const [link, setLink] = React.useState<ResultadoCobrancaAcerto | null>(null);
  const [valor, setValor] = React.useState("");
  const [valorCartao, setValorCartao] = React.useState("");
  const [comprovante, setComprovante] = React.useState("");
  const [retirar, setRetirar] = React.useState<{ id: string; motivo: string } | null>(null);
  const [obs, setObs] = React.useState("");
  const chave = React.useRef(crypto.randomUUID());
  const [chq, setChq] = React.useState({ numero: "", banco: "", agencia: "", conta: "", emitente_nome: "", valor: "", bom_para: "" });
  const depois = () => { void qc.invalidateQueries({ queryKey: ["acertos"] }); void qc.invalidateQueries({ queryKey: ["rep"] }); onPago(); };

  const cobrar = useMutation({
    mutationFn: (forma: "PIX" | "BOLETO") => cobrarNoServidor({ data: { installmentId: (pg?.installment_id ?? ""), forma, ...(forma === "BOLETO" ? { vencimento: prazo } : {}) } }),
    onSuccess: (res) => { const r = res as ResultadoCobrancaAcerto; setLink(r); if (r.outraForma) toast.warning(`Já existe um link aberto (${FORMA_ASAAS[r.outraForma.forma] ?? r.outraForma.forma}${r.outraForma.parcelas ? ` ${r.outraForma.parcelas}x` : ""}). Use esse link ou peça ao financeiro para cancelar antes de trocar a forma.`); depois(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const dinheiro = useMutation({
    mutationFn: () => acertoDinheiro((pg?.installment_id ?? ""), reais(valor), chave.current, obs),
    onSuccess: (r) => {
      chave.current = crypto.randomUUID();
      const resta = Math.max(Number(r.saldo_restante_cents) - reservado, 0);
      toast.success(r.repetido ? "Este recebimento já estava registrado." : resta > 0 ? `Dinheiro registrado. Falta ${brl(resta)}: lance a próxima forma.` : "Dinheiro registrado. Acerto quitado.");
      setValor(""); setObs(""); setChq((q) => ({ ...q, valor: "" }));
      if (r.quem === "representante" && (r as unknown as Recibo).numero) imprimirRecibo(r as unknown as Recibo);
      if (r.aviso_asaas) toast.info("Havia link do Asaas aberto: a cobrança recebeu uma tarefa para cancelar.");
      depois();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const cartao = useMutation({
    mutationFn: () => acertoCartaoMaquina((pg?.installment_id ?? ""), reais(valorCartao), parcelas, chave.current, comprovante),
    onSuccess: (r) => {
      chave.current = crypto.randomUUID();
      const resta = Number(r.falta_cents);
      toast.success(r.repetido ? "Este cartão já estava registrado." : resta > 0 ? `Cartão registrado. Falta ${brl(resta)}: lance a próxima forma.` : "Cartão registrado. O acerto baixa quando o financeiro conciliar com o extrato.");
      if (r.aviso_asaas) toast.info("Havia link do Asaas aberto: a cobrança recebeu uma tarefa para cancelar.");
      setValorCartao(""); setComprovante(""); setParcelas(1);
      depois();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const tirarCartao = useMutation({
    mutationFn: (x: { id: string; motivo: string }) => acertoCartaoRetirar(x.id, x.motivo),
    onSuccess: () => { toast.success("Cartão retirado do acerto."); setRetirar(null); depois(); },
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

  if (!pg) return null;

  return (
    <div className="space-y-3 text-sm">
      {conferencia && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Formas de pagamento deste acerto</p>}
      <dl className="grid grid-cols-3 gap-2 text-center" data-testid="acerto-pagamento-resumo">
        <div className="rounded-lg border border-border px-2 py-2"><dt className="text-xs text-muted-foreground">Total do acerto</dt><dd className="font-bold tabular-nums">{brl(saldo + recebido)}</dd></div>
        <div className="rounded-lg border border-border px-2 py-2"><dt className="text-xs text-muted-foreground">Já lançado</dt><dd className="font-bold tabular-nums">{brl(recebido + reservado)}</dd>
          {custodia > 0 && <dd className="text-[11px] text-muted-foreground">{brl(custodia)} em cheque a compensar</dd>}
          {noCartao > 0 && <dd className="text-[11px] text-muted-foreground">{brl(noCartao)} no cartão a conciliar</dd>}</div>
        <div className="rounded-lg bg-primary/10 px-2 py-2"><dt className="text-xs uppercase tracking-wide text-muted-foreground">{conferencia ? "Em aberto" : "Falta lançar"}</dt><dd className="text-xl font-bold tabular-nums">{brl(disponivel)}</dd></div>
      </dl>

      {(pg.recebimentos.length > 0 || pg.cheques.length > 0 || pg.cobrancas.length > 0 || cartoes.length > 0) && (
        <ul data-testid="acerto-formas-lancadas" className="space-y-1 rounded-lg border border-border px-3 py-2 text-xs">
          {pg.recebimentos.map((r, i) => <li key={`r${i}`} className="flex justify-between"><span>Recebido {dataBR(r.data)} · {r.conta ?? r.referencia ?? ""}</span><span className="tabular-nums">{brl(r.valor_cents)}</span></li>)}
          {pg.cheques.map((q, i) => <li key={`q${i}`} className="flex justify-between"><span>Cheque nº {q.numero} · bom para {dataBR(q.bom_para)} · {q.situacao}</span><span className="tabular-nums">{brl(q.valor_cents)}</span></li>)}
          {cartoes.map((k) => (
            <li key={k.id} data-testid="acerto-cartao-lancado" className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>Cartão de crédito na maquininha · {k.parcelas}x{k.comprovante ? ` · comprovante ${k.comprovante}` : ""} · {k.situacao === "conciliado" ? "conciliado" : Number(k.conciliado_cents) > 0 ? `conciliado ${brl(k.conciliado_cents)}` : "a conciliar com o extrato"}</span>
                <span className="flex items-center gap-2"><span className="tabular-nums">{brl(k.valor_cents)}</span>
                  {!conferencia && k.situacao === "a_conciliar" && Number(k.conciliado_cents) === 0 && <Button type="button" variant="ghost" data-testid="btn-retirar-cartao" onClick={() => setRetirar({ id: k.id, motivo: "" })} className="h-auto px-1 py-0 text-[11px] text-destructive underline">retirar</Button>}</span>
              </div>
              {retirar?.id === k.id && (
                <div className="flex gap-2">
                  <input aria-label="Motivo para retirar o cartão" placeholder="Motivo (ex.: valor digitado errado)" value={retirar.motivo} onChange={(e) => setRetirar({ id: k.id, motivo: e.target.value })} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2" />
                  <Button type="button" variant="destructive" disabled={tirarCartao.isPending || !retirar.motivo.trim()} onClick={() => tirarCartao.mutate(retirar)} className="h-9 px-3 text-xs">Retirar</Button>
                  <Button type="button" variant="ghost" onClick={() => setRetirar(null)} className="h-9 px-2 text-xs">Voltar</Button>
                </div>
              )}
            </li>
          ))}
          {conferencia && pg.cobrancas.map((x, i) => (
            <li key={`f${i}`} className="flex justify-between gap-2"><span>{FORMA_ASAAS[x.forma] ?? x.forma} pelo Asaas{x.vence ? ` · vence ${dataBR(x.vence)}` : ""} · {SITUACAO_ASAAS[x.situacao] ?? x.situacao}
              {x.link && ["PENDING", "OVERDUE"].includes(x.situacao) && <> · <a href={x.link} target="_blank" rel="noreferrer" className="text-primary underline">abrir</a></>}</span>
              <span className="tabular-nums">{brl(x.valor_cents)}</span></li>
          ))}
          {!conferencia && pg.cobrancas.filter((x) => ["PENDING", "OVERDUE"].includes(x.situacao)).slice(0, 3).map((x, i) => (
            <li key={`c${i}`} className="flex justify-between gap-2"><span>Link aberto · {FORMA_ASAAS[x.forma] ?? x.forma}{x.parcelas ? ` ${x.parcelas}x` : ""}{x.forma === "BOLETO" && x.vence ? ` · vence ${dataBR(x.vence)}` : ""}</span>
              {x.link && <a href={x.link} target="_blank" rel="noreferrer" className="text-primary underline">abrir</a>}</li>
          ))}
        </ul>
      )}

      {conferencia ? (
        pg.recebimentos.length + pg.cheques.length + pg.cobrancas.length + cartoes.length === 0
          ? <p data-testid="acerto-sem-formas" className="rounded-lg bg-muted px-4 py-3 text-center">Nenhuma forma de pagamento foi lançada neste acerto.</p> : null
      ) : saldo <= 0 ? <p className="rounded-lg bg-success/10 px-4 py-3 text-center font-semibold text-success">Acerto quitado.</p> : (
        <>
          {disponivel <= 0 ? <p className="rounded-lg bg-muted px-4 py-3 text-center font-semibold">Tudo lançado: falta só {custodia > 0 ? "os cheques compensarem" : ""}{custodia > 0 && noCartao > 0 ? " e " : ""}{noCartao > 0 ? "o financeiro conciliar o cartão com o extrato" : ""}.</p> : <>
          {linkAberto && <p role="alert" className="rounded-lg bg-warning/15 px-3 py-2 text-xs text-warning">Já existe link do Asaas aberto para este acerto. Se receber dinheiro, cheque ou cartão agora, o financeiro recebe uma tarefa para cancelar o link e gerar outro pelo saldo.</p>}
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
              <Button type="button" disabled={cobrar.isPending || disponivel < 500} onClick={() => cobrar.mutate("PIX")} className="h-auto w-full whitespace-normal rounded-lg bg-asaas px-4 py-3 font-semibold text-asaas-foreground disabled:opacity-50">
                {cobrar.isPending ? "Gerando…" : `Gerar Pix de ${brl(disponivel)}`}
              </Button>
            </div>
          )}

          {aba === "prazo" && (
            <div className="space-y-2" data-testid="pix-a-prazo">
              <label className="block"><span className="text-xs text-muted-foreground">Pagar até (no máximo {PIX_PRAZO_MAX_DIAS} dias)</span>
                <DateField value={prazo ? new Date(`${prazo}T12:00:00`) : undefined} onChange={(v) => { setPrazo(v ? iso(v) : ""); setLink(null); }} /></label>
              {erroPrazo && <p role="alert" className="text-sm text-destructive">{erroPrazo}</p>}
              <Button type="button" data-testid="btn-pix-a-prazo" disabled={cobrar.isPending || disponivel < 500 || !prazo || !!erroPrazo} onClick={() => cobrar.mutate("BOLETO")} className="h-auto w-full whitespace-normal rounded-lg bg-asaas px-4 py-3 font-semibold text-asaas-foreground disabled:opacity-50">
                {cobrar.isPending ? "Gerando…" : prazo && !erroPrazo ? `Gerar fatura de ${brl(disponivel)} para ${dataBR(prazo)}` : "Escolha a data para gerar a fatura"}
              </Button>
            </div>
          )}

          {aba === "cartao" && (
            <div className="space-y-2" data-testid="cartao-maquininha">
              <label className="block"><span className="text-xs text-muted-foreground">Valor passado na maquininha (R$) · falta lançar {brl(disponivel)}</span>
                <input inputMode="decimal" placeholder="0,00" data-testid="valor-cartao" value={valorCartao} onChange={(e) => setValorCartao(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 tabular-nums" /></label>
              <label className="block">
                <span className="text-xs text-muted-foreground">Parcelas</span>
                <SmartSelect value={String(parcelas)} onChange={(v) => setParcelas(Number(v))} options={Array.from({ length: 12 }, (_, i) => i + 1).map((n) => ({ value: String(n), label: n === 1 ? "1x (à vista)" : `${n}x` }))} />
              </label>
              <label className="block"><span className="text-xs text-muted-foreground">Nº do comprovante (opcional)</span>
                <input value={comprovante} onChange={(e) => setComprovante(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" /></label>
              {reais(valorCartao) > disponivel && <p role="alert" className="text-sm text-destructive">O valor passa do que falta lançar ({brl(disponivel)}).</p>}
              <Button type="button" data-testid="btn-cartao-maquininha" disabled={cartao.isPending || !(reais(valorCartao) > 0) || reais(valorCartao) > disponivel} onClick={() => cartao.mutate()} className="h-auto w-full whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">
                {cartao.isPending ? "Registrando…" : `Registrar ${brl(reais(valorCartao) || 0)} no cartão de crédito em ${parcelas}x`}
              </Button>
              <Button type="button" variant="outline" onClick={() => setValorCartao((disponivel / 100).toFixed(2).replace(".", ","))} className="h-auto w-full whitespace-normal rounded-lg px-3 py-2 text-xs">Usar tudo que falta: {brl(disponivel)}</Button>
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
              {link.vence && !link.outraForma && aba === "prazo" && <p className="text-xs font-semibold">Vence em {dataBR(link.vence)}.</p>}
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
            </div>
          )}
          </>}
        </>
      )}
    </div>
  );
}
