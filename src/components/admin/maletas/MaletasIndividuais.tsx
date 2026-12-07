import * as React from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, ScrollText, Search, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAdminRoles } from "@/components/admin/AdminShell";
import { imprimirPedidoConsignacao, imprimirPromissoriaMaleta } from "@/components/admin/maletas/DocumentosMaleta";
import { imprimirEtiquetaMaleta } from "@/components/admin/maletas/EtiquetaMaleta";
import { NotaFiscalMaleta, useNotasMaletas } from "@/components/admin/maletas/NotaFiscalMaleta";
import { SeloNotaTroca, type Pendencia } from "@/components/admin/maletas/TrocasPendentes";
import { STATUS_TRANSFERIR, TransferirMaletaBotao } from "@/components/admin/maletas/TransferirMaleta";
import { useCapabilities } from "@/lib/capabilities";
import { EmptyState, ErrorState, Panel, Skeleton, StatusBadge } from "@/components/admin/ui";
import { comCodigo } from "@/lib/busca-maletas";
import { SITUACAO_MALETA, brl, liberarParaConsultora, traduzir } from "@/lib/maletas";
import { buscarMaletasIndividuais, dataBR, type SituacaoIndividual } from "@/lib/remessas";

const TOM = { neutro: "neutral", aviso: "warning", ok: "success", erro: "danger" } as const;
const OPCOES: { v: SituacaoIndividual; r: string }[] = [
  { v: "abertas", r: "Em andamento" },
  { v: "encerradas", r: "Encerradas" },
  { v: "todas", r: "Todas" },
];

