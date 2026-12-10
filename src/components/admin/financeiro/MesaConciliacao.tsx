import * as React from "react";
import { lancarPelaCobrancaAsaas, payDaLinha } from "@/lib/asaas-automatico";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BadgeCheck, Brain, Check, ChevronRight, FilePlus2, Link2, Scale, Search, SkipForward, Sparkles, UserRound, X } from "lucide-react";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { fetchClassificacoes } from "@/lib/financeiro";
import { centrosMesa, contrapartesMesa, ehMicrotarifa, planoPorDocumento, type PlanoDocumento, microtarifasConciliar, microtarifasPrevia, faltaConciliar, novoLancamentoConciliar, palpiteDaLinha, papeisTexto, tituloDaParcela } from "@/lib/mesa-conciliacao";
import { DateField } from "@/components/premium/DateField";
import { formatBRLFromCents, Skeleton } from "@/components/admin/ui";
import { reaisParaCentavos } from "@/lib/financeiro";
import { listarParcelas, type ParcelaLinha } from "@/lib/financeiro-parcelas";
import { conciliar, listarLinhasExtrato, marcarLinha, sugerirCorrespondencias, type LinhaExtratoRow } from "@/lib/conciliacao";
import { useCapabilities } from "@/lib/capabilities";
import { supabase } from "@/integrations/supabase/client";
import { novaTransferenciaDoExtrato, sugestaoTransferencia, type SugestaoTransferencia } from "@/lib/transferencias-extrato";
import { AlvarasMesa } from "@/components/admin/financeiro/AlvarasMesa";
import { sugerirFormaDoExtrato } from "@/lib/forma-extrato";
import { Button } from "@/components/ui/button";

const dataBR = (d: string | null) =>
  d ? new Intl.DateTimeFormat("pt-BR").format(new Date(`${d}T12:00:00`)) : "—";
const centsParaTexto = (c: number) => (c / 100).toFixed(2).replace(".", ",");

type Candidata = {
  installment_id: string;
  titulo: string;
  contraparte: string | null;
  vencimento: string;
  aberto_cents: number;
  score?: number;
  motivos?: string[];
};

function deParcela(p: ParcelaLinha): Candidata {
  return {
    installment_id: p.id,
    titulo: `${p.descricao}${p.total_parcelas > 1 ? ` (${p.numero}/${p.total_parcelas})` : ""}`,
    contraparte: p.contraparte,
    vencimento: p.vencimento,
    aberto_cents: p.saldo_cents,
  };
}

/**
 * Mesa de conciliação em tela cheia: um lançamento do extrato por vez, à esquerda
 * a fila, no centro o lançamento e a bandeja de vínculo, à direita as contas que
 * podem casar com ele (sugestões ou busca livre). Usa as mesmas RPCs da tela clássica.
 */
