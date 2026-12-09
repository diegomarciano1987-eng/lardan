import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Banknote, Copy, CreditCard, Clock, MessageCircle, QrCode, Check, CalendarClock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { consultoraCobrancaGerar } from "@/lib/consultora-pagamento.functions";
import { DateField } from "@/components/premium/DateField";
import { linkWhats } from "@/lib/consultora";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { PARCELAS_MAX, simularParcelas } from "@/lib/cartao-parcelas";

type Forma = "pix" | "cartao" | "depois" | "dinheiro";
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const mascaraCpf = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
};
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const somarDias = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isoLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const dataBR = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("pt-BR");

const OPCOES: { id: Forma; titulo: string; dica: string; icone: typeof QrCode }[] = [
  { id: "pix", titulo: "Pix agora", dica: "QR code e copia e cola da Lardan", icone: QrCode },
  { id: "cartao", titulo: "Cartão de crédito", dica: "Link seguro para a cliente pagar", icone: CreditCard },
  { id: "dinheiro", titulo: "Cliente pagou em dinheiro", dica: "Você recebeu na mão: o valor entra no seu acerto", icone: Banknote },
  { id: "depois", titulo: "Receber depois", dica: "Venda no fiado: já conta como vendida e a Lardan te lembra no dia", icone: Clock },
];