/** 0362: maletas abertas direto (sem remessa de praça nem representante, só um responsável). */
export function MaletasIndividuais() {
  const [texto, setTexto] = React.useState("");
  const [busca, setBusca] = React.useState("");
  const [situacao, setSituacao] = React.useState<SituacaoIndividual>("abertas");
  React.useEffect(() => {
    const t = setTimeout(() => setBusca(texto), 300);
    return () => clearTimeout(t);
  }, [texto]);
  const q = useQuery({
    queryKey: ["remessas", "individuais", busca, situacao],
    queryFn: () => buscarMaletasIndividuais(busca, situacao),
    placeholderData: (anterior) => anterior,
  });
  const linhas = q.data ?? [];

  // Mesmos botões e o mesmo processo da linha da maleta dentro de uma remessa (Pedido, Promissória, Etiqueta,
  // nota fiscal/DANFE, entrega e Transferir). Maleta individual não tem representante: a entrega é direta ou Correios.
  const qc = useQueryClient();
  const caps = useCapabilities();
  const podeMontar = caps.includes("kit.manage");
  const master = useAdminRoles().includes("master" as never);
  const podeNotaMaleta = master || podeMontar;
  const idsCiclos = React.useMemo(() => linhas.map((m) => m.cycle_id).sort(), [linhas]);
  const idsRemessas = React.useMemo(() => [...new Set(linhas.map((m) => m.remessa_id))].sort(), [linhas]);
  const notas = useNotasMaletas(idsCiclos);
  const remessas = useQuery({
    queryKey: ["remessas", "individuais-envio", idsRemessas],
    enabled: idsRemessas.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("remessas").select("id, praca_id, tipo_envio").in("id", idsRemessas);
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.id as string, { pracaId: (r.praca_id as string | null) ?? null, correio: r.tipo_envio === "correio" }]));
    },
  });
  const trocas = useQuery({
    queryKey: ["remessas", "trocas-pendentes", "individuais", idsCiclos],
    enabled: idsCiclos.length > 0 && podeNotaMaleta,
    queryFn: async () => {
      const { data, error } = await supabase.from("maleta_troca_pendencias" as never)
        .select("id, cycle_id, remessa_id, maleta, consultora_anterior_nome, consultora_nova_nome, nota_numero, criado_em, origem, motivo, auto_status, auto_erro")
        .in("cycle_id", idsCiclos).eq("status", "aberta");
      if (error) throw error;
      return new Map(((data ?? []) as unknown as Pendencia[]).map((t) => [t.cycle_id, t]));
    },
    refetchInterval: 60_000,
  });
  const [imprimindo, setImprimindo] = React.useState<string | null>(null);
  async function imprimir(cycleId: string, tipo: "pedido" | "promissoria" | "etiqueta") {
    setImprimindo(`${cycleId}:${tipo}`);
    try {
      if (tipo === "etiqueta") { await imprimirEtiquetaMaleta(cycleId); toast.success("Etiqueta enviada para a Argox."); }
      else if (tipo === "pedido") await imprimirPedidoConsignacao(cycleId);
      else await imprimirPromissoriaMaleta(cycleId);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível imprimir."); }
    finally { setImprimindo(null); }
  }
  const liberarMaleta = useMutation({
    mutationFn: (cycleId: string) => liberarParaConsultora(cycleId),
    onSuccess: (r) => {
      toast.success(r.repetida ? "Esta maleta já foi entregue à consultora." : "Entrega confirmada. Agora a consultora confere e aceita a maleta no app dela.");
      void qc.invalidateQueries({ queryKey: ["remessas"] });
      void qc.invalidateQueries({ queryKey: ["maletas"] });
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const pecas = linhas.reduce((a, m) => a + Number(m.pecas ?? 0), 0);
  const valor = linhas.reduce((a, m) => a + Number(m.valor_cents ?? 0), 0);

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <label className="grid min-w-[280px] flex-1 gap-1.5 text-sm">
            <span className="ledger-eyebrow">Buscar maleta individual</span>
            <span className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ledger-muted" />
              <input className="admin-input w-full pl-9 pr-9" value={texto} onChange={(e) => setTexto(e.target.value)}
                aria-label="Buscar maleta individual"
                placeholder="Maleta (MAL-00467), nº da remessa, consultora (nome, código ou CPF), responsável ou praça" />
              {texto && (
                <button type="button" aria-label="Limpar busca" onClick={() => setTexto("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ledger-muted hover:text-ledger-text">
                  <X className="size-4" />
                </button>
              )}
            </span>
          </label>
          <div role="radiogroup" aria-label="Situação" className="flex gap-1 rounded-[10px] border border-line-soft p-1">
            {OPCOES.map((o) => (
              <button key={o.v} type="button" role="radio" aria-checked={situacao === o.v} onClick={() => setSituacao(o.v)}
                className={`rounded-[8px] px-3 py-1.5 text-sm font-medium ${situacao === o.v ? "bg-primary text-primary-foreground" : "text-ledger-muted hover:text-ledger-text"}`}>
                {o.r}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-3 text-xs text-ledger-muted">
          Maletas abertas pelo botão "Nova maleta": sem praça de remessa nem representante, só com um responsável. Elas não aparecem na lista de remessas.
        </p>
      </Panel>

      <div className="grid gap-3 md:grid-cols-3">
        {[["Maletas", String(linhas.length)], ["Peças", String(pecas)], ["Valor consignado", brl(valor)]].map(([r, v]) => (
          <div key={r} className="rounded-xl border border-line-soft bg-surface p-4">
            <p className="ledger-eyebrow">{r}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ledger-text">{v}</p>
          </div>
        ))}
      </div>

      <Panel flush>
        {q.isLoading && <div className="space-y-2 p-6">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>}
        {q.isError && <div className="px-6"><ErrorState message={traduzir(q.error)} onRetry={() => void q.refetch()} /></div>}
        {q.isSuccess && linhas.length === 0 && (
          <div className="px-6 py-2">
            <EmptyState title={busca.trim().length >= 2 ? "Nenhuma maleta individual com essa busca" : "Nenhuma maleta individual"}
              description={busca.trim().length >= 2 ? "Confira o número da maleta, o nome ou o código da consultora." : "Quando uma maleta for aberta direto, sem remessa de praça, ela aparece aqui."} />
          </div>
        )}
        {linhas.length > 0 && (
          <div className="hidden grid-cols-[120px_minmax(0,1.6fr)_minmax(0,1fr)_110px_110px_120px_130px] gap-4 border-b border-line-soft px-6 py-3 text-xs font-medium text-ledger-muted lg:grid">
            <span>Maleta</span><span>Consultora</span><span>Responsável</span><span>Acerto</span><span className="text-right">Peças</span><span className="text-right">Valor</span><span>Situação</span>
          </div>
        )}
        {linhas.map((m) => {
          const s = SITUACAO_MALETA[m.status];
          const semPecas = !m.pecas;
          const rem = remessas.data?.get(m.remessa_id);
          const peloCorreio = rem?.correio === true;
          const troca = trocas.data?.get(m.cycle_id);
          const nome = comCodigo(m.consultora, m.consultora_codigo) || "Sem consultora";
          return (
            <div key={m.cycle_id} data-maleta-individual={m.maleta} className="border-b border-line-soft transition hover:bg-surface-muted">
              <Link to="/admin/maletas/$id" params={{ id: m.cycle_id }}
                className="grid grid-cols-1 gap-1 px-6 pt-3 text-sm lg:grid-cols-[120px_minmax(0,1.6fr)_minmax(0,1fr)_110px_110px_120px_130px] lg:items-center lg:gap-4">
                <span className="font-semibold tabular-nums text-ledger-text">{m.maleta}</span>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ledger-text">{nome}</span>
                  <span className="block truncate text-xs text-ledger-muted">Remessa {m.remessa_numero} · {m.praca}</span>
                </span>
                <span className="truncate text-ledger-muted">{m.responsavel}</span>
                <span className="tabular-nums text-ledger-muted">{dataBR(m.data_acerto)}</span>
                <span className="tabular-nums text-ledger-muted lg:text-right">{m.pecas} peças</span>
                <span className="tabular-nums font-semibold text-ledger-text lg:text-right">{brl(Number(m.valor_cents ?? 0))}</span>
                <StatusBadge tone={s ? TOM[s.tom] : "neutral"}>{s?.rotulo ?? m.status}</StatusBadge>
              </Link>
              <div className="flex flex-wrap items-center gap-2 px-6 pb-3 pt-2 lg:pl-[calc(1.5rem+120px+1rem)]" aria-label={`Documentos de ${m.maleta} · ${nome}`}>
                <button type="button" className="admin-btn h-9 px-3 text-xs" disabled={semPecas || imprimindo !== null}
                  onClick={() => void imprimir(m.cycle_id, "pedido")}>
                  <FileText aria-hidden className="size-3.5" /> {imprimindo === `${m.cycle_id}:pedido` ? "Preparando…" : "Pedido"}
                </button>
                <button type="button" className="admin-btn h-9 px-3 text-xs" disabled={semPecas || imprimindo !== null}
                  onClick={() => void imprimir(m.cycle_id, "promissoria")}>
                  <ScrollText aria-hidden className="size-3.5" /> {imprimindo === `${m.cycle_id}:promissoria` ? "Preparando…" : "Promissória"}
                </button>
                <button type="button" className="admin-btn h-9 px-3 text-xs" disabled={imprimindo !== null}
                  onClick={() => void imprimir(m.cycle_id, "etiqueta")}>
                  <Tag aria-hidden className="size-3.5" /> {imprimindo === `${m.cycle_id}:etiqueta` ? "Preparando…" : "Etiqueta"}
                </button>
                <NotaFiscalMaleta cycleId={m.cycle_id} status={m.status} nota={notas.porMaleta.get(m.cycle_id)} podeEmitir={podeNotaMaleta}
                  temConsultora={!!m.consultora_party_id} semPecas={semPecas} producao={notas.producao} />
                {troca && <SeloNotaTroca pendencia={troca} />}
                {peloCorreio && m.consultora_party_id && ["conferida", "expedida", "transito"].includes(m.status) && (
                  <Link to="/admin/maletas/$id" params={{ id: m.cycle_id }} hash="correios"
                    className="admin-btn admin-btn-primary h-9 px-3 text-xs"
                    title="Abre o painel Correios desta maleta: cotação, pré-postagem e etiqueta. Saída e entrega são confirmadas pelo rastreio.">
                    {m.status === "conferida" ? "Enviar pelos Correios" : "Rastreio Correios"}
                  </Link>
                )}
                {remessas.isSuccess && podeMontar && m.consultora_party_id && ["conferida", "expedida", "transito"].includes(m.status) && (!peloCorreio || master) && (
                  <button type="button" className="admin-btn admin-btn-primary h-9 px-3 text-xs" disabled={semPecas || liberarMaleta.isPending}
                    onClick={() => liberarMaleta.mutate(m.cycle_id)}>
                    <CheckCircle2 aria-hidden className="size-3.5" /> {liberarMaleta.isPending && liberarMaleta.variables === m.cycle_id ? "Confirmando…" : "Confirmar entrega"}
                  </button>
                )}
                {m.status === "recebida" && (
                  <span className="inline-flex h-9 items-center rounded-full bg-muted px-3 text-xs text-ledger-muted">Aguardando aceite da consultora</span>
                )}
                {podeNotaMaleta && remessas.isSuccess && STATUS_TRANSFERIR.includes(m.status) && m.status !== "rascunho" && (
                  <TransferirMaletaBotao cycleId={m.cycle_id} pracaId={rem?.pracaId ?? null} rotulo={`${m.maleta} · ${m.consultora ?? "sem consultora"}`} />
                )}
              </div>
            </div>
          );
        })}
      </Panel>
    </div>
  );
}
