import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Plus, Search, Undo2 } from "lucide-react";
import { AreaFinanceiraGuard } from "@/components/admin/financeiro/FinanceiroShell";
import { EmptyState, ErrorState, Panel, Skeleton, StatusBadge, formatBRLFromCents } from "@/components/admin/ui";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { DateField } from "@/components/premium/DateField";
import { useCapabilities } from "@/lib/capabilities";
import { supabase } from "@/integrations/supabase/client";
import { buscarContrapartes, fetchFinAccounts, reaisParaCentavos } from "@/lib/financeiro";
import {
  STATUS_CHEQUE,
  desfazerCheque,
  fetchCheques,
  ligarChequeABaixa,
  mudarCheque,
  registrarCheque,
  type Cheque,
  type StatusCheque,
} from "@/lib/financeiro-cheques";

export const Route = createFileRoute("/_authenticated/admin/financeiro/cheques")({
  component: () => (
    <AreaFinanceiraGuard capacidade="finance.bank.view">
      <Cheques />
    </AreaFinanceiraGuard>
  ),
  head: () => ({ meta: [{ title: "Carteira de cheques — Financeiro Lardan" }] }),
});

const inputCls =
  "h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-sm font-medium text-ledger-text shadow-sm outline-none placeholder:font-normal placeholder:text-ledger-muted focus:border-champagne focus:ring-2 focus:ring-champagne/25";
const btn2 =
  "inline-flex h-9 items-center rounded-[10px] border border-line bg-surface px-3 text-xs font-semibold text-ledger-text hover:bg-cream-2";
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dataBR = (d: string) => new Intl.DateTimeFormat("pt-BR").format(new Date(`${d}T12:00:00`));
const TOM: Record<StatusCheque, "success" | "neutral" | "warning" | "danger"> = {
  em_maos: "warning",
  repassado: "neutral",
  depositado: "neutral",
  compensado: "success",
  devolvido: "danger",
  cancelado: "neutral",
};
const FILTROS: (StatusCheque | "")[] = ["", "em_maos", "repassado", "depositado", "compensado", "devolvido"];

function usePessoas() {
  const [termo, setTermo] = React.useState("");
  const q = useQuery({ queryKey: ["contrapartes", termo], queryFn: () => buscarContrapartes(termo) });
  return { setTermo, loading: q.isFetching, options: (q.data ?? []).map((p) => ({ value: p.id, label: p.nome })) };
}

