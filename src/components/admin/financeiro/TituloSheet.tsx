import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { DateField } from "@/components/premium/DateField";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import {
  EmptyState,
  ErrorState,
  Skeleton,
  StatusBadge,
  formatBRLFromCents,
  formatDateTime,
} from "@/components/admin/ui";
import { useCapabilities } from "@/lib/capabilities";
import { supabase } from "@/integrations/supabase/client";
import { ClassificarTituloDialog } from "@/components/admin/financeiro/ClassificacaoCampos";
import { PedirDadosDialog } from "@/components/admin/financeiro/PedirDadosDialog";
import { CobrarAsaas } from "@/components/admin/financeiro/CobrarAsaas";
import { LiquidarDividaDialog, ReconferirAsaas } from "@/components/admin/financeiro/LiquidarDivida";
import {
  atualizarDescricaoTitulo,
  cancelarTitulo,
  corrigirDataEstorno,
  editarParcelaFin,
  estornarBaixa,
  fetchFinAccounts,
  fetchFinTitle,
  fetchClassificacoes,
  registrarBaixa,
  registrarReconhecimento,
  submeterTitulo,
  reaisParaCentavos,
  TITLE_STATUS_LABEL,
  type FinInstallment,
} from "@/lib/financeiro";

const inputCls =
  "h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-sm font-medium text-ledger-text shadow-sm outline-none placeholder:font-normal placeholder:text-ledger-muted focus:border-champagne focus:ring-2 focus:ring-champagne/25";

const dataBR = (d: string) => new Intl.DateTimeFormat("pt-BR").format(new Date(`${d}T12:00:00`));

const ACOES: Record<string, string> = {
  INSERT: "Criado",
  UPDATE: "Alterado",
  DELETE: "Removido",
  "finance.title.descricao": "Descrição alterada",
};
function rotuloAcao(a: string) {
  if (ACOES[a]) return ACOES[a];
  const m = a.split(".").pop() ?? a;
  return (m.charAt(0).toUpperCase() + m.slice(1)).replace(/_/g, " ");
}

function saldoParcela(p: FinInstallment) {
  return p.valor_cents + p.ajustes_cents - p.pago_cents;
}