export function MesaConciliacao({
  conta,
  contaNome,
  de,
  ate,
  onFechar,
  onMudou,
}: {
  conta: string;
  contaNome: string;
  de: string;
  ate: string;
  onFechar: () => void;
  onMudou: () => void;
}) {
  const caps = useCapabilities();
  const podeConciliar = caps.includes("finance.reconcile");
  const podeMarcar = caps.includes("finance.statement.flag");
  const podeTransferir = podeConciliar && podeMarcar && caps.includes("finance.bank.manage");

  const fila = useQuery({
    queryKey: ["mesa-fila", conta, de, ate],
    queryFn: async () => {
      const [p, d] = await Promise.all([
        listarLinhasExtrato({ financial_account_id: conta, status: "pendente", de, ate, limit: 200, offset: 0 }),
        listarLinhasExtrato({ financial_account_id: conta, status: "divergente", de, ate, limit: 100, offset: 0 }),
      ]);
      return [...p.rows, ...d.rows].sort((a, b) => (a.data ?? "").localeCompare(b.data ?? ""));
    },
  });

  const [resolvidas, setResolvidas] = React.useState<string[]>([]);
  const [puladas, setPuladas] = React.useState<string[]>([]);
  const [atualId, setAtualId] = React.useState<string | null>(null);

  const [ocultarMicro, setOcultarMicro] = React.useState(true);
  const linhasFila = (fila.data ?? []).filter(
    (l) => !resolvidas.includes(l.id) && !(ocultarMicro && ehMicrotarifa(l.historico)),
  );
  const ordenada = [...linhasFila.filter((l) => !puladas.includes(l.id)), ...linhasFila.filter((l) => puladas.includes(l.id))];
  const atual = ordenada.find((l) => l.id === atualId) ?? ordenada[0] ?? null;
  const totalInicial = (fila.data ?? []).filter((l) => !(ocultarMicro && ehMicrotarifa(l.historico))).length;

  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
    };
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", h);
      document.body.style.overflow = "";
    };
  }, [onFechar]);

  const avancar = (id: string, tipo: "resolvida" | "pulada") => {
    if (tipo === "resolvida") setResolvidas((p) => [...p, id]);
    else setPuladas((p) => [...p.filter((x) => x !== id), id]);
    const idx = ordenada.findIndex((l) => l.id === id);
    const prox = ordenada.filter((l) => l.id !== id)[Math.max(0, idx)] ?? null;
    setAtualId(prox?.id ?? null);
  };

  const pct = totalInicial ? Math.round((resolvidas.length / totalInicial) * 100) : 0;

  return (
    <div role="dialog" aria-modal="true" aria-label="Mesa de conciliação" className="fixed inset-0 z-[60] flex flex-col bg-background">
      <header className="flex flex-wrap items-center gap-4 border-b border-line bg-surface px-6 py-4">
        <div className="min-w-0">
          <p className="ledger-eyebrow">Mesa de conciliação · {contaNome}</p>
          <p className="font-display text-xl font-bold text-ledger-text">
            {dataBR(de)} a {dataBR(ate)}
          </p>
        </div>
        <div className="ml-auto flex min-w-[260px] flex-1 items-center gap-3 sm:max-w-md">
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-cream-2" aria-label={`Progresso ${pct}%`}>
            <div className="h-full rounded-full bg-bronze transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-ledger-text">
            {resolvidas.length} de {totalInicial}
          </span>
        </div>
        <button type="button" className="admin-btn" onClick={onFechar}>
          <X aria-hidden className="mr-1 inline size-4" /> Fechar mesa
        </button>
      </header>

      <Microtarifas
        conta={conta}
        ate={ate}
        podeConciliar={podeConciliar}
        ocultar={ocultarMicro}
        onOcultar={setOcultarMicro}
        onFeito={() => {
          onMudou();
          void fila.refetch();
        }}
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Fila */}
        <aside className="hidden min-h-0 overflow-y-auto border-r border-line bg-cream-2/50 p-3 lg:block">
          <p className="ledger-eyebrow px-2 pb-2">Fila ({linhasFila.length})</p>
          {fila.isLoading && <Skeleton className="h-40 w-full" />}
          <ul className="space-y-1.5">
            {ordenada.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => setAtualId(l.id)}
                  className={`w-full rounded-[10px] border px-3 py-2 text-left transition ${
                    atual?.id === l.id ? "border-bronze bg-surface shadow-sm" : "border-transparent hover:border-line hover:bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ledger-muted">{dataBR(l.data)}</span>
                    <span className={`text-sm font-semibold tabular-nums ${l.kind === "saida" ? "text-destructive" : "text-ledger-text"}`}>
                      {l.kind === "saida" ? "− " : "+ "}
                      {formatBRLFromCents(l.valor_cents ?? 0)}
                    </span>
                  </div>
                  <p className="truncate text-xs text-ledger-text">{l.historico || "Sem histórico"}</p>
                  {puladas.includes(l.id) && <p className="text-[11px] font-semibold text-bronze">Para depois</p>}
                  {l.status === "divergente" && <p className="text-[11px] font-semibold text-destructive">Divergente</p>}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {atual ? (
          <Bancada
            key={atual.id}
            linha={atual}
            conta={conta}
            podeConciliar={podeConciliar}
            podeMarcar={podeMarcar}
            podeTransferir={podeTransferir}
            onFeito={() => {
              onMudou();
              avancar(atual.id, "resolvida");
            }}
            onPular={() => avancar(atual.id, "pulada")}
          />
        ) : (
          <div className="col-span-2 flex flex-col items-center justify-center gap-3 p-10 text-center">
            {fila.isLoading ? (
              <Skeleton className="h-40 w-96" />
            ) : (
              <>
                <Sparkles aria-hidden className="size-12 text-bronze" />
                <p className="font-display text-3xl font-bold text-ledger-text">Tudo conciliado!</p>
                <p className="text-ledger-muted">
                  {resolvidas.length > 0
                    ? `Você resolveu ${resolvidas.length} lançamento(s) nesta sessão.`
                    : "Não há lançamentos pendentes nesta conta e período."}
                </p>
                <button type="button" className="admin-btn-primary mt-2" onClick={onFechar}>
                  Voltar ao extrato
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const mesBR = (m: string) => {
  const [a, mm] = m.split("-");
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(Number(a), Number(mm) - 1, 15));
};

/** Faixa das microtarifas de notificação do Asaas: prévia por mês e conciliação em lote. */
function Microtarifas({
  conta,
  ate,
  podeConciliar,
  ocultar,
  onOcultar,
  onFeito,
}: {
  conta: string;
  ate: string;
  podeConciliar: boolean;
  ocultar: boolean;
  onOcultar: (v: boolean) => void;
  onFeito: () => void;
}) {
  const previa = useQuery({ queryKey: ["mesa-microtarifas", conta, ate], queryFn: () => microtarifasPrevia(conta, ate) });
  const [aberto, setAberto] = React.useState(false);
  const meses = previa.data ?? [];
  const qtd = meses.reduce((s, m) => s + m.qtd, 0);
  const total = meses.reduce((s, m) => s + m.total_cents, 0);
  const lote = useMutation({
    mutationFn: () => microtarifasConciliar(conta, ate),
    onSuccess: (r) => {
      const linhas = r.meses.reduce((s, m) => s + m.linhas, 0);
      toast.success(`${linhas} microtarifas conciliadas em ${r.meses.length} lançamento(s) mensal(is).`);
      setAberto(false);
      void previa.refetch();
      onFeito();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (!qtd) return null;
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-line bg-cream-2/60 px-6 py-3">
      <Sparkles aria-hidden className="size-5 text-bronze" />
      <p className="text-sm text-ledger-text">
        <strong className="tabular-nums">{qtd.toLocaleString("pt-BR")}</strong> tarifas de notificação do Asaas
        (WhatsApp e robô de voz) somando <strong className="tabular-nums">{formatBRLFromCents(total)}</strong>.
        São custos cobrados pelo Asaas, não pagamentos às clientes citadas.
      </p>
      <label className="ml-auto flex items-center gap-2 text-sm text-ledger-muted">
        <input type="checkbox" checked={ocultar} onChange={(e) => onOcultar(e.target.checked)} />
        Esconder da fila
      </label>
      {podeConciliar && (
        <button type="button" className="admin-btn-primary" onClick={() => setAberto(true)}>
          Conciliar em lote
        </button>
      )}
      {aberto && (
        <div role="dialog" aria-modal="true" aria-label="Conciliar microtarifas" className="fixed inset-0 z-[80] flex items-center justify-center bg-foreground/40 p-6">
          <div className="w-full max-w-2xl rounded-[16px] border border-line bg-surface p-6 shadow-xl">
            <p className="ledger-eyebrow">Conferência antes de conciliar</p>
            <p className="font-display text-2xl font-bold text-ledger-text">Microtarifas de notificação Asaas</p>
            <p className="mt-2 text-sm text-ledger-muted">
              Será criado um lançamento a pagar por mês para ASAAS - SISTEMA PAGAMENTO, classificado em
              Taxas de Cartão, Site e Plataformas (4.1.3) / Administrativo, já conciliado com todas as linhas abaixo.
            </p>
            <table className="mt-4 w-full text-sm">
              <thead className="text-left text-ledger-muted">
                <tr><th className="py-2">Mês</th><th>WhatsApp</th><th>Robô de voz</th><th className="text-right">Total</th></tr>
              </thead>
              <tbody>
                {meses.map((m) => (
                  <tr key={m.mes} className="border-t border-line">
                    <td className="py-2">{mesBR(m.mes).replace(/^./, (c) => c.toUpperCase())}</td>
                    <td className="tabular-nums">{m.qtd_whatsapp}</td>
                    <td className="tabular-nums">{m.qtd_voz}</td>
                    <td className="text-right tabular-nums">{formatBRLFromCents(m.total_cents)}</td>
                  </tr>
                ))}
                <tr className="border-t border-line font-semibold">
                  <td className="py-2">Total</td>
                  <td colSpan={2} className="tabular-nums">{qtd.toLocaleString("pt-BR")} linhas</td>
                  <td className="text-right tabular-nums">{formatBRLFromCents(total)}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="admin-btn" onClick={() => setAberto(false)} disabled={lote.isPending}>Cancelar</button>
              <button type="button" className="admin-btn-primary" onClick={() => lote.mutate()} disabled={lote.isPending}>
                {lote.isPending ? "Conciliando…" : `Confirmar ${formatBRLFromCents(total)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const campoCls =
  "h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-sm text-ledger-text outline-none focus:border-champagne";

function Rotulo({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-[0.7rem] font-semibold tracking-[0.12em] text-bronze uppercase">{children}</span>;
}

function Bancada({
  linha,
  conta,
  podeConciliar,
  podeMarcar,
  podeTransferir,
  onFeito,
  onPular,
}: {
  linha: LinhaExtratoRow;
  conta: string;
  podeConciliar: boolean;
  podeMarcar: boolean;
  podeTransferir: boolean;
  onFeito: () => void;
  onPular: () => void;
}) {
  const saida = linha.kind === "saida";
  const caps = useCapabilities();
  const direction = saida ? "payable" : "receivable";
  const valorLinha = (linha.valor_cents ?? 0) - linha.conciliado_cents;
  // 0285: recebimento de cobrança do Asaas (pay_) — o "novo" nasce preso à cobrança, nunca um segundo lançamento
  const payAsaas = payDaLinha(linha);
  const [modo, setModo] = React.useState<"existente" | "novo" | "transferencia" | "judicial" | null>(null);
  const [aba, setAba] = React.useState<"sugestoes" | "buscar" | "baixadas" | "transferencia">("sugestoes");
  const [busca, setBusca] = React.useState("");
  const [buscaLenta, setBuscaLenta] = React.useState("");
  const [bandeja, setBandeja] = React.useState<{ c: Candidata; texto: string }[]>([]);
  const [tarifa, setTarifa] = React.useState("");
  const [juros, setJuros] = React.useState("");
  const [desconto, setDesconto] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const [marcando, setMarcando] = React.useState(false);
  // Classificação (DRE) e dados complementares
  const [party, setParty] = React.useState("");
  const [partyBusca, setPartyBusca] = React.useState("");
  const [centro, setCentro] = React.useState("");
  const [plano, setPlano] = React.useState("");
  const [forma, setForma] = React.useState("");
  const [formaEditada, setFormaEditada] = React.useState(false);
  const [descricao, setDescricao] = React.useState(linha.historico ?? "");
  const [documento, setDocumento] = React.useState(linha.documento ?? "");
  const [observacao, setObservacao] = React.useState("");
  const [competencia, setCompetencia] = React.useState(linha.data ?? "");
  const [palpiteAplicado, setPalpiteAplicado] = React.useState(false);
  const classificacoesVinculadas = useQuery({
    queryKey: ["mesa-classificacao-titulos", bandeja.map((b) => b.c.installment_id)],
    queryFn: async () => (await Promise.all(bandeja.map((b) => tituloDaParcela(b.c.installment_id)))).filter((t): t is NonNullable<typeof t> => t != null),
    enabled: modo === "existente" && bandeja.length > 0,
  });

  React.useEffect(() => {
    const t = setTimeout(() => setBuscaLenta(busca.trim()), 350);
    return () => clearTimeout(t);
  }, [busca]);

  const sugestoes = useQuery({ queryKey: ["fin-sugestoes", linha.id], queryFn: () => sugerirCorrespondencias(linha.id) });
  const palpite = useQuery({ queryKey: ["mesa-palpite", linha.id], queryFn: () => palpiteDaLinha(linha.id) });
  // 0368: Pix com CPF no histórico → dívidas da pessoa (só sugestão; a baixa só acontece quando a pessoa confirma)
  const usaDocumento = !saida && !payAsaas;
  const porDoc = useQuery({ queryKey: ["mesa-por-documento", linha.id], queryFn: () => planoPorDocumento(linha.id), enabled: usaDocumento });
  // 0369: saída/entrada que cita o CNPJ/razão social da empresa é transferência entre contas, não pagamento
  const transf = useQuery({ queryKey: ["mesa-transferencia-sugestao", linha.id], queryFn: () => sugestaoTransferencia(linha.id), enabled: podeConciliar && !payAsaas });
  const centros = useQuery({ queryKey: ["mesa-centros"], queryFn: centrosMesa, staleTime: 60_000 });
  const classes = useQuery({
    queryKey: ["fin-classificacoes", direction, "", ""],
    queryFn: () => fetchClassificacoes({ direction }),
    staleTime: 60_000,
  });
  const permissaoAlvara = useQuery({
    queryKey: ["mesa-permissao-alvara"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;
      const { data, error } = await supabase.rpc("cob_pode", { _u: user.id });
      if (error) throw error;
      return data === true;
    },
    enabled: !saida && podeConciliar,
  });
  const podeAlvara = !saida && podeConciliar && caps.includes("finance.settlement.create") && permissaoAlvara.data === true;
  const contrapartes = useQuery({
    queryKey: ["mesa-contrapartes", partyBusca],
    queryFn: () => contrapartesMesa(partyBusca),
    enabled: modo === "novo",
  });
  const procura = useQuery({
    queryKey: ["mesa-busca", saida, buscaLenta],
    queryFn: () =>
      listarParcelas({ direction, busca: buscaLenta, situacao: "aberto", limit: 30, offset: 0 }),
    enabled: modo === "existente" && aba === "buscar",
  });

  // Escolha inicial do caminho: com sugestão → "já existe"; sem sugestão → "novo lançamento".
  React.useEffect(() => {
    if (modo !== null || !sugestoes.data) return;
    if (usaDocumento && porDoc.isLoading) return;
    if (podeConciliar && !payAsaas && transf.isLoading) return;
    if (!saida && podeConciliar && (permissaoAlvara.isLoading || palpite.isLoading)) return;
    if (transf.data?.propria && transf.data.livre) {
      setModo("transferencia");
      return;
    }
    if (podeAlvara && palpite.data?.judicial) {
      setModo("judicial");
      return;
    }
    if (porDoc.data?.situacao === "ok") {
      // CPF de um único cadastro com dívida em aberto: já monta o vínculo (mais antiga primeiro); a pessoa confere e confirma
      setModo("existente");
      setBandeja(bandejaDoPlano(porDoc.data));
      return;
    }
    setModo(sugestoes.data.length > 0 ? "existente" : "novo");
  }, [sugestoes.data, modo, usaDocumento, porDoc.isLoading, porDoc.data, podeConciliar, payAsaas, transf.isLoading, transf.data, saida, permissaoAlvara.isLoading, palpite.isLoading, palpite.data, podeAlvara]);

  // Aprendizado: preenche com o que foi usado nas vezes anteriores, sem sobrescrever escolha.
  React.useEffect(() => {
    const p = palpite.data;
    if (modo !== "novo" || !p || palpiteAplicado) return;
    if (p.judicial) {
      // Recebimento judicial: 7.1.7 e a devedora do processo têm prioridade sobre o aprendido.
      setPalpiteAplicado(true);
      setPlano((v) => v || p.judicial?.chart_account_id || "");
      setParty((v) => v || p.judicial?.party_id || p.party_id || "");
      setCentro((v) => v || p.judicial?.cost_center_id || p.cost_center_id || "");
      return;
    }
    if (!p.vezes) return;
    setPalpiteAplicado(true);
    setCentro((v) => v || p.cost_center_id || "");
    setPlano((v) => v || p.chart_account_id || "");
    setParty((v) => v || p.party_id || "");
  }, [palpite.data, palpiteAplicado, modo]);

  React.useEffect(() => {
    if (modo !== "novo" || formaEditada || !classes.data) return;
    setForma(sugerirFormaDoExtrato(linha.historico, classes.data.formas, palpite.data?.payment_method_id));
  }, [modo, formaEditada, classes.data, linha.historico, palpite.data?.payment_method_id]);

  const centroSel = (centros.data ?? []).find((c) => c.id === centro);
  const partyOpcoes = React.useMemo(() => {
    const lista = (contrapartes.data ?? []).map((c) => ({ value: c.id, label: c.nome, hint: papeisTexto(c.papeis) || c.code }));
    const p = palpite.data;
    if (party && !lista.some((o) => o.value === party) && p?.judicial?.party_id === party) {
      lista.unshift({ value: party, label: p.judicial.party_nome ?? "Devedora do processo", hint: "processo judicial" });
    } else if (party && !lista.some((o) => o.value === party) && porDoc.data?.party_id === party) {
      lista.unshift({ value: party, label: porDoc.data.party_nome ?? "Pessoa do CPF", hint: porDoc.data.party_code ? `Cód. ${porDoc.data.party_code} · pelo CPF` : "pelo CPF" });
    } else if (party && !lista.some((o) => o.value === party) && p?.party_id === party) {
      lista.unshift({ value: party, label: p.party_nome ?? "Contraparte sugerida", hint: "sugerida" });
    }
    return lista;
  }, [contrapartes.data, party, palpite.data, porDoc.data]);
  const partySel = (contrapartes.data ?? []).find((c) => c.id === party);

  const somaAloc = bandeja.reduce((t, b) => t + (reaisParaCentavos(b.texto) ?? 0), 0);
  const tarifaCents = reaisParaCentavos(tarifa) ?? 0;
  // mesma regra do banco: recebimento = alocado − tarifa; pagamento = alocado + tarifa
  const falta = faltaConciliar(valorLinha, somaAloc, tarifaCents, saida);
  const bateExistente = bandeja.length > 0 && falta === 0;
  const prontoNovo = !!party && descricao.trim().length > 0;
  const pronto = modo === "novo" ? prontoNovo : modo === "existente" && bateExistente;

  const adicionar = (c: Candidata) => {
    if (bandeja.some((b) => b.c.installment_id === c.installment_id)) {
      setBandeja((p) => p.filter((b) => b.c.installment_id !== c.installment_id));
      return;
    }
    const restante = Math.max(0, faltaConciliar(valorLinha, somaAloc, tarifaCents, saida));
    const valor = Math.min(restante || c.aberto_cents, c.aberto_cents);
    setBandeja((p) => [...p, { c, texto: centsParaTexto(valor) }]);
  };

  const aplicar = useMutation({
    mutationFn: async () => {
      const obs = [observacao.trim(), documento.trim() && documento !== linha.documento ? `Doc.: ${documento.trim()}` : ""]
        .filter(Boolean)
        .join(" · ");
      if (modo === "novo") {
        if (!party) throw new Error("Escolha quem recebeu ou pagou.");
        if (payAsaas) {
          return lancarPelaCobrancaAsaas(linha.id, {
            party_id: party,
            descricao: descricao.trim(),
            ...(competencia ? { competencia } : {}),
            ...(documento.trim() ? { documento: documento.trim() } : {}),
            ...(obs ? { observacao: obs } : {}),
            ...(centro ? { cost_center_id: centro } : {}),
            ...(plano ? { chart_account_id: plano } : {}),
            ...(forma ? { payment_method_id: forma } : {}),
          });
        }
        // uma só transação: cria o título já ativo e concilia; repetir devolve o mesmo resultado
        return novoLancamentoConciliar({
          line_id: linha.id,
          party_id: party,
          descricao: descricao.trim(),
          ...(competencia ? { competencia } : {}),
          ...(documento.trim() ? { documento: documento.trim() } : {}),
          ...(obs ? { observacao: obs } : {}),
          ...(centro ? { cost_center_id: centro } : {}),
          ...(plano ? { chart_account_id: plano } : {}),
          ...(forma ? { payment_method_id: forma } : {}),
          ...(tarifaCents ? { tarifa_cents: tarifaCents } : {}),
        });
      }
      const alocacoes = bandeja
        .map((b) => ({ installment_id: b.c.installment_id, valor_cents: reaisParaCentavos(b.texto) ?? 0 }))
        .filter((a) => a.valor_cents > 0);
      if (!alocacoes.length) throw new Error("Escolha ao menos uma conta para vincular.");
      // Vincular não reclassifica títulos existentes: cada título mantém seus próprios dados.
      return conciliar({
        line_ids: [linha.id],
        alocacoes,
        tarifa_cents: reaisParaCentavos(tarifa) ?? 0,
        juros_cents: reaisParaCentavos(juros) ?? 0,
        desconto_cents: reaisParaCentavos(desconto) ?? 0,
        ...(obs ? { observacao: obs } : {}),
        idempotency_key: `${linha.id}:${JSON.stringify(alocacoes)}`,
      });
    },
    onSuccess: () => {
      toast.success(modo === "novo" ? "Lançamento criado e conciliado!" : "Conciliado! Próximo lançamento.");
      onFeito();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const marcar = useMutation({
    mutationFn: (status: string) => marcarLinha(linha.id, status, motivo.trim()),
    onSuccess: () => {
      toast.success("Situação registrada.");
      onFeito();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.defaultPrevented || alvo.closest('input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"]') || document.querySelector('[aria-haspopup="listbox"][aria-expanded="true"], [data-radix-popper-content-wrapper]')) return;
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && pronto && !aplicar.isPending) aplicar.mutate();
      if (e.key.toLowerCase() === "p") onPular();
      if (e.key === "1") setModo("existente");
      if (e.key === "2") setModo("novo");
      if (e.key === "3" && !payAsaas) setModo("transferencia");
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [pronto, aplicar, onPular, payAsaas]);

  const candidatas: Candidata[] =
    aba === "sugestoes"
      ? (sugestoes.data ?? []).map((s) => ({
          installment_id: s.installment_id,
          titulo: s.titulo,
          contraparte: s.contraparte,
          vencimento: s.vencimento,
          aberto_cents: s.aberto_cents,
          score: s.score,
          motivos: [
            s.reasons.valor_exato ? "Valor exato" : null,
            s.reasons.dias === 0 ? "Vence no dia" : `${s.reasons.dias} dia(s) do vencimento`,
            s.reasons.documento ? "Documento confere" : null,
            s.reasons.contraparte ? "Nome confere" : null,
          ].filter(Boolean) as string[],
        }))
      : (procura.data?.rows ?? []).map(deParcela);
  const carregando = aba === "sugestoes" ? sugestoes.isLoading : procura.isLoading;

  const pal = palpite.data;
  const opcoesCentro = [
    { value: "", label: "Pendente de classificação" },
    ...(centros.data ?? []).map((c) => ({
      value: c.id,
      label: `${c.codigo} · ${c.nome}`,
      ...(c.responsavel_nome ? { hint: `${c.responsavel_nome}${c.papeis.length ? ` (${papeisTexto(c.papeis)})` : ""}` } : {}),
    })),
  ];

  return (
    <>
      {/* Centro: lançamento + escolha do caminho + classificação */}
      <section className="min-h-0 overflow-y-auto border-r border-line p-6">
        <div className="ledger-panel p-6">
          <div className="flex items-center gap-2">
            {saida ? <ArrowUpRight aria-hidden className="size-5 text-destructive" /> : <ArrowDownLeft aria-hidden className="size-5 text-bronze" />}
            <p className="ledger-eyebrow">{saida ? "Saiu da conta" : "Entrou na conta"} · {dataBR(linha.data)}</p>
          </div>
          <p className={`mt-3 font-display text-5xl font-bold tabular-nums ${saida ? "text-destructive" : "text-ledger-text"}`}>
            {formatBRLFromCents(valorLinha)}
          </p>
          <p className="mt-3 text-lg font-semibold text-ledger-text">{linha.historico || "Sem histórico"}</p>
          <p className="mt-1 text-sm text-ledger-muted">
            Linha {linha.line_no}
            {linha.documento ? ` · documento ${linha.documento}` : ""}
            {linha.conciliado_cents > 0 ? ` · já conciliado ${formatBRLFromCents(linha.conciliado_cents)}` : ""}
          </p>
        </div>

        {/* Pergunta principal */}
        <p className="mt-6 mb-2 text-sm font-semibold text-ledger-text">
          Este {saida ? "pagamento" : "recebimento"} já está lançado no sistema?
        </p>
        <div className={`grid gap-2 ${payAsaas ? "sm:grid-cols-2" : podeAlvara ? "sm:grid-cols-2" : "sm:grid-cols-3"}`} role="radiogroup" aria-label="Caminho da conciliação">
          {(
            [
              ["existente", Link2, "Sim, já existe", `Vincular a uma ${saida ? "conta a pagar" : "conta a receber"}`],
              ["novo", FilePlus2, "Não, é novo", payAsaas ? "Lançar preso à cobrança do Asaas" : "Criar o lançamento agora e conciliar"],
              ...(payAsaas ? [] : ([["transferencia", ArrowLeftRight, "Transferência entre contas", saida ? "Foi para outra conta da empresa" : "Veio de outra conta da empresa"]] as const)),
              ...(podeAlvara ? ([["judicial", Scale, "Acordo judicial / alvará", "Recebimento do acordo da devedora"]] as const) : []),
            ] as const
          ).map(([m, Icone, t, d], i) => (
            <Button
              variant="outline"
              key={m}
              type="button"
              role="radio"
              aria-checked={modo === m}
              onClick={() => setModo(m)}
              className={`h-auto whitespace-normal flex items-start justify-start gap-3 rounded-lg border-2 p-4 text-left transition ${
                modo === m ? "border-bronze bg-surface shadow-md" : "border-line bg-surface hover:border-champagne"
              }`}
            >
              <Icone aria-hidden className={`mt-0.5 size-5 shrink-0 ${modo === m ? "text-bronze" : "text-ledger-muted"}`} />
              <span>
                <span className="block font-semibold text-ledger-text">{t} <span className="text-xs text-ledger-muted">({i + 1})</span></span>
                <span className="block text-xs text-ledger-muted">{d}</span>
              </span>
            </Button>
          ))}
        </div>

        {usaDocumento && porDoc.data && (
          <CartaoPorDocumento
            plano={porDoc.data}
            onDistribuir={() => { const p = porDoc.data; if (!p) return; setModo("existente"); setBandeja(bandejaDoPlano(p)); }}
            onNovoParaEla={() => { const p = porDoc.data; if (!p) return; setModo("novo"); setParty(p.party_id ?? ""); }}
          />
        )}

        {pal?.judicial && (
          <div role="note" className="mt-4 flex items-start gap-3 rounded-[14px] border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <Scale aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
            <p className="text-ledger-text">
              <strong>Recebimento judicial.</strong> Sugestão: conta 7.1.7 Recebimento judicial
              {pal.judicial.party_nome
                ? `, devedora ${pal.judicial.party_nome} (processo ${pal.judicial.processo})`
                : ". Nenhum processo cadastrado bate com este lançamento; escolha a devedora"}
              . Esta conciliação nunca é feita sozinha: confira e confirme.
            </p>
          </div>
        )}

        {modo === "novo" && payAsaas && (
          <div className="mt-4 flex items-start gap-3 rounded-[14px] border border-asaas/40 bg-cream-2 p-3 text-sm">
            <span className="mt-0.5 shrink-0 rounded-md bg-asaas px-2 py-0.5 text-[0.7rem] font-semibold text-asaas-foreground">Asaas</span>
            <p className="text-ledger-text">
              Este recebimento é da cobrança <strong>{payAsaas}</strong>. O lançamento nasce preso a ela: a baixa e a tarifa vêm do
              próprio Asaas e a linha se concilia sozinha. Se a cobrança já tiver baixa, o sistema bloqueia para não lançar duas vezes.
            </p>
          </div>
        )}
        {modo === "novo" && pal && pal.vezes > 0 && !pal.judicial && (
          <div className="mt-4 flex items-start gap-3 rounded-[14px] border border-champagne/60 bg-cream-2 p-3 text-sm">
            <Brain aria-hidden className="mt-0.5 size-5 shrink-0 text-bronze" />
            <p className="text-ledger-text">
              <strong>Sugestão aprendida:</strong> lançamentos com “{pal.chave}” foram classificados assim em{" "}
              {pal.vezes} conciliação(ões) anterior(es){pal.party_nome ? `, com ${pal.party_nome}` : ""}. Confira antes de gravar.
            </p>
          </div>
        )}

        {modo === "existente" && (
          <div className="mt-6">
            <p className="ledger-eyebrow mb-2">Vínculo</p>
            {bandeja.length === 0 ? (
              <div className="rounded-[14px] border-2 border-dashed border-line p-6 text-center text-sm font-medium text-ledger-muted">
                Clique numa conta ao lado para vincular
              </div>
            ) : (
              <ul className="space-y-2">
                {bandeja.map((b) => (
                  <li key={b.c.installment_id} className="flex items-center gap-3 rounded-[12px] border border-line bg-surface p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ledger-text">{b.c.titulo}</p>
                      <p className="truncate text-xs text-ledger-muted">
                        {b.c.contraparte ?? "Sem nome"} · em aberto {formatBRLFromCents(b.c.aberto_cents)}
                      </p>
                    </div>
                    <input
                      value={b.texto}
                      inputMode="decimal"
                      aria-label="Valor a vincular"
                      onChange={(e) =>
                        setBandeja((p) => p.map((x) => (x.c.installment_id === b.c.installment_id ? { ...x, texto: e.target.value } : x)))
                      }
                      className="h-11 w-32 rounded-[10px] border border-line bg-surface px-3 text-right text-base font-semibold tabular-nums text-ledger-text outline-none focus:border-champagne"
                    />
                    <button type="button" className="admin-btn" aria-label="Tirar do vínculo" onClick={() => adicionar(b.c)}>
                      <X aria-hidden className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-ledger-text">Tarifa, juros ou desconto</summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {[
                  ["Tarifa R$", tarifa, setTarifa],
                  ["Juros R$", juros, setJuros],
                  ["Desconto R$", desconto, setDesconto],
                ].map(([rot, v, set]) => (
                  <input
                    key={rot as string}
                    value={v as string}
                    placeholder={rot as string}
                    inputMode="decimal"
                    onChange={(e) => (set as (s: string) => void)(e.target.value)}
                    className={`${campoCls} tabular-nums`}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs text-ledger-muted">
                {saida
                  ? "Pagamento: valor do extrato = valor pago na conta + tarifa. A tarifa sai da conta como despesa separada."
                  : "Recebimento: valor do extrato = valor recebido na conta − tarifa. A parcela é quitada pelo valor cheio e a tarifa vira despesa separada."}
              </p>
            </details>
          </div>
        )}

        {modo === "transferencia" && (
          <TransferenciaNova
            linha={linha}
            sugestao={transf.data}
            carregando={transf.isLoading}
            pode={podeTransferir}
            onFeito={onFeito}
          />
        )}

        {(modo === "existente" || modo === "novo") && (
          <div className="mt-6 rounded-[14px] border border-line bg-surface p-4">
            <p className="ledger-eyebrow">Classificação para o DRE</p>
            <p className="mt-1 mb-3 text-xs text-ledger-muted">
              {modo === "existente"
                ? "Classificação do título vinculado."
                : "O lançamento nasce já classificado. O que ficar em branco aparece como pendente de classificação."}
            </p>
            {modo === "existente" ? (
              <div className="space-y-2">
                {classificacoesVinculadas.isFetching ? <p className="text-sm text-ledger-muted">Carregando classificação…</p> : null}
                {classificacoesVinculadas.error ? <p className="text-sm text-destructive">Não foi possível ler a classificação.</p> : null}
                {(classificacoesVinculadas.data ?? []).map((t, i) => (
                  <div key={`${t.title_id}-${i}`} className="border-b border-line-soft py-2 text-sm text-ledger-text">
                    <p className="font-semibold">{bandeja[i]?.c.titulo}</p>
                    <p>Conta contábil: {classes.data?.planos.find((p) => p.id === t.chart_account_id)?.codigo} · {classes.data?.planos.find((p) => p.id === t.chart_account_id)?.nome ?? "Pendente de classificação"}</p>
                    <p>Centro de custo: {centros.data?.find((c) => c.id === t.cost_center_id)?.nome ?? "Pendente de classificação"}</p>
                  </div>
                ))}
              </div>
            ) : <div className="grid gap-3 sm:grid-cols-2">
              {modo === "novo" && (
                <div className="sm:col-span-2">
                  <Rotulo>{saida ? "Pago para" : "Recebido de"} (obrigatório)</Rotulo>
                  <SmartSelect
                    options={partyOpcoes}
                    value={party}
                    onChange={setParty}
                    onSearch={setPartyBusca}
                    loading={contrapartes.isFetching}
                    placeholder="Buscar consultora, fornecedor, cliente…"
                    searchPlaceholder="Nome ou código"
                  />
                  {partySel && partySel.papeis.length > 0 && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-bronze">
                      <UserRound aria-hidden className="size-3.5" /> {papeisTexto(partySel.papeis)}
                    </p>
                  )}
                </div>
              )}
              <div className="sm:col-span-2">
                <Rotulo>Centro de custo</Rotulo>
                <SmartSelect options={opcoesCentro} value={centro} onChange={setCentro} placeholder="Pendente de classificação" />
                {centroSel && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-ledger-text">
                    <UserRound aria-hidden className="size-3.5 text-bronze" />
                    {centroSel.responsavel_nome
                      ? `Ligado a ${centroSel.responsavel_nome}${centroSel.papeis.length ? ` — ${papeisTexto(centroSel.papeis)}` : ""}`
                      : "Sem consultora ou fornecedor ligado a este centro"}
                  </p>
                )}
              </div>
              <div>
                <Rotulo>Conta contábil</Rotulo>
                <SmartSelect
                  options={[
                    { value: "", label: "Pendente de classificação" },
                    ...(classes.data?.planos ?? []).map((p) => ({ value: p.id, label: `${p.codigo} · ${p.nome}`, hint: p.natureza })),
                  ]}
                  value={plano}
                  onChange={setPlano}
                  placeholder="Pendente de classificação"
                />
              </div>
              <div>
                <Rotulo>Forma de {saida ? "pagamento" : "recebimento"}</Rotulo>
                <SmartSelect
                  options={[{ value: "", label: "Não informada" }, ...(classes.data?.formas ?? []).map((f) => ({ value: f.id, label: f.nome }))]}
                  value={forma}
                  onChange={(v) => { setFormaEditada(true); setForma(v); }}
                  placeholder="Não informada"
                />
              </div>
            </div>}

            <p className="ledger-eyebrow mt-5">Informações complementares</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {modo === "novo" && (
                <label className="sm:col-span-2">
                  <Rotulo>Descrição do lançamento</Rotulo>
                  <input value={descricao} onChange={(e) => setDescricao(e.target.value)} className={campoCls} />
                </label>
              )}
              {modo === "novo" && (
                <div>
                  <Rotulo>Competência</Rotulo>
                  <DateField
                    value={competencia ? new Date(`${competencia}T12:00:00`) : undefined}
                    onChange={(d) => setCompetencia(d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "")}
                  />
                </div>
              )}
              <label>
                <Rotulo>Documento / nota</Rotulo>
                <input value={documento} onChange={(e) => setDocumento(e.target.value)} placeholder="Nº da nota, contrato…" className={campoCls} />
              </label>
              <label>
                <Rotulo>Observação</Rotulo>
                <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: referente a setembro" className={campoCls} />
              </label>
            </div>
          </div>
        )}

        {modo !== "transferencia" && modo !== "judicial" && <div
          className={`mt-4 flex items-center justify-between rounded-[14px] p-4 transition ${
            pronto ? "bg-primary text-primary-foreground" : "bg-cream-2 text-ledger-text"
          }`}
        >
          <span className="text-sm font-semibold">
            {modo === "novo"
              ? pronto
                ? "Pronto para criar e conciliar"
                : "Escolha quem recebeu ou pagou"
              : bandeja.length === 0
                ? "Falta vincular"
                : bateExistente
                  ? "Bate certinho"
                  : falta > 0
                    ? "Ainda falta"
                    : "Passou do valor em"}
          </span>
          <span className="flex items-center gap-2 text-2xl font-bold tabular-nums">
            {pronto ? <Check aria-hidden className="size-6" /> : modo === "novo" ? formatBRLFromCents(valorLinha) : formatBRLFromCents(Math.abs(falta))}
          </span>
        </div>}

        <div className="mt-4 flex flex-wrap gap-2">
          {podeConciliar && modo !== "transferencia" && modo !== "judicial" && (
            <button type="button" className="admin-btn-primary h-12 flex-1 text-base" disabled={!pronto || aplicar.isPending} onClick={() => aplicar.mutate()}>
              <Check aria-hidden className="mr-1 inline size-5" />
              {aplicar.isPending ? "Gravando…" : modo === "novo" ? (payAsaas ? "Lançar pela cobrança do Asaas" : "Criar lançamento e conciliar") : "Conciliar"}
            </button>
          )}
          <button type="button" className="admin-btn h-12" onClick={onPular}>
            <SkipForward aria-hidden className="mr-1 inline size-4" /> Deixar para depois
          </button>
        </div>
        <p className="mt-2 text-xs text-ledger-muted">Atalhos: 1 já existe · 2 é novo{payAsaas ? "" : " · 3 transferência"} · Ctrl+Enter grava · P deixa para depois · Esc fecha</p>

        {podeMarcar && (
          <div className="mt-6 border-t border-line pt-4">
            {!marcando ? (
              <button type="button" className="text-sm font-semibold text-bronze underline-offset-4 hover:underline" onClick={() => setMarcando(true)}>
                Ignorar ou marcar divergência
              </button>
            ) : (
              <div className="space-y-2">
                <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (obrigatório)" className={campoCls} />
                <div className="flex gap-2">
                  <button type="button" className="admin-btn" disabled={!motivo.trim()} onClick={() => marcar.mutate("ignorada")}>
                    Ignorar lançamento
                  </button>
                  <button type="button" className="admin-btn" disabled={!motivo.trim()} onClick={() => marcar.mutate("divergente")}>
                    Marcar divergência
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Direita */}
      {modo === "judicial" ? (
        <AlvarasMesa linhas={[linha]} pode={podeAlvara} nomeSugerido={pal?.judicial?.party_nome ?? null} onFeito={onFeito} />
      ) : modo === "transferencia" ? (
        <section className="flex min-h-0 flex-col p-6">
          <p className="ledger-eyebrow">Já lançou esta transferência em Contas e caixas?</p>
          <p className="mt-1 text-sm text-ledger-muted">Então ligue a linha a ela aqui, sem lançar de novo.</p>
          <TransferenciaInterna linha={linha} valorLinha={valorLinha} podeLigar={podeConciliar && podeMarcar} onFeito={onFeito} />
        </section>
      ) : modo === "novo" ? (
        <section className="flex min-h-0 flex-col gap-4 overflow-y-auto p-6">
          <div className="ledger-panel p-6">
            <p className="ledger-eyebrow">Resumo do novo lançamento</p>
            <dl className="mt-4 space-y-3 text-sm">
              {(
                [
                  ["Tipo", saida ? "Conta a pagar (já paga)" : "Conta a receber (já recebida)"],
                  [saida ? "Pago para" : "Recebido de", partyOpcoes.find((o) => o.value === party)?.label ?? "—"],
                  ["Valor", formatBRLFromCents(valorLinha)],
                  ["Data e competência", dataBR(linha.data)],
                  ["Centro de custo", centroSel ? `${centroSel.codigo} · ${centroSel.nome}` : "Pendente"],
                  ["Conta contábil", classes.data?.planos.find((p) => p.id === plano)?.nome ?? "Pendente"],
                  ["Forma", classes.data?.formas.find((f) => f.id === forma)?.nome ?? "Não informada"],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-line-soft pb-2">
                  <dt className="text-ledger-muted">{k}</dt>
                  <dd className="text-right font-semibold tabular-nums text-ledger-text">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs text-ledger-muted">
              Ao gravar, o sistema cria o título com uma parcela, dá a baixa nesta conta bancária e liga ao extrato. Tudo fica na
              auditoria e pode ser desfeito com motivo.
            </p>
          </div>
          {sugestoes.data && sugestoes.data.length > 0 && (
            <button type="button" className="admin-btn" onClick={() => setModo("existente")}>
              Há {sugestoes.data.length} conta(s) parecida(s) já lançada(s) — ver
            </button>
          )}
        </section>
      ) : (
        <section className="flex min-h-0 flex-col p-6">
          <div className="flex gap-2">
            {(["sugestoes", "buscar", "baixadas", "transferencia"] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAba(a)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  aba === a ? "bg-primary text-primary-foreground" : "bg-cream-2 text-ledger-text hover:bg-cream-2/70"
                }`}
              >
                {a === "sugestoes" ? `Sugestões${sugestoes.data ? ` (${sugestoes.data.length})` : ""}` : a === "buscar" ? "Procurar outra conta" : a === "baixadas" ? "Baixas já realizadas" : "Transferência interna"}
              </button>
            ))}
          </div>
          {aba === "baixadas" && (
            <BaixasJaRealizadas linha={linha} valorLinha={valorLinha} podeConciliar={podeConciliar} onFeito={onFeito} />
          )}
          {aba === "transferencia" && (
            <TransferenciaInterna linha={linha} valorLinha={valorLinha} podeLigar={podeConciliar && podeMarcar} onFeito={onFeito} />
          )}
          {aba === "buscar" && (
            <div className="relative mt-3">
              <Search aria-hidden className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ledger-muted" />
              <input
                autoFocus
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder={`Nome, descrição ou número — ${saida ? "contas a pagar" : "contas a receber"} em aberto`}
                className="h-12 w-full rounded-[12px] border border-line bg-surface pl-10 pr-3 text-base outline-none focus:border-champagne"
              />
            </div>
          )}

          {aba !== "baixadas" && <div className="mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {carregando && <Skeleton className="h-24 w-full" />}
            {!carregando && candidatas.length === 0 && (
              <div className="rounded-[14px] bg-cream-2 p-6 text-center text-sm text-ledger-muted">
                {aba === "sugestoes" ? (
                  <>
                    Nenhuma sugestão automática.{" "}
                    <button type="button" className="font-semibold text-bronze underline" onClick={() => setAba("buscar")}>
                      Procurar outra conta
                    </button>{" "}
                    ou{" "}
                    <button type="button" className="font-semibold text-bronze underline" onClick={() => setModo("novo")}>
                      lançar como novo
                    </button>
                  </>
                ) : (
                  "Nenhuma conta em aberto encontrada."
                )}
              </div>
            )}
          {candidatas.map((c) => {
            const escolhida = bandeja.some((b) => b.c.installment_id === c.installment_id);
            const exato = c.aberto_cents === valorLinha;
            return (
              <button
                key={c.installment_id}
                type="button"
                onClick={() => adicionar(c)}
                className={`group flex w-full items-center gap-4 rounded-[14px] border-2 p-4 text-left transition ${
                  escolhida ? "border-bronze bg-surface shadow-md" : "border-line bg-surface hover:border-champagne hover:shadow-sm"
                }`}
              >
                {c.score !== undefined && (
                  <div
                    className={`flex size-14 shrink-0 flex-col items-center justify-center rounded-full text-sm font-bold ${
                      c.score >= 70 ? "bg-primary text-primary-foreground" : "bg-cream-2 text-ledger-text"
                    }`}
                    title="Confiança da sugestão"
                  >
                    {c.score}%
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ledger-text">{c.titulo}</p>
                  <p className="truncate text-sm text-ledger-muted">
                    {c.contraparte ?? "Sem nome"} · vence {dataBR(c.vencimento)}
                  </p>
                  {c.motivos && c.motivos.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {c.motivos.map((m) => (
                        <span key={m} className="rounded-full bg-cream-2 px-2 py-0.5 text-[11px] font-semibold text-ledger-text">
                          {m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold tabular-nums text-ledger-text">{formatBRLFromCents(c.aberto_cents)}</p>
                  <p className={`text-[11px] font-semibold ${exato ? "text-bronze" : "text-ledger-muted"}`}>
                    {exato ? "valor igual" : "em aberto"}
                  </p>
                </div>
                {escolhida ? (
                  <Check aria-hidden className="size-6 shrink-0 text-bronze" />
                ) : (
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-ledger-muted group-hover:text-bronze" />
                )}
              </button>
            );
          })}
        </div>}
        </section>
      )}
    </>
  );
}

/** Bandeja inicial a partir da distribuição pelo CPF (só parcelas com valor; nunca as de acordo). */
function bandejaDoPlano(p: PlanoDocumento): { c: Candidata; texto: string }[] {
  return (p.parcelas ?? [])
    .filter((x) => x.aloc_cents > 0 && !x.em_acordo)
    .map((x) => ({
      c: { installment_id: x.installment_id, titulo: x.titulo, contraparte: p.party_nome ?? null, vencimento: x.vencimento, aberto_cents: x.aberto_cents },
      texto: centsParaTexto(x.aloc_cents),
    }));
}

/** 0368: o que o CPF do Pix encontrou — pessoa, dívidas e como o valor se distribui (baixa parcial na última). */
function CartaoPorDocumento({ plano, onDistribuir, onNovoParaEla }: { plano: PlanoDocumento; onDistribuir: () => void; onNovoParaEla: () => void }) {
  const doc = `${plano.tipo === "cnpj" ? "CNPJ" : "CPF"} ${plano.documento ?? ""}`;
  const nome = plano.party_nome ? `${plano.party_code ? `[Cód. ${plano.party_code}] ` : ""}${plano.party_nome}` : "";
  if (plano.situacao === "nao_se_aplica" || plano.situacao === "sem_documento") return null;
  if (plano.situacao === "sem_cadastro")
    return <p role="note" className="mt-4 rounded-[14px] bg-cream-2 p-3 text-sm text-ledger-muted">{doc}: nenhum cadastro com este documento.</p>;
  if (plano.situacao === "varios_cadastros")
    return (
      <div role="note" className="mt-4 rounded-[14px] border border-champagne/60 bg-cream-2 p-3 text-sm text-ledger-text">
        <strong>{doc} aparece em {plano.cadastros?.length ?? 2} cadastros</strong> ({(plano.cadastros ?? []).map((c) => `${c.code ? `[Cód. ${c.code}] ` : ""}${c.nome}`).join(", ")}). Por segurança o sistema não escolhe: procure a conta certa ou unifique os cadastros.
      </div>
    );
  if (plano.situacao === "sem_aberto")
    return (
      <div role="note" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-cream-2 p-3 text-sm text-ledger-text">
        <span><BadgeCheck aria-hidden className="mr-1.5 inline size-4 text-bronze" />{doc} é de <strong>{nome}</strong>, sem dívida em aberto no Lardan.
          {(plano.sem_titulo ?? []).length > 0 && <strong className="mt-1 block text-asaas">Ela tem {(plano.sem_titulo ?? []).length} cobrança(s) no Asaas sem dívida no Lardan ({formatBRLFromCents((plano.sem_titulo ?? []).reduce((t, c) => t + c.valor_cents, 0))}). Feche a mesa, abra este lançamento na lista do extrato e use "Criar dívida para abater".</strong>}
        </span>
        <button type="button" className="admin-btn" onClick={onNovoParaEla}>Lançar como novo para ela</button>
      </div>
    );
  const parcelas = plano.parcelas ?? [];
  return (
    <div role="note" aria-label="Encontrado pelo CPF" className="mt-4 rounded-[14px] border-2 border-bronze/60 bg-surface p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 font-semibold text-ledger-text"><BadgeCheck aria-hidden className="size-5 text-bronze" /> Encontrado pelo {plano.tipo === "cnpj" ? "CNPJ" : "CPF"}: {nome}</p>
          <p className="mt-0.5 text-xs text-ledger-muted">{doc} · um único cadastro · em aberto {formatBRLFromCents(plano.total_aberto_cents ?? 0)}</p>
        </div>
        <button type="button" className="admin-btn" onClick={onDistribuir}>Usar esta distribuição</button>
      </div>
      <ul className="mt-3 divide-y divide-line-soft">
        {parcelas.map((x) => (
          <li key={x.installment_id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium text-ledger-text">{x.titulo}</span>
              <span className="block text-xs text-ledger-muted">vence {dataBR(x.vencimento)} · em aberto {formatBRLFromCents(x.aberto_cents)}</span>
            </span>
            <span className="shrink-0 text-right text-xs font-semibold tabular-nums">
              {x.em_acordo ? <span className="text-ledger-muted">em acordo · fica de fora</span>
                : x.aloc_cents === 0 ? <span className="text-ledger-muted">não alcança</span>
                : <span className="text-ledger-text">{formatBRLFromCents(x.aloc_cents)} {x.parcial ? `· parcial, sobra ${formatBRLFromCents(x.aberto_cents - x.aloc_cents)} em aberto` : "· quita"}</span>}
            </span>
          </li>
        ))}
      </ul>
      {(plano.sobra_cents ?? 0) > 0 && (
        <p className="mt-2 text-xs font-semibold text-ledger-text">O Pix é maior que a dívida: sobram {formatBRLFromCents(plano.sobra_cents ?? 0)}. Ajuste o vínculo (juros) ou lance a diferença à parte.</p>
      )}
      {plano.judicial && <p className="mt-2 text-xs font-semibold text-destructive">Cliente no judicial: confira com o jurídico antes de confirmar.</p>}
      <p className="mt-2 text-xs text-ledger-muted">Da mais antiga para a mais nova. Nada é baixado até você confirmar; cobranças do Asaas dessas parcelas passam a cobrar só o saldo.</p>
    </div>
  );
}

type BaixaExistente = { id: string; data: string; valor_cents: number; liquido: number; titulos: string | null; fora_janela?: boolean; achada_pela_busca?: boolean };

/** Liga a linha do extrato a uma baixa que já foi lançada — não cria baixa nova. */
function BaixasJaRealizadas({ linha, valorLinha, podeConciliar, onFeito }: {
  linha: LinhaExtratoRow; valorLinha: number; podeConciliar: boolean; onFeito: () => void;
}) {
  const [busca, setBusca] = React.useState("");
  const [lenta, setLenta] = React.useState("");
  React.useEffect(() => { const t = setTimeout(() => setLenta(busca.trim()), 350); return () => clearTimeout(t); }, [busca]);
  const q = useQuery({
    queryKey: ["mesa-baixas-existentes", linha.id, lenta],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("fin_mesa_baixas_existentes", { _line_id: linha.id, _busca: lenta });
      if (error) throw error;
      return (data ?? []) as unknown as BaixaExistente[];
    },
  });
  const ligar = useMutation({
    mutationFn: async (b: BaixaExistente) => {
      const { error } = await supabase.rpc("fin_reconcile_baixa_existente", {
        _line_ids: [linha.id], _settlement: b.id, _idempotency_key: `existente:${linha.id}:${b.id}`,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Linha ligada à baixa já lançada."); onFeito(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const lista = q.data ?? [];
  return (
    <div className="mt-3 flex min-h-0 flex-1 flex-col">
      <div className="relative">
        <Search aria-hidden className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ledger-muted" />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nº da fatura, pay_…, nome, descrição ou número do título já baixado"
          className="h-12 w-full rounded-[12px] border border-line bg-surface pl-10 pr-3 text-base outline-none focus:border-champagne" />
      </div>
      <p className="mt-2 text-xs text-ledger-muted">Baixas desta conta ainda sem extrato ligado: até 60 dias antes ou depois da linha e, de qualquer data, as da mesma fatura da linha ou as encontradas pelo nº da fatura, pay_, número do título ou nome. Nada é lançado de novo.</p>
      <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {q.isLoading && <Skeleton className="h-24 w-full" />}
        {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
        {!q.isLoading && !q.error && lista.length === 0 && (
          <div className="rounded-[14px] bg-cream-2 p-6 text-center text-sm text-ledger-muted">Nenhuma baixa já realizada encontrada.</div>
        )}
        {lista.map((b) => {
          const igual = b.liquido === valorLinha;
          return (
            <div key={b.id} className="flex items-center gap-4 rounded-[14px] border-2 border-line bg-surface p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ledger-text">{b.titulos || "Baixa sem título vinculado"}</p>
                <p className="text-sm text-ledger-muted">Baixada em {dataBR(b.data)}{b.fora_janela ? " · fora dos 60 dias" : ""}</p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold tabular-nums text-ledger-text">{formatBRLFromCents(b.liquido)}</p>
                <p className={`text-[11px] font-semibold ${igual ? "text-bronze" : "text-ledger-muted"}`}>{igual ? "valor igual" : "valor diferente"}</p>
              </div>
              <button type="button" className="admin-btn" disabled={!podeConciliar || !igual || ligar.isPending}
                title={igual ? "Ligar esta linha a esta baixa" : "O valor precisa ser igual ao da linha"}
                onClick={() => ligar.mutate(b)}>
                <Link2 className="size-4" /> Ligar
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type TransferenciaCandidata = {
  id: string; data: string; valor_cents: number; mesmo_valor: boolean;
  referencia: string | null; motivo: string | null; conta_origem: string | null; conta_destino: string | null;
};

/** 0293 — liga a linha a uma transferência entre contas já lançada: sem receita nem despesa, desfazível com motivo. */
function TransferenciaInterna({ linha, valorLinha, podeLigar, onFeito }: {
  linha: LinhaExtratoRow; valorLinha: number; podeLigar: boolean; onFeito: () => void;
}) {
  const [busca, setBusca] = React.useState("");
  const [lenta, setLenta] = React.useState("");
  React.useEffect(() => { const t = setTimeout(() => setLenta(busca.trim()), 350); return () => clearTimeout(t); }, [busca]);
  const q = useQuery({
    queryKey: ["mesa-transferencias", linha.id, lenta],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("fin_mesa_transferencias" as never, { _line_id: linha.id, _busca: lenta || null } as never);
      if (error) throw error;
      return (data ?? []) as unknown as TransferenciaCandidata[];
    },
  });
  const ligar = useMutation({
    mutationFn: async (t: TransferenciaCandidata) => {
      const { error } = await supabase.rpc("fin_mesa_ligar_transferencia" as never, { _line_id: linha.id, _transfer_id: t.id, _observacao: null } as never);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Linha ligada à transferência entre contas."); onFeito(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const lista = q.data ?? [];
  return (
    <div className="mt-3 flex min-h-0 flex-1 flex-col">
      <div className="relative">
        <Search aria-hidden className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ledger-muted" />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Conta, referência ou valor da transferência"
          className="h-12 w-full rounded-[12px] border border-line bg-surface pl-10 pr-3 text-base outline-none focus:border-champagne" />
      </div>
      <p className="mt-2 text-xs text-ledger-muted">
        Transferências entre contas já lançadas que passam por esta conta (até 15 dias da linha, ou de qualquer data pela busca) e ainda não estão
        ligadas a outra linha. A linha fica conferida, sem receita nem despesa; dá para desfazer com motivo.
      </p>
      <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {q.isLoading && <Skeleton className="h-24 w-full" />}
        {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
        {!q.isLoading && !q.error && lista.length === 0 && (
          <div className="rounded-[14px] bg-cream-2 p-6 text-center text-sm text-ledger-muted">Nenhuma transferência entre contas encontrada.</div>
        )}
        {lista.map((t) => {
          const igual = t.valor_cents === valorLinha;
          return (
            <div key={t.id} className="flex items-center gap-4 rounded-[14px] border-2 border-line bg-surface p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ledger-text">{t.conta_origem ?? "?"} → {t.conta_destino ?? "?"}</p>
                <p className="truncate text-sm text-ledger-muted">{dataBR(t.data)}{t.referencia ? ` · ${t.referencia}` : ""}{t.motivo ? ` · ${t.motivo}` : ""}</p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold tabular-nums text-ledger-text">{formatBRLFromCents(t.valor_cents)}</p>
                <p className={`text-[11px] font-semibold ${igual ? "text-bronze" : "text-ledger-muted"}`}>{igual ? "valor igual" : "valor diferente"}</p>
              </div>
              <button type="button" className="admin-btn" disabled={!podeLigar || !igual || ligar.isPending}
                title={igual ? "Ligar esta linha a esta transferência" : "O valor precisa ser igual ao da linha"}
                onClick={() => ligar.mutate(t)}>
                <Link2 className="size-4" /> Ligar
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 0369 — lança a transferência entre contas da empresa a partir da linha (sem título, sem receita/despesa) e já confere a outra ponta. */
function TransferenciaNova({ linha, sugestao, carregando, pode, onFeito }: {
  linha: LinhaExtratoRow; sugestao: SugestaoTransferencia | undefined; carregando: boolean; pode: boolean; onFeito: () => void;
}) {
  const saida = linha.kind === "saida";
  const contras = sugestao?.contras ?? [];
  const [outra, setOutra] = React.useState("");
  const [contra, setContra] = React.useState<string | null>(null);
  const [obs, setObs] = React.useState("");
  const iniciou = React.useRef(false);
  React.useEffect(() => {
    if (iniciou.current || !sugestao) return;
    iniciou.current = true;
    const unica = sugestao.contras.length === 1 ? sugestao.contras[0] : undefined;
    if (unica) { setOutra(unica.financial_account_id); setContra(unica.line_id); }
  }, [sugestao]);
  const contrasDaConta = contras.filter((c) => !outra || c.financial_account_id === outra);
  const contaNome = sugestao?.contas.find((c) => c.id === outra)?.nome;
  const gravar = useMutation({
    mutationFn: () => novaTransferenciaDoExtrato({ lineId: linha.id, outraConta: outra, contraLineId: contra, observacao: obs }),
    onSuccess: (r) => {
      toast.success(r.contra_ligada
        ? "Transferência lançada e as duas linhas conferidas."
        : "Transferência lançada. A linha da outra conta será conferida quando o extrato dela chegar.");
      onFeito();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="mt-6 rounded-[14px] border border-line bg-surface p-4">
      <p className="ledger-eyebrow">Transferência entre contas da empresa</p>
      {sugestao?.propria && (
        <p className="mt-2 flex items-start gap-2 rounded-[10px] bg-cream-2 p-3 text-sm text-ledger-text">
          <BadgeCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-bronze" />
          O histórico cita o CNPJ ou a razão social da própria empresa: é dinheiro passando entre contas, não pagamento nem recebimento.
        </p>
      )}
      <div className="mt-3">
        <Rotulo>{saida ? "Foi para a conta" : "Veio da conta"} (obrigatório)</Rotulo>
        <SmartSelect
          options={(sugestao?.contas ?? []).map((c) => ({
            value: c.id, label: c.nome,
            ...(contras.some((x) => x.financial_account_id === c.id) ? { hint: "tem linha que casa" } : {}),
          }))}
          value={outra}
          onChange={(v) => { setOutra(v); setContra((atual) => (contras.find((x) => x.line_id === atual)?.financial_account_id === v ? atual : null)); }}
          loading={carregando}
          placeholder="Escolha a outra conta"
          searchPlaceholder="Nome da conta"
        />
      </div>
      <div className="mt-4">
        <Rotulo>Linha da outra conta</Rotulo>
        {carregando ? <Skeleton className="h-16 w-full" /> : contrasDaConta.length === 0 ? (
          <p className="rounded-[10px] bg-cream-2 p-3 text-sm text-ledger-muted">
            {outra
              ? `Nenhuma linha de mesmo valor no extrato de ${contaNome ?? "da outra conta"} (até 3 dias). Pode lançar assim: quando o extrato dela chegar, a linha é conferida sozinha.`
              : "Nenhuma linha de mesmo valor em outra conta (até 3 dias)."}
          </p>
        ) : (
          <ul className="space-y-2" role="radiogroup" aria-label="Linha da outra conta">
            {contrasDaConta.map((c) => {
              const sel = contra === c.line_id;
              return (
                <li key={c.line_id}>
                  <button type="button" role="radio" aria-checked={sel}
                    onClick={() => { setContra(sel ? null : c.line_id); setOutra(c.financial_account_id); }}
                    className={`flex w-full items-center gap-3 rounded-[12px] border-2 p-3 text-left transition ${sel ? "border-bronze shadow-md" : "border-line hover:border-champagne"}`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ledger-text">{c.conta} · {dataBR(c.data)}</p>
                      <p className="truncate text-xs text-ledger-muted">{c.historico || "Sem histórico"}</p>
                      {c.propria && <p className="text-[11px] font-semibold text-bronze">cita a empresa</p>}
                    </div>
                    <span className="font-bold tabular-nums text-ledger-text">{saida ? "+ " : "− "}{formatBRLFromCents(c.valor_cents)}</span>
                    {sel && <Check aria-hidden className="size-5 text-bronze" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <label className="mt-4 block">
        <Rotulo>Observação</Rotulo>
        <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: resgate do saldo Asaas" className={campoCls} />
      </label>
      <dl className="mt-4 space-y-1 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-ledger-muted">De</dt><dd className="font-semibold text-ledger-text">{saida ? "Esta conta" : contaNome ?? "—"}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-ledger-muted">Para</dt><dd className="font-semibold text-ledger-text">{saida ? contaNome ?? "—" : "Esta conta"}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-ledger-muted">Valor</dt><dd className="font-semibold tabular-nums text-ledger-text">{formatBRLFromCents(linha.valor_cents ?? 0)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-ledger-muted">No resultado (DRE)</dt><dd className="font-semibold text-ledger-text">Não entra: nem receita nem despesa</dd></div>
      </dl>
      <button type="button" className="admin-btn-primary mt-4 h-12 w-full text-base" disabled={!pode || !outra || gravar.isPending || sugestao?.livre === false}
        title={pode ? undefined : "Seu perfil precisa poder conciliar e movimentar contas"}
        onClick={() => gravar.mutate()}>
        <ArrowLeftRight aria-hidden className="mr-1 inline size-5" />
        {gravar.isPending ? "Gravando…" : contra ? "Lançar transferência e conferir as duas linhas" : "Lançar transferência e conferir"}
      </button>
      {!pode && <p className="mt-2 text-xs text-ledger-muted">Seu perfil precisa poder conciliar e movimentar contas para lançar transferências.</p>}
      <p className="mt-2 text-xs text-ledger-muted">Fica na auditoria e pode ser desfeita com motivo no quadro “Transferências entre contas da empresa”.</p>
    </div>
  );
}