export function PagamentoLardan({ pedido, total, cliente, telefone, parcelasIniciais }: { pedido: string; total: number; cliente: string; telefone: string; parcelasIniciais?: number }) {
  const gerar = useServerFn(consultoraCobrancaGerar);
  const qc = useQueryClient();
  const [forma, setForma] = React.useState<Forma | null>(null);
  const [cpf, setCpf] = React.useState("");
  // 0329: parcelas do cartão escolhidas pela consultora (já vem o combinado na venda, se houver)
  const [parcelas, setParcelas] = React.useState(String(Math.min(Math.max(parcelasIniciais ?? 1, 1), PARCELAS_MAX)));
  const sim = simularParcelas(total, Number(parcelas));
  const [venc, setVenc] = React.useState(somarDias(hoje(), 7));
  const [res, setRes] = React.useState<Awaited<ReturnType<typeof consultoraCobrancaGerar>> | null>(null);
  const [lembrete, setLembrete] = React.useState<string | null>(null);
  const [pagoDinheiro, setPagoDinheiro] = React.useState(false);
  const [erroCobranca, setErroCobranca] = React.useState<string | null>(null);

  const situacao = useQuery({
    queryKey: ["consultora-pagamento", pedido],
    enabled: !!res,
    refetchInterval: (q) => ((q.state.data as { status?: string } | undefined)?.status === "pago" ? false : 8000),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("consultora_pagamento_situacao" as never, { _order: pedido } as never);
      if (error) throw error;
      return data as { status: string };
    },
  });

  const m = useMutation({
    mutationFn: () => gerar({ data: { pedido, forma: forma as "pix" | "cartao", cpf, vencimento: null, parcelas: forma === "cartao" ? Number(parcelas) : 1 } }),
    onMutate: () => setErroCobranca(null),
    onSuccess: (r) => { setRes(r); void qc.invalidateQueries({ queryKey: ["consultora"] }); },
    onError: (e) => { const msg = (e as Error).message; setErroCobranca(msg); toast.error(msg); },
  });
  const dinheiro = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("consultora_pedido_pago_dinheiro" as never, { _order: pedido } as never);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Venda registrada como paga em dinheiro."); setPagoDinheiro(true); void qc.invalidateQueries({ queryKey: ["consultora"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const lem = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("consultora_pagamento_lembrete" as never, { _order: pedido, _venc: venc } as never);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { setLembrete(venc); void qc.invalidateQueries({ queryKey: ["consultora"] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  const primeiro = cliente.split(" ")[0];
  const textoWhats = res
    ? res.forma === "pix" && res.copia
      ? `Olá, ${primeiro}! Segue o Pix da Lardan Semijoias de ${brl(total)}. Copie e cole no app do seu banco:\n\n${res.copia}`
      : (res.parcelas ?? 1) > 1
        ? `Olá, ${primeiro}! Segue o link seguro da Lardan Semijoias para pagar no cartão em ${res.parcelas}x de ${brl(simularParcelas(total, res.parcelas ?? 1).parcelaCents)}${(res.parcelas ?? 1) <= 3 ? " sem juros" : ` (total ${brl(simularParcelas(total, res.parcelas ?? 1).totalCents)})`}:\n${res.url ?? ""}`
        : `Olá, ${primeiro}! Segue o link seguro da Lardan Semijoias para pagar ${brl(total)}:\n${res.url ?? ""}`
    : "";
  const whats = res && (res.url || (res.forma === "pix" && res.copia)) ? linkWhats(telefone, textoWhats) : null;
  const copiar = async (t: string) => { await navigator.clipboard.writeText(t); toast.success("Copiado!"); };

  if (lembrete) {
    return (
      <div className="rounded-3xl border border-primary/40 bg-card p-6 text-center">
        <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-primary/10 text-primary"><CalendarClock className="size-7" aria-hidden /></span>
        <p className="text-lg font-semibold">Combinado para {dataBR(lembrete)}</p>
        <p className="mt-1 text-[0.98rem] text-muted-foreground">A venda já conta no seu total e o pedido fica em Pedidos, aguardando pagamento. Um dia antes e no dia, a Lardan te avisa na tela inicial.</p>
      </div>
    );
  }

  if (pagoDinheiro) {
    return (
      <div className="rounded-3xl border border-primary/40 bg-card p-6 text-center">
        <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-acao text-acao-foreground"><Banknote className="size-7" aria-hidden /></span>
        <p className="text-lg font-semibold">Venda paga em dinheiro</p>
        <p className="mt-1 text-[0.98rem] text-muted-foreground">{brl(total)} entra no acerto da sua maleta (você fica com a comissão e paga o restante à Lardan).</p>
      </div>
    );
  }

  if (situacao.data?.status === "pago") {
    return (
      <div className="rounded-3xl border border-primary/40 bg-card p-6 text-center">
        <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-acao text-acao-foreground"><Check className="size-7" aria-hidden /></span>
        <p className="text-lg font-semibold">Pagamento recebido pela Lardan</p>
        <p className="mt-1 text-[0.98rem] text-muted-foreground">{brl(total)} já conta no acerto da sua maleta.</p>
      </div>
    );
  }

  if (res) {
    return (
      <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
        <p className="text-lg font-semibold">{res.forma === "pix" ? "Pix gerado" : (res.parcelas ?? 1) > 1 ? `Link do cartão gerado em ${res.parcelas}x` : "Link do cartão gerado"}</p>
        {res.forma === "pix" && res.qr && <img src={res.qr} alt="QR code do Pix" className="mx-auto size-64 rounded-xl border border-border bg-background p-2" />}
        {res.forma === "pix" && res.copia && (
          <button type="button" className="btn-app-principal w-full" onClick={() => copiar(res.copia!)}><Copy className="size-5" aria-hidden /> Copiar Pix copia e cola</button>
        )}
        {res.url && res.forma !== "pix" && (
          <button type="button" className="btn-app-principal w-full" onClick={() => copiar(res.url!)}><Copy className="size-5" aria-hidden /> Copiar link de pagamento</button>
        )}
        {res.forma === "pix" && !res.copia && res.url && (
          <a className="admin-btn min-h-13 w-full justify-center text-base" href={res.url} target="_blank" rel="noreferrer">Abrir página do Pix</a>
        )}
        {whats && (
          <a className="admin-btn min-h-13 w-full justify-center text-base" href={whats} target="_blank" rel="noreferrer"><MessageCircle className="size-5" aria-hidden /> Enviar para {primeiro} no WhatsApp</a>
        )}
        {res.trocada && <p className="rounded-2xl bg-primary/10 p-3 text-center text-[0.95rem]">O link anterior foi cancelado. Envie este novo para {primeiro}.</p>}
        <p className="text-center text-[0.95rem] text-muted-foreground">Aguardando pagamento… a tela avisa sozinha quando o Asaas confirmar.</p>
        <button type="button" className="admin-btn min-h-13 w-full justify-center text-base" onClick={() => setRes(null)}>
          <CreditCard className="size-5" aria-hidden /> Trocar parcelas ou forma de pagamento
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
      <div>
        <p className="text-lg font-semibold">Como a cliente vai pagar?</p>
        <p className="text-[0.98rem] text-muted-foreground">Pix e cartão vão direto para a Lardan e abatem no acerto da sua maleta.</p>
      </div>
      <div className="grid gap-2">
        {OPCOES.map((o) => (
          <button key={o.id} type="button" aria-pressed={forma === o.id} onClick={() => setForma(o.id)}
            className={`flex items-center gap-3 rounded-2xl border p-4 text-left ${forma === o.id ? "border-primary bg-primary/10" : "border-border"}`}>
            <o.icone className="size-6 shrink-0 text-primary" aria-hidden />
            <span><span className="block text-[1.05rem] font-semibold">{o.titulo}</span><span className="block text-[0.95rem] text-muted-foreground">{o.dica}</span></span>
          </button>
        ))}
      </div>
      {forma === "dinheiro" && (
        <div className="space-y-3">
          <p className="text-[0.98rem] text-muted-foreground">O pedido fica pago. Como o dinheiro ficou com você, ele entra no valor do seu acerto (menos a sua comissão).</p>
          <button type="button" className="btn-app-principal w-full" disabled={dinheiro.isPending} onClick={() => dinheiro.mutate()}>
            {dinheiro.isPending ? "Registrando…" : `Confirmar: recebi ${brl(total)} em dinheiro`}
          </button>
        </div>
      )}
      {forma === "depois" && (
        <div className="space-y-3">
          <div>
            <span className="mb-1 block text-[1rem] font-medium">Dia combinado para receber</span>
            <DateField value={new Date(venc + "T12:00:00")} onChange={(v) => setVenc(v ? isoLocal(new Date(v)) : somarDias(hoje(), 7))} />
          </div>
          <button type="button" className="btn-app-principal w-full" disabled={lem.isPending} onClick={() => lem.mutate()}>
            {lem.isPending ? "Salvando…" : "Salvar lembrete"}
          </button>
        </div>
      )}
      {(forma === "pix" || forma === "cartao") && (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[1rem] font-medium">CPF da cliente</span>
            <input inputMode="numeric" autoComplete="off" value={mascaraCpf(cpf)} onChange={(e) => setCpf(e.target.value.replace(/\D/g, "").slice(0, 11))}
              placeholder="000.000.000-00" className="admin-input min-h-13 w-full text-[1.05rem]" />
          </label>
          {forma === "cartao" && (
            <div>
              <span className="mb-1 block text-[1rem] font-medium">Em quantas vezes?</span>
              <SmartSelect value={parcelas} onChange={setParcelas} placeholder="Parcelas"
                options={Array.from({ length: PARCELAS_MAX }, (_, i) => {
                  const s = simularParcelas(total, i + 1);
                  return { value: String(i + 1), label: i === 0 ? `À vista · ${brl(total)}` : s.semJuros ? `${i + 1}x de ${brl(s.parcelaCents)} sem juros` : `${i + 1}x de ${brl(s.parcelaCents)} · total ${brl(s.totalCents)}` };
                })} />
              <p className="mt-2 text-[0.95rem] text-muted-foreground">
                {sim.semJuros ? "Até 3x sem juros para a cliente." : `De 4x a 12x a cliente paga a taxa do cartão: ${brl(sim.totalCents - total)} a mais no total.`}
              </p>
            </div>
          )}
          <button type="button" className="btn-app-principal w-full" disabled={cpf.length !== 11 || m.isPending} onClick={() => m.mutate()}>
            {m.isPending ? "Gerando…" : forma === "cartao" && sim.parcelas > 1 ? `Gerar link em ${sim.parcelas}x de ${brl(sim.parcelaCents)}` : `Gerar cobrança de ${brl(total)}`}
          </button>
          {erroCobranca && (
            <div role="alert" className="space-y-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-[0.98rem]">
              <p className="font-semibold">Não deu para gerar a cobrança</p>
              <p>{erroCobranca}</p>
              <p className="text-muted-foreground">A venda não se perde: corrija e tente de novo, ou escolha “Cliente pagou em dinheiro” ou “Receber depois”.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type Lembrete = { order_id: string; code: string; customer_name: string; customer_phone: string | null; valor_cents: number; vencimento: string; dias: number };

/** Card da tela inicial: pagamentos combinados que vencem amanhã, hoje ou já passaram. */
export function LembretesPagamento({ ir }: { ir: (n: { aba: "pedidos" }) => void }) {
  const q = useQuery({
    queryKey: ["consultora", "lembretes-pagamento"],
    refetchInterval: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("consultora_lembretes_vencimento" as never);
      if (error) throw error;
      return (data ?? []) as Lembrete[];
    },
  });
  const itens = q.data ?? [];
  if (!itens.length) return null;
  return (
    <section className="space-y-2 rounded-3xl border border-primary/40 bg-primary/5 p-5" aria-label="Pagamentos para receber">
      <p className="flex items-center gap-2 text-lg font-semibold"><CalendarClock className="size-5 text-primary" aria-hidden /> Pagamentos para receber</p>
      <ul className="space-y-2">
        {itens.map((l) => (
          <li key={l.order_id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{l.customer_name} · {brl(Number(l.valor_cents))}</span>
              <span className="block text-sm text-muted-foreground">
                {l.dias > 0 ? "Vence amanhã" : l.dias === 0 ? "Vence hoje" : `Venceu em ${dataBR(l.vencimento)}`} · pedido {l.code}
              </span>
            </span>
            {l.customer_phone ? (
              <a className="admin-btn shrink-0" href={linkWhats(l.customer_phone, `Olá, ${l.customer_name.split(" ")[0]}! Passando para lembrar do pagamento de ${brl(Number(l.valor_cents))} da Lardan Semijoias combinado para ${dataBR(l.vencimento)}. 💛`) ?? "#"} target="_blank" rel="noreferrer">
                <MessageCircle className="size-4" aria-hidden /> Lembrar
              </a>
            ) : null}
          </li>
        ))}
      </ul>
      <button type="button" className="text-sm font-medium text-primary underline" onClick={() => ir({ aba: "pedidos" })}>Ver pedidos</button>
    </section>
  );
}