/** Ficha do título: parcelas, baixas, reconhecimento e histórico. */
export function TituloSheet({
  id,
  onOpenChange,
  parcelaInicial,
  focoBaixa = false,
}: {
  id: string | null;
  onOpenChange: (v: boolean) => void;
  /** parcela já escolhida para a baixa (quando aberto a partir da lista) */
  parcelaInicial?: string | null;
  /** rola direto para o formulário de baixa */
  focoBaixa?: boolean;
}) {
  const qc = useQueryClient();
  const caps = useCapabilities();
  const podeBaixar = caps.includes("finance.settlement.create");
  const podeEstornar = caps.includes("finance.settlement.reverse");

  const detalhe = useQuery({
    queryKey: ["fin-title", id],
    queryFn: () => fetchFinTitle(id as string),
    enabled: !!id,
  });
  const contas = useQuery({
    queryKey: ["fin-accounts"],
    queryFn: fetchFinAccounts,
    enabled: !!id && podeBaixar,
  });

  const [parcela, setParcela] = React.useState("");
  const [conta, setConta] = React.useState("");
  const [valor, setValor] = React.useState("");
  const [referencia, setReferencia] = React.useState("");
  const [tarifa, setTarifa] = React.useState("");
  const [juros, setJuros] = React.useState("");
  const [desconto, setDesconto] = React.useState("");
  const [dataBaixa, setDataBaixa] = React.useState<Date | undefined>(() => new Date());
  const [forma, setForma] = React.useState("");
  const formas = useQuery({
    queryKey: ["fin-formas-baixa"],
    queryFn: () => fetchClassificacoes({}),
    staleTime: 300_000,
  });
  const [chave] = React.useState(() => crypto.randomUUID());
  const [estornando, setEstornando] = React.useState<string | null>(null);
  const [corrigindoEstorno, setCorrigindoEstorno] = React.useState<{ id: string; data: string } | null>(null);
  const [cancelando, setCancelando] = React.useState(false);
  const [editandoDescricao, setEditandoDescricao] = React.useState(false);
  const [editandoParcela, setEditandoParcela] = React.useState<FinInstallment | null>(null);
  const [reconhecendo, setReconhecendo] = React.useState(false);
  const [classificando, setClassificando] = React.useState(false);
  const [liquidando, setLiquidando] = React.useState<{ installmentId: string | null; saldoCents: number; descricao: string } | null>(null);

  const t = detalhe.data;
  const baixaRef = React.useRef<HTMLElement>(null);

  // abre já com a parcela escolhida e o saldo dela preenchido
  React.useEffect(() => {
    if (!t) return;
    const alvo = t.parcelas.find((p) => p.id === parcelaInicial) ?? t.parcelas.find((p) => saldoParcela(p) > 0);
    if (alvo) {
      setParcela(alvo.id);
      if (t.titulo.payment_method_id) setForma(t.titulo.payment_method_id);
      const sd = saldoParcela(alvo);
      if (sd > 0) setValor((sd / 100).toFixed(2).replace(".", ","));
    }
    if (focoBaixa) setTimeout(() => baixaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t?.titulo.id, parcelaInicial, focoBaixa]);

  const auditoria = useQuery({
    queryKey: ["fin-title-audit", id],
    enabled: !!id && !!t,
    queryFn: async () => {
      const ids = [id as string, ...(t?.parcelas ?? []).map((p) => p.id)];
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id, action, created_at, actor_id, payload")
        .in("entity_id", ids)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const baixar = useMutation({
    mutationFn: async () => {
      if (!t) throw new Error("Título não carregado.");
      if (!parcela) throw new Error("Escolha a parcela.");
      if (!conta) throw new Error("Escolha a conta.");
      const cents = reaisParaCentavos(valor);
      if (!cents || cents <= 0) throw new Error("Informe um valor maior que zero.");
      const tc = reaisParaCentavos(tarifa) ?? 0;
      const jc = reaisParaCentavos(juros) ?? 0;
      const dc = reaisParaCentavos(desconto) ?? 0;
      if (tc < 0 || jc < 0 || dc < 0) throw new Error("Tarifa, juros e desconto não podem ser negativos.");
      if (!dataBaixa) throw new Error("Informe a data do pagamento/recebimento.");
      const dataIso = format(dataBaixa, "yyyy-MM-dd");
      const hojeSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
      if (dataIso > hojeSP) throw new Error("A data da baixa não pode ser futura.");
      return registrarBaixa({
        tarifa_cents: tc,
        juros_cents: jc,
        desconto_cents: dc,
        direction: t.titulo.direction,
        financial_account_id: conta,
        valor_cents: cents,
        data: dataIso,
        ...(referencia.trim() ? { referencia: referencia.trim() } : {}),
        ...(forma ? { payment_method_id: forma } : {}),
        idempotency_key: `${chave}-${parcela}-${cents}-${tc}-${jc}-${dc}-${dataIso}`,
        alocacoes: [{ installment_id: parcela, valor_cents: cents }],
      });
    },
    onSuccess: (r) => {
      toast.success(r.repetido ? "Esta baixa já havia sido registrada." : "Baixa registrada.");
      setValor("");
      setTarifa("");
      setJuros("");
      setDesconto("");
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
      void qc.invalidateQueries({ queryKey: ["fin-titles"] });
      void qc.invalidateQueries({ queryKey: ["fin-overview"] });
      void qc.invalidateQueries({ queryKey: ["fin-accounts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const estornar = useMutation({
    mutationFn: async (v: { settlementId: string; motivo: string; data: string }) => {
      if (!v.motivo.trim()) throw new Error("Estorno exige motivo.");
      return estornarBaixa(v.settlementId, v.motivo.trim(), v.data || undefined);
    },
    onSuccess: () => {
      toast.success("Estorno registrado com lançamento compensatório.");
      setEstornando(null);
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
      void qc.invalidateQueries({ queryKey: ["fin-overview"] });
      void qc.invalidateQueries({ queryKey: ["fin-accounts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const editarParcela = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      if (!editandoParcela) throw new Error("Parcela não escolhida.");
      const cents = reaisParaCentavos(v["valor"] ?? "");
      if (!cents || cents <= 0) throw new Error("Informe um valor maior que zero.");
      return editarParcelaFin(editandoParcela.id, v["vencimento"] ?? "", cents, (v["motivo"] ?? "").trim());
    },
    onSuccess: () => {
      toast.success("Parcela alterada. A mudança ficou no histórico.", {
        description: "Se houver cobrança aberta no Asaas, ela recebe o mesmo vencimento e valor em até 1 minuto. Diferenças aparecem em Financeiro → Asaas.",
      });
      setEditandoParcela(null);
      void qc.invalidateQueries({ queryKey: ["asaas-espelho-diferencas"] });
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
      void qc.invalidateQueries({ queryKey: ["fin-titles"] });
      void qc.invalidateQueries({ queryKey: ["fin-pagar-receber"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const corrigirEstorno = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      if (!corrigindoEstorno) throw new Error("Estorno não escolhido.");
      return corrigirDataEstorno(corrigindoEstorno.id, v["data"] ?? "", v["motivo"] ?? "", corrigindoEstorno.data);
    },
    onSuccess: () => {
      toast.success("Data do estorno corrigida com histórico preservado.");
      setCorrigindoEstorno(null);
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
      void qc.invalidateQueries({ queryKey: ["fin-title-audit", id] });
      void qc.invalidateQueries({ queryKey: ["fin-overview"] });
      void qc.invalidateQueries({ queryKey: ["fin-accounts"] });
      void qc.invalidateQueries({ queryKey: ["fin-account-cockpit"] });
      void qc.invalidateQueries({ queryKey: ["fin-account-auditoria"] });
      void qc.invalidateQueries({ queryKey: ["fin-cashflow"] });
      void qc.invalidateQueries({ queryKey: ["fin-cashflow-detalhe"] });
      void qc.invalidateQueries({ queryKey: ["fin-pagar-receber"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const podeEditarDescricao = t
    ? caps.includes(t.titulo.direction === "payable" ? "finance.payable.manage" : "finance.receivable.manage")
    : false;
  const salvarDescricao = useMutation({
    mutationFn: async (v: Record<string, string>) => atualizarDescricaoTitulo(id as string, v["descricao"] ?? ""),
    onSuccess: () => {
      toast.success("Descrição alterada. O texto anterior ficou no histórico.");
      setEditandoDescricao(false);
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
      void qc.invalidateQueries({ queryKey: ["fin-title-audit", id] });
      void qc.invalidateQueries({ queryKey: ["fin-titles"] });
      void qc.invalidateQueries({ queryKey: ["fin-pagar-receber"] });
      void qc.invalidateQueries({ queryKey: ["fin-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancelar = useMutation({
    mutationFn: async (motivo: string) => {
      if (!motivo.trim()) throw new Error("Cancelamento exige motivo.");
      return cancelarTitulo(id as string, motivo.trim());
    },
    onSuccess: () => {
      toast.success("Título cancelado. O histórico permanece.");
      setCancelando(false);
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
      void qc.invalidateQueries({ queryKey: ["fin-titles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submeter = useMutation({
    mutationFn: async () => submeterTitulo(id as string),
    onSuccess: () => {
      toast.success("Título enviado para aprovação.");
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
      void qc.invalidateQueries({ queryKey: ["fin-titles"] });
      void qc.invalidateQueries({ queryKey: ["fin-pending"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reconhecer = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      const cents = reaisParaCentavos(v["reconhecido"] ?? "");
      if (cents === null || cents < 0) throw new Error("Valor reconhecido inválido.");
      const contest = reaisParaCentavos(v["contestado"] ?? "0");
      return registrarReconhecimento(id as string, cents, contest ?? 0, (v["motivo"] ?? "").trim());
    },
    onSuccess: () => {
      toast.success("Reconhecimento registrado.");
      setReconhecendo(false);
      void qc.invalidateQueries({ queryKey: ["fin-title", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const podeLiquidar = caps.includes("finance.receivable.manage");
  const saldoTitulo = (t?.parcelas ?? []).reduce((s, p) => s + Math.max(0, saldoParcela(p)), 0);
  const reconhecido = (t?.reconhecimentos ?? []).reduce((s, r) => s + r.reconhecido_cents, 0);
  const contestado = (t?.reconhecimentos ?? []).reduce((s, r) => s + r.contestado_cents, 0);

  return (
    <Sheet open={!!id} onOpenChange={onOpenChange}>
      <SheetContent className="admin-scope w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="break-words pr-8">{t ? t.titulo.descricao : "Título"}</SheetTitle>
          {t && podeEditarDescricao ? (
            <button
              type="button"
              className="self-start text-xs font-semibold text-primary underline-offset-2 hover:underline"
              onClick={() => setEditandoDescricao(true)}
            >
              Editar descrição
            </button>
          ) : null}
          <SheetDescription>
            {t
              ? `${t.titulo.numero ? `Nº ${t.titulo.numero} · ` : ""}${t.titulo.contraparte} · emissão ${dataBR(t.titulo.emissao)}`
              : "Carregando…"}
          </SheetDescription>
        </SheetHeader>

        {detalhe.isLoading && <Skeleton className="mt-6 h-40 w-full" />}
        {detalhe.error && <ErrorState message="Não foi possível abrir o título." />}

        {t && (
          <div className="mt-6 space-y-6 px-1 pb-10">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={t.titulo.status === "cancelado" ? "danger" : "success"}>
                {TITLE_STATUS_LABEL[t.titulo.status]}
              </StatusBadge>
              <span className="text-sm font-semibold text-ledger-text tabular-nums">
                {formatBRLFromCents(t.titulo.valor_cents)}
              </span>
              {t.titulo.documento && (
                <span className="text-sm text-ledger-muted">Doc. {t.titulo.documento}</span>
              )}
            </div>

            {t.titulo.direction === "receivable" && t.titulo.status !== "cancelado" && podeLiquidar && saldoTitulo > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line-soft px-3 py-2">
                <span className="text-sm text-ledger-muted">
                  Em aberto: <b className="tabular-nums text-ledger-text">{formatBRLFromCents(saldoTitulo)}</b>
                </span>
                <button type="button" className="admin-btn min-h-9 px-3 text-xs text-destructive"
                  onClick={() => setLiquidando({ installmentId: null, saldoCents: saldoTitulo, descricao: `${t.titulo.numero ? `Nº ${t.titulo.numero} · ` : ""}${t.titulo.contraparte}` })}>
                  Liquidar dívida
                </button>
              </div>
            ) : null}

            {/* 22/11: classificação compacta — recebimento de consultora já vem 3.1.1 + Comercial, sem confirmar nada */}
            <section className="rounded-[10px] border border-line-soft bg-cream-2 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                <span className="min-w-0 text-ledger-muted">
                  <span className="font-semibold text-ledger-text">{t.titulo.plano_label ?? "Sem conta contábil"}</span>
                  {" · "}
                  {t.titulo.centro_label ? t.titulo.centro_label.split(" · ").pop() : "sem centro de custo"}
                  {t.titulo.pendente_classificacao ? <span className="font-semibold text-amber-700"> · falta classificar</span> : null}
                </span>
                {(t.pode_classificar ?? false) && t.titulo.status !== "cancelado" ? (
                  <button type="button" className="text-xs font-semibold text-primary underline-offset-2 hover:underline" onClick={() => setClassificando(true)}>
                    Alterar
                  </button>
                ) : null}
              </div>
              <details className="mt-1 text-xs text-ledger-muted">
                <summary className="cursor-pointer select-none">Mais detalhes</summary>
                <p className="mt-1">
                  Entidade: {t.titulo.entidade_label ?? "—"} · Forma: {t.titulo.forma_label ?? "—"} · Conta prevista: {t.titulo.conta_label ?? "—"}
                </p>
              </details>
            </section>

            <ClassificarTituloDialog
              open={classificando}
              onOpenChange={setClassificando}
              tituloId={t.titulo.id}
              direction={t.titulo.direction}
              {...(t.titulo.updated_at ? { atualizadoEm: t.titulo.updated_at } : {})}
              exigeMotivo={t.baixas.length > 0}
              iniciais={{
                business_entity_id: t.titulo.business_entity_id ?? "",
                chart_account_id: t.titulo.chart_account_id ?? "",
                cost_center_id: t.titulo.cost_center_id ?? "",
                payment_method_id: t.titulo.payment_method_id ?? "",
                financial_account_id: t.titulo.financial_account_id ?? "",
              }}
            />

            <section>
              <p className="ledger-eyebrow">Parcelas</p>
              <ul className="mt-2 divide-y divide-line-soft border-y border-line-soft">
                {t.parcelas.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-sm font-medium text-ledger-text">
                      {p.numero}/{p.total_parcelas} · vence {dataBR(p.vencimento)}
                    </span>
                    <span className="flex items-center gap-2 text-sm tabular-nums text-ledger-muted">
                      {formatBRLFromCents(p.pago_cents)} de {formatBRLFromCents(p.valor_cents)} ·
                      saldo {formatBRLFromCents(saldoParcela(p))}
                      {t.titulo.status !== "cancelado" &&
                      caps.includes(t.titulo.direction === "payable" ? "finance.payable.manage" : "finance.receivable.manage") ? (
                        <button type="button" className="admin-btn min-h-9 px-3 text-xs" onClick={() => setEditandoParcela(p)}>
                          Editar
                        </button>
                      ) : null}
                      {t.titulo.direction === "receivable" && t.titulo.status !== "cancelado" && podeLiquidar && saldoParcela(p) > 0 && t.parcelas.length > 1 ? (
                        <button type="button" className="admin-btn min-h-9 px-3 text-xs text-destructive"
                          onClick={() => setLiquidando({ installmentId: p.id, saldoCents: saldoParcela(p), descricao: `Parcela ${p.numero}/${p.total_parcelas} · ${t.titulo.contraparte}` })}>
                          Liquidar
                        </button>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {podeBaixar && t.titulo.status !== "cancelado" && (
              <section ref={baixaRef} className="scroll-mt-4 rounded-[12px] border border-champagne/50 bg-cream-2 p-4">
                <p className="ledger-eyebrow">
                  {t.titulo.direction === "payable"
                    ? "Registrar pagamento"
                    : "Registrar recebimento"}
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <SmartSelect
                    options={t.parcelas.map((p) => ({
                      value: p.id,
                      label: `Parcela ${p.numero} — ${dataBR(p.vencimento)}`,
                      hint: `saldo ${formatBRLFromCents(saldoParcela(p))}`,
                    }))}
                    value={parcela}
                    onChange={setParcela}
                    placeholder="Parcela"
                  />
                  <SmartSelect
                    options={(contas.data ?? []).map((c) => ({ value: c.id, label: c.is_active ? c.nome : `${c.nome} (inativa · só data anterior a hoje)` }))}
                    value={conta}
                    onChange={setConta}
                    placeholder="Conta ou caixa"
                    emptyLabel="Nenhuma conta cadastrada"
                  />
                  <SmartSelect
                    options={(formas.data?.formas ?? []).map((f) => ({ value: f.id, label: f.nome }))}
                    value={forma}
                    onChange={setForma}
                    placeholder="Forma de pagamento (Pix, boleto, cheque…)"
                    emptyLabel="Nenhuma forma cadastrada"
                  />
                  <input
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    inputMode="decimal"
                    placeholder="Valor 0,00"
                    className={inputCls}
                  />
                  <input
                    value={referencia}
                    onChange={(e) => setReferencia(e.target.value)}
                    placeholder="Referência (opcional)"
                    className={inputCls}
                  />
                </div>
                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-ledger-muted">
                    Data do pagamento/recebimento
                  </label>
                  <DateField value={dataBaixa} onChange={setDataBaixa} toYear={new Date().getFullYear()} />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <input
                    value={tarifa}
                    onChange={(e) => setTarifa(e.target.value)}
                    inputMode="decimal"
                    placeholder="Tarifa R$"
                    aria-label="Tarifa"
                    className={inputCls}
                  />
                  <input
                    value={juros}
                    onChange={(e) => setJuros(e.target.value)}
                    inputMode="decimal"
                    placeholder="Juros R$"
                    aria-label="Juros"
                    className={inputCls}
                  />
                  <input
                    value={desconto}
                    onChange={(e) => setDesconto(e.target.value)}
                    inputMode="decimal"
                    placeholder="Desconto R$"
                    aria-label="Desconto"
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  className="admin-btn-primary mt-3"
                  disabled={baixar.isPending}
                  onClick={() => baixar.mutate()}
                >
                  {baixar.isPending ? "Gravando…" : "Gravar baixa"}
                </button>
              </section>
            )}

            {t.titulo.direction === "receivable" && t.titulo.status !== "cancelado" && (
              <CobrarAsaas
                tituloId={t.titulo.id}
                parcelas={t.parcelas.map((p) => ({ id: p.id, numero: p.numero, vencimento: p.vencimento, saldo: saldoParcela(p) }))}
              />
            )}

            {t.titulo.direction === "receivable" && podeLiquidar && <ReconferirAsaas titleId={t.titulo.id} />}

            <section>
              <p className="ledger-eyebrow">Baixas</p>
              {t.baixas.length === 0 ? (
                <EmptyState
                  title="Nenhuma baixa registrada"
                  description="Quando houver pagamento ou recebimento, ele aparece aqui com conta, data e valor."
                />
              ) : (
                <ul className="mt-2 divide-y divide-line-soft border-y border-line-soft">
                  {t.baixas.map((b, i) => (
                    <li
                      key={`${b.settlement_id}-${i}`}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <span className="text-sm font-medium text-ledger-text">
                        {dataBR(b.data)} · parcela {b.parcela} · {b.conta ?? "—"}
                        {b.estorno ? " · estorno" : b.ja_estornada ? " · estornada" : ""}
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="text-sm tabular-nums text-ledger-muted">
                          {formatBRLFromCents(b.valor_cents)}
                        </span>
                        {podeEstornar && b.estorno && (
                          <Button variant="outline" onClick={() => setCorrigindoEstorno({ id: b.settlement_id, data: b.data })}>Editar data</Button>
                        )}
                        {podeEstornar && !b.estorno && !b.ja_estornada && b.valor_cents > 0 && (
                          <button
                            type="button"
                            className="admin-btn"
                            onClick={() => setEstornando(b.settlement_id)}
                          >
                            Estornar
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {t.titulo.direction === "receivable" && (
              <section>
                <p className="ledger-eyebrow">Reconhecimento da dívida</p>
                <p className="mt-2 text-sm text-ledger-muted">
                  Reconhecido {formatBRLFromCents(reconhecido)} · contestado{" "}
                  {formatBRLFromCents(contestado)} · diferença sem reconhecimento{" "}
                  {formatBRLFromCents(Math.max(0, t.titulo.valor_cents - reconhecido - contestado))}
                </p>
                <button
                  type="button"
                  className="admin-btn mt-3"
                  onClick={() => setReconhecendo(true)}
                >
                  Registrar reconhecimento
                </button>
              </section>
            )}

            <section>
              <p className="ledger-eyebrow">Histórico do título</p>
              {t.eventos.length === 0 ? (
                <p className="mt-2 text-sm text-ledger-muted">Sem eventos registrados.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {t.eventos.map((ev) => (
                    <li key={ev.id} className="text-sm text-ledger-muted">
                      {formatDateTime(ev.created_at)} — {ev.evento === "descricao_alterada" ? "Descrição alterada" : ev.evento}
                      {ev.motivo ? ` (${ev.motivo})` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <p className="ledger-eyebrow">Auditoria</p>
              {auditoria.isLoading ? <Skeleton className="mt-2 h-16 w-full" /> : null}
              {auditoria.error ? (
                <p className="mt-2 text-sm text-ledger-muted">Sua permissão não inclui a trilha de auditoria.</p>
              ) : auditoria.data && auditoria.data.length === 0 ? (
                <p className="mt-2 text-sm text-ledger-muted">Sem registros de auditoria para este título.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line-soft border-y border-line-soft">
                  {(auditoria.data ?? []).map((a) => (
                    <li key={a.id} className="py-2 text-sm">
                      <span className="font-medium text-ledger-text">{rotuloAcao(a.action)}</span>
                      <span className="block text-xs text-ledger-muted">{formatDateTime(a.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {t.titulo.status !== "cancelado" && (
              <div className="flex flex-wrap gap-2">
                {t.titulo.status === "rascunho" && (
                  <button
                    type="button"
                    className="admin-btn-primary"
                    disabled={submeter.isPending}
                    onClick={() => submeter.mutate()}
                  >
                    Enviar para aprovação
                  </button>
                )}
                <button type="button" className="admin-btn" onClick={() => setCancelando(true)}>
                  Cancelar título
                </button>
              </div>
            )}
          </div>
        )}
        <LiquidarDividaDialog
          alvo={liquidando && t ? { titleId: t.titulo.id, installmentId: liquidando.installmentId, descricao: liquidando.descricao, saldoCents: liquidando.saldoCents } : null}
          onOpenChange={(v) => !v && setLiquidando(null)}
        />

        <PedirDadosDialog
          open={!!estornando}
          titulo="Estornar baixa"
          descricao="O estorno gera lançamento compensatório na data escolhida e fica registrado no histórico."
          campos={[
            { nome: "data", rotulo: "Data do estorno", tipo: "data", obrigatorio: true, padrao: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()) },
            { nome: "motivo", rotulo: "Motivo do estorno", tipo: "area", obrigatorio: true },
          ]}
          confirmar="Estornar"
          onOpenChange={(v) => !v && setEstornando(null)}
          onConfirmar={(vals) =>
            estornar.mutate({
              settlementId: estornando as string,
              motivo: vals["motivo"] ?? "",
              data: vals["data"] ?? "",
            })
          }
        />

        <PedirDadosDialog
          open={!!editandoParcela}
          titulo={editandoParcela ? `Editar parcela ${editandoParcela.numero}/${editandoParcela.total_parcelas}` : "Editar parcela"}
          descricao="Muda vencimento e valor. Parcela já paga só muda o vencimento; o total do título é recalculado."
          campos={[
            { nome: "vencimento", rotulo: "Vencimento", tipo: "data", obrigatorio: true, padrao: editandoParcela?.vencimento ?? "" },
            { nome: "valor", rotulo: "Valor (R$)", tipo: "valor", obrigatorio: true, padrao: editandoParcela ? (editandoParcela.valor_cents / 100).toFixed(2).replace(".", ",") : "" },
            { nome: "motivo", rotulo: "Motivo", tipo: "area", obrigatorio: true },
          ]}
          confirmar="Salvar parcela"
          onOpenChange={(v) => !v && setEditandoParcela(null)}
          onConfirmar={(vals) => editarParcela.mutate(vals)}
        />

        <PedirDadosDialog
          open={!!corrigindoEstorno}
          titulo="Editar data do estorno"
          descricao="A correção preserva valores, vínculos e a data anterior no histórico."
          campos={[
            { nome: "data", rotulo: "Data do estorno", tipo: "data", obrigatorio: true, padrao: corrigindoEstorno?.data ?? "" },
            { nome: "motivo", rotulo: "Motivo da correção", tipo: "area", obrigatorio: true },
          ]}
          confirmar="Salvar data do estorno"
          onOpenChange={(v) => !v && setCorrigindoEstorno(null)}
          onConfirmar={(vals) => corrigirEstorno.mutate(vals)}
        />

        <PedirDadosDialog
          open={editandoDescricao}
          titulo="Editar descrição"
          descricao="Muda só o texto do título. Valor, vencimento, baixas e classificação continuam iguais, e o texto anterior fica no histórico."
          campos={[
            { nome: "descricao", rotulo: "Descrição", tipo: "texto", obrigatorio: true, padrao: t?.titulo.descricao ?? "" },
          ]}
          confirmar="Salvar descrição"
          onOpenChange={setEditandoDescricao}
          onConfirmar={(vals) => salvarDescricao.mutate(vals)}
        />

        <PedirDadosDialog
          open={cancelando}
          titulo="Cancelar título"
          descricao="O título deixa de ser cobrado, mas o histórico permanece."
          campos={[
            { nome: "motivo", rotulo: "Motivo do cancelamento", tipo: "area", obrigatorio: true },
          ]}
          confirmar="Cancelar título"
          onOpenChange={setCancelando}
          onConfirmar={(vals) => cancelar.mutate(vals["motivo"] ?? "")}
        />

        <PedirDadosDialog
          open={reconhecendo}
          titulo="Registrar reconhecimento"
          descricao="Informe quanto a contraparte reconhece e quanto contesta."
          campos={[
            {
              nome: "reconhecido",
              rotulo: "Valor reconhecido (R$)",
              tipo: "valor",
              obrigatorio: true,
            },
            { nome: "contestado", rotulo: "Valor contestado (R$)", tipo: "valor", padrao: "0" },
            { nome: "motivo", rotulo: "Motivo", tipo: "area" },
          ]}
          onOpenChange={setReconhecendo}
          onConfirmar={(vals) => reconhecer.mutate(vals)}
        />
      </SheetContent>
    </Sheet>
  );
}
