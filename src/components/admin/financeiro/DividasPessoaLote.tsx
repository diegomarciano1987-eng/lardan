/**
 * 0498 (Daniel, 10/12/2026): a mesma pessoa pagou em 2, 3 ou mais Pix/TED de valores diferentes.
 * Marca as entradas no extrato, escolhe a pessoa e abate tudo de uma vez das dívidas dela, da mais antiga
 * para a mais nova. O saldo que sobrar continua em aberto; nenhuma cobrança nova é criada por aqui.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ListChecks } from "lucide-react";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { Skeleton, formatBRLFromCents } from "@/components/admin/ui";
import { useCapabilities } from "@/lib/capabilities";
import { reaisParaCentavos } from "@/lib/financeiro";
import { conciliar, type LinhaExtratoRow } from "@/lib/conciliacao";
import { contrapartesMesa, dividasDaPessoa, distribuirPorAntiguidade, papeisTexto, planoPorDocumento } from "@/lib/mesa-conciliacao";
import { CriarTituloCobrancaAsaas, type CobrancaSemTitulo } from "@/components/admin/financeiro/CriarTituloCobrancaAsaas";

const dataBR = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR");
const emReais = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const inputCls = "h-9 rounded-lg border border-line-soft bg-background px-2 text-right text-sm tabular-nums";

export function DividasPessoaLote({ linhas, onFeito }: { linhas: LinhaExtratoRow[]; onFeito: () => void }) {
  const qc = useQueryClient();
  const caps = useCapabilities();
  const podeCriar = caps.includes("finance.receivable.manage");
  const ids = React.useMemo(() => linhas.map((l) => l.id).sort(), [linhas]);
  const soma = linhas.reduce((t, l) => t + ((l.valor_cents ?? 0) - l.conciliado_cents), 0);
  const [party, setParty] = React.useState("");
  const [busca, setBusca] = React.useState("");
  const [valores, setValores] = React.useState<Record<string, string>>({});
  const [criando, setCriando] = React.useState<CobrancaSemTitulo | null>(null);

  // Pix com CPF no histórico: já sugere a pessoa (só quando há um cadastro)
  const porDoc = useQuery({
    queryKey: ["mesa-lote-por-documento", ids],
    queryFn: async () => {
      for (const id of ids) {
        const p = await planoPorDocumento(id).catch(() => null);
        if (p?.party_id) return { id: p.party_id, nome: p.party_nome ?? "", code: p.party_code ?? "" };
      }
      return null;
    },
  });
  React.useEffect(() => { if (porDoc.data && !party) setParty(porDoc.data.id); }, [porDoc.data, party]);

  const contrapartes = useQuery({ queryKey: ["mesa-contrapartes", busca], queryFn: () => contrapartesMesa(busca) });
  const dividas = useQuery({ queryKey: ["mesa-dividas-pessoa", party], queryFn: () => dividasDaPessoa(party), enabled: !!party });
  const opcoes = React.useMemo(() => {
    const lista = (contrapartes.data ?? []).map((c) => ({ value: c.id, label: c.nome, hint: papeisTexto(c.papeis) || c.code }));
    const fixa = dividas.data ? { value: dividas.data.party_id, label: dividas.data.party_nome, hint: dividas.data.party_code ?? "" }
      : porDoc.data ? { value: porDoc.data.id, label: porDoc.data.nome, hint: porDoc.data.code } : null;
    return fixa && !lista.some((o) => o.value === fixa.value) ? [fixa, ...lista] : lista;
  }, [contrapartes.data, dividas.data, porDoc.data]);

  const parcelas = dividas.data?.parcelas ?? [];
  const semTitulo = dividas.data?.sem_titulo ?? [];
  const alocado = parcelas.reduce((t, p) => t + (reaisParaCentavos(valores[p.installment_id] ?? "") ?? 0), 0);
  const falta = soma - alocado;
  const totalAberto = parcelas.filter((p) => !p.em_acordo).reduce((t, p) => t + p.aberto_cents, 0);
  const acima = parcelas.some((p) => (reaisParaCentavos(valores[p.installment_id] ?? "") ?? 0) > p.aberto_cents);

  const distribuir = () => {
    const d = distribuirPorAntiguidade(soma, parcelas);
    setValores(Object.fromEntries(Object.entries(d.alocacoes).map(([k, v]) => [k, emReais(v)])));
    if (d.sobra > 0) toast.message(`As dívidas em aberto somam menos que as entradas: sobram ${formatBRLFromCents(d.sobra)} sem destino.`);
  };
  // escolheu a pessoa: já propõe a distribuição (a pessoa confere e pode mudar antes de confirmar)
  React.useEffect(() => {
    if (!dividas.data) return;
    const d = distribuirPorAntiguidade(soma, dividas.data.parcelas);
    setValores(Object.fromEntries(Object.entries(d.alocacoes).map(([k, v]) => [k, emReais(v)])));
  }, [dividas.data, soma]);

  const aplicar = useMutation({
    mutationFn: async () => {
      const alocacoes = parcelas
        .map((p) => ({ installment_id: p.installment_id, valor_cents: reaisParaCentavos(valores[p.installment_id] ?? "") ?? 0 }))
        .filter((a) => a.valor_cents > 0);
      if (!alocacoes.length) throw new Error("Informe quanto abater em pelo menos uma dívida.");
      return conciliar({
        line_ids: ids, alocacoes,
        observacao: `${ids.length} entradas do extrato abatidas da dívida de ${dividas.data?.party_nome ?? "pessoa"}`,
        idempotency_key: `lote-pessoa:${ids.join(",")}:${JSON.stringify(alocacoes)}`,
      });
    },
    onSuccess: () => {
      const ficou = totalAberto - alocado;
      toast.success(`${linhas.length === 1 ? "Entrada abatida" : `${linhas.length} entradas abatidas`} (${formatBRLFromCents(alocado)}). ${ficou > 0 ? `Saldo que continua em aberto: ${formatBRLFromCents(ficou)}.` : "Dívida quitada."}`);
      void qc.invalidateQueries({ queryKey: ["mesa-dividas-pessoa"] });
      void qc.invalidateQueries({ queryKey: ["cob"] });
      onFeito();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-3" data-testid="lote-dividas-pessoa">
      <div>
        <p className="ledger-eyebrow">De quem são estas entradas</p>
        <div className="mt-1.5">
          <SmartSelect options={opcoes} value={party} onChange={(v) => { setParty(v); setValores({}); }} onSearch={setBusca}
            loading={contrapartes.isFetching} placeholder="Buscar consultora, cliente…" searchPlaceholder="Nome ou código" />
        </div>
      </div>

      {!party && <p className="text-sm text-ledger-muted">Escolha a pessoa para ver as dívidas dela em aberto.</p>}
      {party && dividas.isLoading && <Skeleton className="h-24 w-full" />}
      {dividas.error && <p className="text-sm text-destructive">{(dividas.error as Error).message}</p>}

      {dividas.data && (
        <>
          {dividas.data.judicial && (
            <p className="rounded-[10px] border border-bronze/40 bg-bronze/10 p-3 text-xs text-ledger-text">
              Esta pessoa tem acordo ou dívida judicial em aberto. Se o dinheiro é de acordo ou alvará, use "Acordo judicial / alvará".
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="ledger-eyebrow">Dívidas em aberto · {formatBRLFromCents(totalAberto)}</p>
            {parcelas.length > 0 && (
              <button type="button" className="admin-btn min-h-8 px-2.5 text-xs" onClick={distribuir} data-testid="btn-distribuir-lote">
                <ListChecks aria-hidden className="mr-1 size-3.5" /> Da mais antiga para a mais nova
              </button>
            )}
          </div>
          {parcelas.length === 0 && semTitulo.length === 0 && <p className="text-sm text-ledger-muted">Esta pessoa não tem dívida em aberto.</p>}
          <ul className="space-y-2">
            {parcelas.map((p) => (
              <li key={p.installment_id} className="rounded-[10px] border border-line-soft p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ledger-text">{p.titulo_numero ? `${p.titulo_numero} · ` : ""}{p.titulo}</p>
                    <p className="text-xs text-ledger-muted">
                      vence {dataBR(p.vencimento)} · em aberto {formatBRLFromCents(p.aberto_cents)}
                      {p.em_acordo ? " · em acordo (abata pelo acordo)" : ""}
                    </p>
                    {p.cobranca_asaas_cents ? (
                      <p className="text-xs font-medium text-asaas">Tem cobrança no Asaas de {formatBRLFromCents(p.cobranca_asaas_cents)}: depois do abatimento ela é trocada pelo saldo.</p>
                    ) : null}
                  </div>
                  <input value={valores[p.installment_id] ?? ""} disabled={p.em_acordo}
                    onChange={(e) => setValores((v) => ({ ...v, [p.installment_id]: e.target.value }))}
                    inputMode="decimal" placeholder="0,00" aria-label={`Valor a abater de ${p.titulo}`} className={`${inputCls} w-28`} />
                </div>
              </li>
            ))}
            {semTitulo.map((c) => (
              <li key={c.charge_id} className="rounded-[10px] border border-asaas/50 bg-asaas/5 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ledger-text">Cobrança do Asaas sem título · {formatBRLFromCents(c.valor_cents)}</p>
                    <p className="text-xs text-ledger-muted">{c.vencimento ? `vence ${dataBR(c.vencimento)} · ` : ""}{c.descricao ?? c.external_id}</p>
                  </div>
                  {c.acordo ? <span className="text-xs text-ledger-muted">Cobrança de acordo</span> : podeCriar ? (
                    <button type="button" data-testid="btn-criar-divida-lote"
                      className="rounded-[8px] border border-asaas px-2.5 py-1 text-xs font-semibold text-asaas hover:bg-asaas/10"
                      onClick={() => setCriando({ id: c.charge_id, external_id: c.external_id, valor_cents: c.valor_cents, vencimento: c.vencimento })}>
                      Criar dívida para abater
                    </button>
                  ) : <span className="text-xs text-ledger-muted">Peça ao financeiro para criar a dívida</span>}
                </div>
              </li>
            ))}
          </ul>

          <dl className="space-y-1 rounded-[10px] bg-muted/40 p-3 text-sm">
            <div className="flex justify-between"><dt>{linhas.length === 1 ? "Valor da entrada" : `Soma das ${linhas.length} entradas`}</dt><dd className="font-semibold tabular-nums">{formatBRLFromCents(soma)}</dd></div>
            <div className="flex justify-between"><dt>Abatido das dívidas</dt><dd className="tabular-nums">{formatBRLFromCents(alocado)}</dd></div>
            <div className={`flex justify-between font-semibold ${falta === 0 ? "text-ledger-text" : "text-destructive"}`}>
              <dt>{falta < 0 ? "Passou das entradas" : "Falta distribuir"}</dt><dd className="tabular-nums">{formatBRLFromCents(Math.abs(falta))}</dd>
            </div>
            <div className="flex justify-between text-ledger-muted"><dt>Saldo que continua em aberto</dt><dd className="tabular-nums">{formatBRLFromCents(Math.max(totalAberto - alocado, 0))}</dd></div>
          </dl>
          {acima && <p className="text-xs text-destructive">Um dos valores é maior que o saldo da dívida.</p>}
          <p className="text-xs text-ledger-muted">O saldo fica em aberto no Lardan. Dívida com cobrança no Asaas: a cobrança antiga é cancelada e sai outra só com o saldo, em cerca de 1 minuto.</p>
          <button type="button" className="admin-btn-primary" data-testid="btn-abater-lote"
            disabled={aplicar.isPending || falta !== 0 || alocado === 0 || acima} onClick={() => aplicar.mutate()}>
            {aplicar.isPending ? "Abatendo…" : `Abater ${formatBRLFromCents(alocado)} da dívida`}
          </button>
        </>
      )}
      <CriarTituloCobrancaAsaas cobranca={criando} onFechar={() => setCriando(null)} onFeito={() => void dividas.refetch()} />
    </div>
  );
}