function Cheques() {
  const podeGerir = useCapabilities().includes("finance.bank.manage");
  const [status, setStatus] = React.useState<StatusCheque | "">("em_maos");
  const [busca, setBusca] = React.useState("");
  const [q, setQ] = React.useState("");
  const [novo, setNovo] = React.useState(false);
  React.useEffect(() => {
    const t = setTimeout(() => setQ(busca.trim()), 350);
    return () => clearTimeout(t);
  }, [busca]);
  const lista = useQuery({
    queryKey: ["fin-cheques", status, q],
    queryFn: () => fetchCheques(status || null, q || null),
  });
  const r = lista.data?.resumo ?? {};

  return (
    <div className="space-y-6">
      <Panel
        title="Carteira de cheques"
        action={
          podeGerir ? (
            <button type="button" className="admin-btn-primary" onClick={() => setNovo((v) => !v)}>
              <Plus aria-hidden className="size-4" /> Receber cheque
            </button>
          ) : undefined
        }
      >
        <p className="mb-4 text-sm text-ledger-muted">
          Cheque não é saldo de banco: fica em mãos até ser repassado ou depositado. Marcar Depositado ou Compensado
          não lança dinheiro: ele entra no banco só pela conciliação do extrato, na baixa do título. Quando essa baixa
          acontece, o cheque depositado ligado ao título vira Compensado sozinho.
        </p>
        {(() => {
          const a = lista.data?.alertas;
          const itens = [
            a?.entrada_duplicada ? `${a.entrada_duplicada} compensação(ões) antiga(s) lançaram entrada sem título no banco` : null,
            a?.deposito_parado ? `${a.deposito_parado} depositado(s) há mais de 3 dias úteis sem liberação` : null,
            a?.bom_para_vencido ? `${a.bom_para_vencido} em mãos com "bom para" vencido` : null,
          ].filter(Boolean);
          return itens.length ? (
            <p className="mb-4 flex items-start gap-2 rounded-[12px] border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {itens.join(" · ")}
            </p>
          ) : null;
        })()}
        <div className="grid gap-3 sm:grid-cols-5">
          {(["em_maos", "repassado", "depositado", "compensado", "devolvido"] as StatusCheque[]).map((s) => (
            <div key={s} className="rounded-[12px] border border-line-soft bg-cream-2 p-3">
              <p className="text-xs text-ledger-muted">{STATUS_CHEQUE[s]}</p>
              <p className="text-lg font-bold tabular-nums">{formatBRLFromCents(r[s]?.total_cents ?? 0)}</p>
              <p className="text-xs text-ledger-muted">{r[s]?.qtd ?? 0} cheque(s)</p>
            </div>
          ))}
        </div>
      </Panel>

      {novo && podeGerir && <NovoCheque onDone={() => setNovo(false)} />}

      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {FILTROS.map((s) => (
            <button
              key={s || "todos"}
              type="button"
              onClick={() => setStatus(s)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                status === s ? "border-champagne bg-surface shadow-sm" : "border-line-soft bg-cream-2 text-ledger-muted"
              }`}
            >
              {s ? STATUS_CHEQUE[s] : "Todos"}
            </button>
          ))}
          <label className="relative ml-auto w-full sm:w-72">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ledger-muted" />
            <input className={`${inputCls} pl-9`} placeholder="Número, emitente ou para quem" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </label>
        </div>
        {lista.isLoading && <Skeleton className="h-24 w-full" />}
        {lista.error && <ErrorState message={(lista.error as Error).message} />}
        {lista.data && lista.data.linhas.length === 0 && (
          <EmptyState title="Sem cheques" description="Nenhum cheque nesta situação." />
        )}
        <ul className="divide-y divide-line-soft">
          {lista.data?.linhas.map((c) => <LinhaCheque key={c.id} c={c} podeGerir={podeGerir} />)}
        </ul>
      </Panel>
    </div>
  );
}

function NovoCheque({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const pessoas = usePessoas();
  const [f, setF] = React.useState<Record<string, string>>({});
  const [bomPara, setBomPara] = React.useState<Date | undefined>();
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const salvar = useMutation({
    mutationFn: () =>
      registrarCheque({
        ...f,
        valor_cents: reaisParaCentavos(f["valor"] ?? "") ?? 0,
        bom_para: bomPara ? iso(bomPara) : "",
      }),
    onSuccess: () => {
      toast.success("Cheque registrado em mãos.");
      void qc.invalidateQueries({ queryKey: ["fin-cheques"] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Panel title="Receber cheque">
      <div className="grid gap-3 sm:grid-cols-3">
        <input className={inputCls} placeholder="Número do cheque *" onChange={set("numero")} />
        <input className={inputCls} placeholder="Banco" onChange={set("banco")} />
        <div className="grid grid-cols-2 gap-3">
          <input className={inputCls} placeholder="Agência" onChange={set("agencia")} />
          <input className={inputCls} placeholder="Conta" onChange={set("conta")} />
        </div>
        <input className={inputCls} placeholder="Emitente (nome no cheque) *" onChange={set("emitente_nome")} />
        <input className={inputCls} inputMode="numeric" maxLength={18} placeholder="CPF/CNPJ do emitente" onChange={set("emitente_doc")} />
        <SmartSelect
          options={pessoas.options}
          value={f["recebido_de_party_id"] ?? ""}
          onChange={(v) => setF((p) => ({ ...p, recebido_de_party_id: v }))}
          onSearch={pessoas.setTermo}
          loading={pessoas.loading}
          placeholder="Recebido de (cadastro)"
        />
        <input className={inputCls} inputMode="decimal" placeholder="Valor 0,00 *" onChange={set("valor")} />
        <DateField value={bomPara} onChange={setBomPara} placeholder="Bom para *" />
        <input className={inputCls} placeholder="Observação" onChange={set("observacao")} />
      </div>
      <button type="button" className="admin-btn-primary mt-3" disabled={salvar.isPending} onClick={() => salvar.mutate()}>
        {salvar.isPending ? "Gravando…" : "Registrar em mãos"}
      </button>
    </Panel>
  );
}

function LinhaCheque({ c, podeGerir }: { c: Cheque; podeGerir: boolean }) {
  const qc = useQueryClient();
  const [acao, setAcao] = React.useState<StatusCheque | null>(null);
  const [party, setParty] = React.useState("");
  const [nome, setNome] = React.useState("");
  const [conta, setConta] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const [dataComp, setDataComp] = React.useState<Date | undefined>(() => new Date());
  const [parcelaComp, setParcelaComp] = React.useState("");
  const [desfazer, setDesfazer] = React.useState(false);
  const [ligar, setLigar] = React.useState(false);
  const [tituloNum, setTituloNum] = React.useState("");
  const pessoas = usePessoas();
  const contas = useQuery({ queryKey: ["fin-accounts"], queryFn: fetchFinAccounts, enabled: acao === "depositado" || acao === "compensado" });
  // 0448: ao depositar, o título em aberto que o cheque paga (a conciliação baixa e compensa sozinha);
  // ao compensar à mão, só título já quitado pela conciliação (compensar não lança dinheiro)
  const parcelas = useQuery({
    queryKey: ["cheque-parcelas", c.id, c.valor_cents, acao],
    enabled: (acao === "compensado" || acao === "depositado") && !c.installment_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_installments")
        .select("id, numero, total_parcelas, vencimento, valor_cents, settlement_status, financial_titles!inner(descricao, numero, direction, status)")
        .eq("valor_cents", c.valor_cents)
        .eq("financial_titles.direction", "receivable")
        .in("financial_titles.status", ["ativo", "aprovado"])
        .in("settlement_status", acao === "compensado" ? ["liquidado"] : ["nao_liquidado", "parcial"])
        .order("vencimento")
        .limit(30);
      if (error) throw error;
      return (data ?? []) as unknown as {
        id: string; numero: number; total_parcelas: number; vencimento: string;
        financial_titles: { descricao: string; numero: string | null };
      }[];
    },
  });
  const mudar = useMutation({
    mutationFn: (para: StatusCheque) => {
      if (para === "compensado" && !dataComp) throw new Error("Informe a data em que o cheque compensou.");
      return mudarCheque(c.id, para, {
        party_id: party,
        nome,
        account_id: conta,
        motivo,
        ...(para === "compensado" ? { data: iso(dataComp as Date) } : {}),
        ...((para === "compensado" || para === "depositado") && parcelaComp ? { installment_id: parcelaComp } : {}),
      });
    },
    onSuccess: (_r, para) => {
      toast.success(para === "compensado" ? "Cheque marcado como compensado (sem lançar dinheiro: ele entrou pela conciliação)." : "Cheque atualizado.");
      void qc.invalidateQueries({ queryKey: ["fin-accounts"] });
      setAcao(null);
      void qc.invalidateQueries({ queryKey: ["fin-cheques"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const voltar = useMutation({
    mutationFn: () => desfazerCheque(c.id, motivo),
    onSuccess: (r) => {
      toast.success(r.estorno_movimento || r.estorno_baixa
        ? `Desfeito: voltou para ${STATUS_CHEQUE[r.status]} e a entrada da compensação foi estornada.`
        : `Desfeito: voltou para ${STATUS_CHEQUE[r.status]}.`);
      setDesfazer(false); setMotivo("");
      void qc.invalidateQueries({ queryKey: ["fin-cheques"] }); void qc.invalidateQueries({ queryKey: ["fin-accounts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const ligarBaixa = useMutation({
    mutationFn: () => ligarChequeABaixa(c.id, tituloNum, motivo),
    onSuccess: (r) => {
      toast.success(`Entrada duplicada estornada. O cheque fica ligado ao título ${r.titulo}.`);
      setLigar(false); setMotivo("");
      void qc.invalidateQueries({ queryKey: ["fin-cheques"] }); void qc.invalidateQueries({ queryKey: ["fin-accounts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const duplicada = !!c.alerta && c.status === "compensado";
  const proximas: Partial<Record<StatusCheque, StatusCheque[]>> = {
    em_maos: ["repassado", "depositado", "devolvido", "cancelado"],
    depositado: ["compensado", "devolvido"],
    repassado: ["devolvido"],
    devolvido: ["em_maos"],
  };
  const rotulo: Record<string, string> = {
    repassado: "Repassar",
    depositado: "Depositar",
    compensado: "Compensou",
    devolvido: "Devolvido",
    cancelado: "Cancelar",
    em_maos: "Voltou para mãos",
  };
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-ledger-text">
            Nº {c.numero} · {c.emitente_nome}
            {c.emitente_doc ? <span className="ml-1 text-xs text-ledger-muted">{c.emitente_doc}</span> : null}
          </p>
          <p className="text-xs text-ledger-muted">
            {[c.banco, c.agencia && `Ag. ${c.agencia}`, c.conta && `C/C ${c.conta}`].filter(Boolean).join(" · ")}
            {` · bom para ${dataBR(c.bom_para)} · recebido em ${dataBR(c.recebido_em)}`}
            {c.recebido_de ? ` de ${c.recebido_de}` : ""}
            {c.repassado_para ? ` · passado para ${c.repassado_para}` : ""}
            {c.conta_deposito ? ` · depositado em ${c.conta_deposito}` : ""}
            {c.titulo ? ` · título ${c.titulo}${c.titulo_quitado ? " (quitado)" : " (em aberto)"}` : ""}
          </p>
          {c.alerta && (
            <p className={`mt-1 flex items-start gap-1.5 text-xs font-semibold ${duplicada ? "text-red-700" : "text-amber-700"}`}>
              <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" /> {c.alerta}
            </p>
          )}
        </div>
        <span className="flex items-center gap-3">
          <StatusBadge tone={TOM[c.status]}>{STATUS_CHEQUE[c.status]}</StatusBadge>
          <span className="font-semibold tabular-nums">{formatBRLFromCents(c.valor_cents)}</span>
        </span>
      </div>
      {podeGerir && ((proximas[c.status]?.length ?? 0) > 0 || c.pode_desfazer) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {(proximas[c.status] ?? []).map((p) => (
            <button key={p} type="button" className={btn2} onClick={() => { setAcao(acao === p ? null : p); setDesfazer(false); setLigar(false); }}>
              {rotulo[p]}
            </button>
          ))}
          {c.pode_desfazer && (
            <button type="button" className={btn2} onClick={() => { setDesfazer((v) => !v); setAcao(null); setLigar(false); }}>
              <Undo2 aria-hidden className="mr-1 size-3.5" /> {c.status === "compensado" ? "Desfazer compensação" : "Desfazer depósito"}
            </button>
          )}
          {duplicada && (
            <button type="button" className={btn2} onClick={() => { setLigar((v) => !v); setAcao(null); setDesfazer(false); }}>
              Estornar entrada duplicada
            </button>
          )}
        </div>
      )}
      {desfazer && (
        <div className="mt-3 grid gap-3 rounded-[12px] border border-line-soft bg-cream-2 p-3 sm:grid-cols-3">
          <p className="text-xs font-medium text-ledger-muted sm:col-span-3">
            {c.status === "compensado"
              ? "Volta para Depositado. Se a compensação antiga lançou dinheiro sozinha, ele é estornado (lançamento contrário na mesma data). A baixa do título feita pela conciliação não muda."
              : "Volta para Em mãos. Nada de dinheiro é mexido."}
          </p>
          <input className={`${inputCls} sm:col-span-2`} placeholder="Motivo (obrigatório)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button type="button" className="admin-btn-primary" disabled={voltar.isPending || !motivo.trim()} onClick={() => voltar.mutate()}>
            {voltar.isPending ? "Desfazendo…" : "Confirmar"}
          </button>
        </div>
      )}
      {ligar && (
        <div className="mt-3 grid gap-3 rounded-[12px] border border-line-soft bg-cream-2 p-3 sm:grid-cols-3">
          <p className="text-xs font-medium text-ledger-muted sm:col-span-3">
            Use quando a liberação do depósito já foi conciliada na baixa do título: estorna só a entrada que a compensação
            lançou a mais (mesma data e conta). O título continua quitado, a conciliação e a DRE não mudam.
          </p>
          <input className={inputCls} placeholder="Nº do título (ex.: 2026-022365)" value={tituloNum} onChange={(e) => setTituloNum(e.target.value)} />
          <input className={inputCls} placeholder="Motivo (obrigatório)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button type="button" className="admin-btn-primary" disabled={ligarBaixa.isPending || !motivo.trim() || !tituloNum.trim()} onClick={() => ligarBaixa.mutate()}>
            {ligarBaixa.isPending ? "Estornando…" : "Estornar a duplicada"}
          </button>
        </div>
      )}
      {acao && (
        <div className="mt-3 grid gap-3 rounded-[12px] border border-line-soft bg-cream-2 p-3 sm:grid-cols-3">
          {acao === "repassado" && (
            <>
              <SmartSelect options={pessoas.options} value={party} onChange={setParty} onSearch={pessoas.setTermo} loading={pessoas.loading} placeholder="Para quem (cadastro)" />
              <input className={inputCls} placeholder="ou nome, se não tiver cadastro" value={nome} onChange={(e) => setNome(e.target.value)} />
            </>
          )}
          {acao === "depositado" && (
            <>
              <SmartSelect
                options={(contas.data ?? []).filter((a) => a.is_active).map((a) => ({ value: a.id, label: a.nome }))}
                value={conta}
                onChange={setConta}
                placeholder="Conta do depósito"
              />
              {!c.installment_id && (
                <SmartSelect
                  options={(parcelas.data ?? []).map((p) => ({
                    value: p.id,
                    label: `${p.financial_titles.descricao} · ${p.numero}/${p.total_parcelas}`,
                    hint: `vence ${dataBR(p.vencimento)}${p.financial_titles.numero ? ` · nº ${p.financial_titles.numero}` : ""}`,
                  }))}
                  value={parcelaComp}
                  onChange={setParcelaComp}
                  loading={parcelas.isLoading}
                  placeholder="Título que este cheque paga"
                  searchPlaceholder="Buscar pela descrição"
                />
              )}
              <p className="text-xs font-medium text-ledger-muted sm:col-span-3">
                Depositar não lança dinheiro. Quando a liberação aparecer no extrato, concilie na baixa do título: o cheque vira Compensado sozinho.
              </p>
            </>
          )}
          {acao === "compensado" && (
            <>
              <DateField value={dataComp} onChange={setDataComp} placeholder="Data que compensou *" />
              <SmartSelect
                options={(contas.data ?? []).filter((a) => a.is_active).map((a) => ({ value: a.id, label: a.nome }))}
                value={conta}
                onChange={setConta}
                placeholder={c.conta_deposito ? `Conta: ${c.conta_deposito}` : "Conta onde compensou *"}
              />
              {!c.installment_id && (
                <SmartSelect
                  options={(parcelas.data ?? []).map((p) => ({
                    value: p.id,
                    label: `${p.financial_titles.descricao} · ${p.numero}/${p.total_parcelas}`,
                    hint: `vence ${dataBR(p.vencimento)}${p.financial_titles.numero ? ` · nº ${p.financial_titles.numero}` : ""}`,
                  }))}
                  value={parcelaComp}
                  onChange={setParcelaComp}
                  loading={parcelas.isLoading}
                  placeholder="Título já quitado que ele pagou"
                  searchPlaceholder="Buscar pela descrição"
                />
              )}
              <p className="text-xs font-medium text-ledger-muted sm:col-span-3">
                Compensar NÃO lança dinheiro no banco. O dinheiro entra pela conciliação do extrato na baixa do título; se o
                título ainda está em aberto, concilie a liberação na Mesa e o cheque compensa sozinho. Cheque antigo sem
                título: escreva o motivo.
              </p>
            </>
          )}
          <input className={inputCls} placeholder={acao === "devolvido" || acao === "cancelado" ? "Motivo (obrigatório)" : acao === "compensado" && !c.installment_id && !parcelaComp ? "Motivo (cheque sem título)" : "Observação"} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button type="button" className="admin-btn-primary" disabled={mudar.isPending} onClick={() => mudar.mutate(acao)}>
            Confirmar
          </button>
        </div>
      )}
    </li>
  );
}
