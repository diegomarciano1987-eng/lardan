import { useCodigosPessoas } from "@/lib/codigos-consultoras";
import { comCodigo } from "@/lib/busca-maletas";
import { FotoPeca } from "@/components/FotoPeca";
import { EtiquetasImprimir } from "@/components/admin/EtiquetasImprimir";
import { imprimirRomaneio } from "@/components/admin/maletas/DocumentosMaleta";
import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AcoesMaletaRua } from "@/components/admin/maletas/AcoesMaletaRua";
import { CorreiosMaleta } from "@/components/admin/maletas/CorreiosMaleta";
import { RemessaDevolucaoMaleta } from "@/components/admin/maletas/RemessaDevolucaoMaleta";
import { ConferenciaPreBaixa } from "@/components/admin/maletas/ConferenciaPreBaixa";
import { CheckCircle2, ClipboardCheck, Printer, ScanBarcode, Send, Truck } from "lucide-react";
import { AjustesMaleta } from "@/components/admin/maletas/AjustesMaleta";
import { STATUS_TRANSFERIR } from "@/components/admin/maletas/TransferirMaleta";
import { AvisoNotaTrocaMaleta, DesfazerDevolucaoMaleta, LinkNotaNaRemessa } from "@/components/admin/maletas/TrocasPendentes";
import { MontagemLeitor } from "@/components/admin/maletas/MontagemLeitor";
import { ConferenciaMaleta } from "@/components/admin/maletas/ConferenciaMaleta";
import { SugestaoMontagem } from "@/components/admin/historico/SugestaoMontagem";
import { HistoricoJFlexPessoa } from "@/components/admin/historico/HistoricoPessoa";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { EtiquetaMaleta } from "@/components/admin/maletas/EtiquetaMaleta";
import { ComercialMaleta } from "@/components/admin/maletas/ComercialMaleta";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  Skeleton,
  StatusBadge,
  formatDateTime,
} from "@/components/admin/ui";
import { VariantPicker, type VariantOption } from "@/components/admin/VariantPicker";
import { Movimentacoes, PecasExtras } from "@/components/admin/maletas/Movimentacoes";
import { TermosMaleta } from "@/components/maletas/TermoAssinatura";
import { useCapabilities } from "@/lib/capabilities";
import {
  SITUACAO_MALETA,
  brl,
  liberarParaConsultora,
  conferir,
  confirmarEntrega,
  definirItem,
  detalheMaleta,
  encaminhar,
  expedir,
  imagem,
  publicarPeca,
  traduzir,
} from "@/lib/maletas";

export const Route = createFileRoute("/_authenticated/admin/maletas_/$id")({
  component: MaletaFicha,
  head: () => ({
    meta: [
      { title: "Maleta — Administração LARDAN" },
      { name: "description", content: "Composição e etiquetas das peças da maleta LARDAN." },
      { property: "og:title", content: "Maleta — Administração LARDAN" },
      { property: "og:description", content: "Composição e etiquetas das peças da maleta LARDAN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

const TOM = { neutro: "neutral", aviso: "warning", ok: "success", erro: "danger" } as const;

function MaletaFicha() {
  const { id } = Route.useParams();
  const caps = useCapabilities();
  const podeMontar = caps.includes("kit.manage");
  const qc = useQueryClient();

  const ficha = useQuery({ queryKey: ["maletas", "detalhe", id], queryFn: () => detalheMaleta(id) });
  const recarregar = () => qc.invalidateQueries({ queryKey: ["maletas"] });

  const [peca, setPeca] = React.useState<VariantOption | null>(null);
  const [qtd, setQtd] = React.useState(1);
  const [rota, setRota] = React.useState<"direta" | "representante">("direta");
  // 0477: maleta de remessa com representante (não Correios) sai por ele — a equipe não entrega direto
  const pelaRep = useQuery({
    queryKey: ["maletas", "entrega-pelo-representante", id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("kit_entrega_pelo_representante", { _cycle: id });
      if (error) throw error;
      return data === true;
    },
  });
  const viaRep = pelaRep.data === true;
  React.useEffect(() => { if (viaRep) setRota("representante"); }, [viaRep]);
  const [transporte, setTransporte] = React.useState("");
  const [rastreio, setRastreio] = React.useState("");
  const [leitor, setLeitor] = React.useState(false);
  const [conferindo, setConferindo] = React.useState(false);
  const [confirmando, setConfirmando] = React.useState(false);

  const add = useMutation({
    mutationFn: () => definirItem(id, peca!.id, qtd),
    onSuccess: () => {
      toast.success("Peça na maleta.");
      setPeca(null);
      setQtd(1);
      recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const remover = useMutation({
    mutationFn: (variantId: string) => definirItem(id, variantId, 0),
    onSuccess: () => recarregar(),
    onError: (e) => toast.error(traduzir(e)),
  });
  const conferirM = useMutation({
    mutationFn: () => conferir(id),
    onSuccess: (r) => {
      toast.success(r.repetida ? "Esta maleta já estava conferida." : "Conferida e estoque reservado.");
      recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const expedirM = useMutation({
    mutationFn: () => expedir(id, { rota, carrier: transporte, tracking_code: rastreio }),
    onSuccess: () => {
      toast.success("Maleta expedida.");
      recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const confirmarM = useMutation({
    mutationFn: (v: { transfer: string; recusar?: boolean; motivo?: string }) =>
      confirmarEntrega(v.transfer, { recusar: v.recusar ?? false, motivo: v.motivo ?? "" }),
    onSuccess: (r) => {
      toast.success(r.repetida ? "Esta entrega já estava registrada." : "Entrega registrada.");
      recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const encaminharM = useMutation({
    mutationFn: () => encaminhar(id, { carrier: transporte, tracking_code: rastreio }),
    onSuccess: (r) => {
      toast.success(r.repetida ? "Já existe entrega em andamento." : "Encaminhada à consultora.");
      recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const liberarM = useMutation({
    mutationFn: () => liberarParaConsultora(id),
    onSuccess: (r) => {
      toast.success(r.repetida ? "Esta maleta já foi entregue à consultora." : "Entrega confirmada. Agora a consultora confere e aceita a maleta no app dela.");
      recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const publicarM = useMutation({
    mutationFn: (v: { variant: string; publicar: boolean }) => publicarPeca(id, v.variant, v.publicar),
    onSuccess: () => recarregar(),
    onError: (e) => toast.error(traduzir(e)),
  });

  const codigoConsultora = useCodigosPessoas([ficha.data?.ciclo.consultora_party_id]);
  if (ficha.isLoading) return <Skeleton className="h-64" />;
  if (ficha.isError) return <ErrorState message={traduzir(ficha.error)} onRetry={() => void ficha.refetch()} />;
  const d = ficha.data!;
  const s = SITUACAO_MALETA[d.ciclo.status] ?? { rotulo: d.ciclo.status, tom: "neutro" as const };
  const montando = d.ciclo.status === "rascunho" || d.ciclo.status === "montagem";
  const consultoraRotulo = d.consultora ? comCodigo(d.consultora, d.ciclo.consultora_party_id ? codigoConsultora.data?.get(d.ciclo.consultora_party_id) : null) : null;
  const emTransito = d.entregas.filter((t) => t.situacao === "transito");
  const nomes: Record<string, string> = {};
  for (const c of d.composicao) nomes[c.variant_id] = `${c.referencia ? `${c.referencia} · ` : "Sem referência · "}${c.produto}${c.variante ? ` · ${c.variante}` : ""}`;
  for (const b of d.saldos) nomes[b.variant_id] ??= `${b.referencia ? `${b.referencia} · ` : "Sem referência · "}${b.produto}${b.variante ? ` · ${b.variante}` : ""}`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`Maleta ${d.maleta.codigo} · ciclo ${d.ciclo.cycle_no}`}
        title={consultoraRotulo ?? "Sem consultora definida"}
        description={`${d.ciclo.quantity_total} peças · ${brl(Number(d.ciclo.reference_total_cents ?? 0))} em valor de referência`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge tone={TOM[s.tom]}>{s.rotulo}</StatusBadge>
            <button type="button" className="admin-btn" onClick={() => void imprimirRomaneio(id, d.composicao, d.maleta.codigo, (d.ciclo as { due_at?: string | null }).due_at ?? null)}>
              <Printer aria-hidden className="size-4" /> Romaneio
            </button>
            <EtiquetasImprimir origens={d.composicao.map((c) => ({ variantId: c.variant_id, quantidade: c.quantidade }))} />
          </div>
        }
      />

      {podeMontar && <AvisoNotaTrocaMaleta cycleId={id} />}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="min-w-0 space-y-6">

          {leitor && (
            <MontagemLeitor
              cycleId={id}
              titulo={`Maleta ${d.maleta.codigo} · ${consultoraRotulo ?? "sem consultora"}`}
              composicao={d.composicao}
              codigoMaleta={d.maleta.codigo}
              dataAcerto={(d.ciclo as { due_at?: string | null }).due_at ?? null}
              aoFechar={() => setLeitor(false)}
            />
          )}
          {conferindo && (
            <ConferenciaMaleta
              cycleId={id}
              titulo={`Maleta ${d.maleta.codigo} · ${consultoraRotulo ?? "sem consultora"}`}
              composicao={d.composicao}
              aoConcluir={() => {
                setConferindo(false);
                recarregar();
              }}
              aoVoltar={() => setConferindo(false)}
            />
          )}
          {podeMontar && montando && (
            <Panel title="Montagem">
              <div className="mb-4 grid gap-2 sm:grid-cols-2">
                <button type="button" className="admin-btn admin-btn-primary justify-center py-4 text-base" onClick={() => setLeitor(true)}>
                  <ScanBarcode aria-hidden className="size-5" /> Montar com leitor de código
                </button>
                <button
                  type="button"
                  className="admin-btn justify-center py-4 text-base"
                  disabled={d.composicao.length === 0}
                  onClick={() => setConferindo(true)}
                >
                  <ClipboardCheck aria-hidden className="size-5" /> Conferência
                </button>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-72 flex-1">
                  <VariantPicker value={peca} onChange={setPeca} />
                </div>
                <input
                  type="number"
                  min={1}
                  className="admin-input w-24"
                  value={qtd}
                  onChange={(e) => setQtd(Math.max(1, Number(e.target.value)))}
                />
                <button
                  type="button"
                  className="admin-btn admin-btn-primary"
                  disabled={!peca || add.isPending}
                  onClick={() => add.mutate()}
                >
                  Adicionar
                </button>
              </div>
              <p className="mt-3 text-xs text-ledger-muted">
                A montagem é livre mesmo com estoque zerado (peças na rua, contagem pendente). O
                disponível no depósito aparece só como aviso, e a contagem regulariza depois.
              </p>
            </Panel>
          )}
          {podeMontar && montando && d.ciclo.consultora_party_id && (
            /* 0335: os dois parâmetros da consultora para a montadora, em abas */
            <Tabs defaultValue="vendas">
              <TabsList aria-label="Parâmetros da consultora">
                <TabsTrigger value="vendas">Histórico de vendas</TabsTrigger>
                <TabsTrigger value="smalldata">Histórico SmallData</TabsTrigger>
              </TabsList>
              <TabsContent value="vendas" className="mt-4">
                <SugestaoMontagem partyId={d.ciclo.consultora_party_id} />
              </TabsContent>
              <TabsContent value="smalldata" className="mt-4">
                <HistoricoJFlexPessoa partyId={d.ciclo.consultora_party_id} />
              </TabsContent>
            </Tabs>
          )}

          <Panel title="Composição · primeira leva" flush>
            {d.composicao.length === 0 ? (
              <div className="px-6">
                <EmptyState title="Maleta vazia" description="Adicione peças pela busca acima." />
              </div>
            ) : (
              d.composicao.map((c) => (
                <div
                  key={c.variant_id}
                  className="flex items-center gap-4 border-b border-line-soft px-6 py-3 last:border-0"
                >
                  <FotoPeca mediaId={c.media_id} variantId={c.variant_id} className="size-12 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ledger-text">
                      {c.referencia && <span className="mr-2 font-mono text-bronze">{c.referencia}</span>}
                      {c.produto}
                    </p>
                    <p className="text-xs text-ledger-muted">
                      {c.variante ?? "—"} {c.sku ? `· ${c.sku}` : ""}
                    </p>
                  </div>
                  <span className="tabular-nums text-sm">{c.quantidade} un</span>
                  <span className="tabular-nums text-sm font-semibold">{brl(c.valor_unitario * c.quantidade)}</span>
                  {podeMontar && montando && (
                    <button type="button" className="admin-btn" onClick={() => remover.mutate(c.variant_id)}>
                      Remover
                    </button>
                  )}
                </div>
              ))
            )}
          </Panel>

          {d.saldos.length > 0 && (
            <Panel title="Saldos da maleta" flush>
              {d.saldos.map((b) => (
                <div key={b.variant_id} className="flex flex-wrap items-center gap-4 border-b border-line-soft px-6 py-3 last:border-0">
                  <FotoPeca variantId={b.variant_id} alt={b.produto} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ledger-text">
                      {b.referencia && <span className="mr-2 font-mono text-bronze">{b.referencia}</span>}
                      {b.produto}
                    </p>
                    <p className="text-xs text-ledger-muted">{b.variante ?? "—"}</p>
                  </div>
                  <span className="text-xs text-ledger-muted">aceitas {b.aceito}</span>
                  <span className="text-xs text-ledger-muted">divergentes {b.divergente}</span>
                  <span className="text-xs text-ledger-muted">reservadas {b.reservado}</span>
                  <span className="text-sm font-semibold tabular-nums">disponível {b.disponivel}</span>
                  <button
                    type="button"
                    className="admin-btn"
                    onClick={() => publicarM.mutate({ variant: b.variant_id, publicar: !b.publicado })}
                  >
                    {b.publicado ? "Ocultar da vitrine" : "Mostrar na vitrine"}
                  </button>
                </div>
              ))}
            </Panel>
          )}

          <Movimentacoes cycleId={id} nomes={nomes} podeGerir={podeMontar} />

          <Panel title="Assinatura do termo">
            <TermosMaleta cycleId={id} titulo="Termos desta maleta" />
            <p className="mt-3 text-xs text-ledger-muted">
              Só a consultora destinatária assina. A gestão acompanha e baixa os arquivos, mas não aceita no lugar dela.
            </p>
          </Panel>

          <Panel title="Linha do tempo" flush>
            {d.eventos.length === 0 ? (
              <div className="px-6">
                <EmptyState title="Sem eventos" description="O histórico aparece conforme a maleta avança." />
              </div>
            ) : (
              d.eventos.map((e, i) => (
                <div key={i} className="border-b border-line-soft px-6 py-3 text-sm last:border-0">
                  <p className="font-semibold text-ledger-text">{e.kind}</p>
                  <p className="text-xs text-ledger-muted">
                    {formatDateTime(e.quando)}
                    {e.de || e.para ? ` · ${e.de ?? "—"} → ${e.para ?? "—"}` : ""}
                    {e.motivo ? ` · ${e.motivo}` : ""}
                  </p>
                </div>
              ))
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {/* 0343: peças extras no topo, perto de Correios e Identificação */}
          {!montando && (
            <PecasExtras
              cycleId={id}
              nomes={nomes}
              consultoraPartyId={d.ciclo.consultora_party_id}
              podeAcrescentar={podeMontar || caps.includes("kit.acrescimo")}
              emOperacao={["transito", "recebida", "operacao"].includes(d.ciclo.status)}
            />
          )}
          {["operacao", "acerto", "encerrada"].includes(d.ciclo.status) && (
            <ConferenciaPreBaixa cycleId={id} podeConferir={podeMontar} />
          )}
          {(podeMontar || caps.includes("collection.operate") || caps.includes("finance.receivable.manage")) && (
            <AcoesMaletaRua cycleId={id} status={d.ciclo.status} temConsultora={!!d.ciclo.consultora_party_id} />
          )}
          {podeMontar && <RemessaDevolucaoMaleta cycleId={id} status={d.ciclo.status} />}
          {d.ciclo.status === "cancelada" && <DesfazerDevolucaoMaleta cycleId={id} maleta={d.maleta.codigo} />}
          {podeMontar && d.ciclo.consultora_party_id && ["conferida", "expedida", "transito", "recebida", "operacao", "acerto", "encerrada"].includes(d.ciclo.status) && (
            <div id="correios" className="scroll-mt-24"><CorreiosMaleta cycleId={id} status={d.ciclo.status} comRepresentante={!!d.ciclo.representante_party_id} /></div>
          )}
          {!["rascunho", "montagem", "cancelada"].includes(d.ciclo.status) && <ComercialMaleta cycleId={id} />}
          {podeMontar && STATUS_TRANSFERIR.includes(d.ciclo.status) && (
            <AjustesMaleta cycleId={id} status={d.ciclo.status} />
          )}
          <Panel title="Identificação">
            <div className="flex flex-col items-center gap-3">
              <EtiquetaMaleta cycleId={id} preview />
              <p className="text-center text-xs text-ledger-muted">
                O código abre a maleta dentro do sistema, para quem tem permissão. Não expõe composição,
                pessoas nem valores a quem não está autenticado.
              </p>
            </div>
          </Panel>

          {podeMontar && (
            <Panel title="Operação">
              <div className="space-y-3">
                <button
                  type="button"
                  className="admin-btn admin-btn-primary w-full"
                  disabled={!montando || conferirM.isPending}
                  onClick={() => conferirM.mutate()}
                >
                  <CheckCircle2 aria-hidden className="size-4" /> Conferir e reservar estoque
                </button>

                <div className="grid gap-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={`admin-btn flex-1 ${rota === "direta" ? "admin-btn-primary" : ""}`}
                      disabled={viaRep || pelaRep.isPending}
                      title={viaRep ? "Maleta de remessa com representante: sai por ele." : undefined}
                      onClick={() => setRota("direta")}
                    >
                      Entrega direta
                    </button>
                    <button
                      type="button"
                      className={`admin-btn flex-1 ${rota === "representante" ? "admin-btn-primary" : ""}`}
                      onClick={() => setRota("representante")}
                    >
                      Via representante
                    </button>
                  </div>
                  <input
                    className="admin-input"
                    placeholder="Transportadora (opcional)"
                    value={transporte}
                    onChange={(e) => setTransporte(e.target.value)}
                  />
                  <input
                    className="admin-input"
                    placeholder="Código de rastreio (opcional)"
                    value={rastreio}
                    onChange={(e) => setRastreio(e.target.value)}
                  />
                  {!confirmando ? (
                    <button
                      type="button"
                      className="admin-btn w-full"
                      disabled={d.ciclo.status !== "conferida" || expedirM.isPending}
                      onClick={() => setConfirmando(true)}
                    >
                      <Send aria-hidden className="size-4" /> Expedir
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-line p-3">
                      <p className="text-sm font-semibold text-ledger-text">
                        Confirmar expedição para {rota === "direta" ? d.consultora ?? "a consultora" : "o representante"}?
                      </p>
                      <p className="text-xs text-ledger-muted">
                        {d.ciclo.quantity_total} peças · {brl(Number(d.ciclo.reference_total_cents ?? 0))}
                      </p>
                      <div className="flex gap-2">
                        <button type="button" className="admin-btn flex-1" onClick={() => setConfirmando(false)}>
                          Voltar
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-primary flex-1"
                          disabled={expedirM.isPending}
                          onClick={() => expedirM.mutate(undefined, { onSettled: () => setConfirmando(false) })}
                        >
                          <CheckCircle2 aria-hidden className="size-4" /> Confirmar expedição
                        </button>
                      </div>
                    </div>
                  )}
                  <LinkNotaNaRemessa cycleId={id} />
                </div>
              </div>
            </Panel>
          )}

          <Panel title="Entregas" flush>
            {d.entregas.length === 0 ? (
              <div className="px-6">
                <EmptyState title="Nenhuma entrega" description="A cadeia de custódia começa na expedição." />
              </div>
            ) : (
              d.entregas.map((t) => (
                <div key={t.id} className="space-y-2 border-b border-line-soft px-6 py-4 last:border-0">
                  <p className="text-sm font-semibold text-ledger-text">
                    #{t.seq} · {t.de ?? "Matriz"} → {t.para ?? "—"}
                  </p>
                  <p className="text-xs text-ledger-muted">
                    {t.situacao}
                    {t.rastreio ? ` · ${t.rastreio}` : ""}
                    {t.entregue_em ? ` · entregue ${formatDateTime(t.entregue_em)}` : ""}
                    {t.motivo ? ` · ${t.motivo}` : ""}
                  </p>
                  {t.situacao === "transito" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => confirmarM.mutate({ transfer: t.id })}
                      >
                        <Truck aria-hidden className="size-4" /> Confirmar entrega
                      </button>
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() =>
                          confirmarM.mutate({ transfer: t.id, recusar: true, motivo: "Recusada na conferência" })
                        }
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
            {!viaRep && emTransito.length === 0 && d.ciclo.status === "transito" && podeMontar && (
              <div className="px-6 py-4">
                <button type="button" className="admin-btn" onClick={() => encaminharM.mutate()}>
                  Encaminhar à consultora
                </button>
              </div>
            )}
            {!viaRep && d.custodia && d.ciclo.status === "transito" && d.ciclo.custodian_party_id !== d.ciclo.consultora_party_id && (
              <div className="px-6 py-4">
                <button type="button" className="admin-btn" onClick={() => encaminharM.mutate()}>
                  Encaminhar à consultora
                </button>
              </div>
            )}
          </Panel>

          {podeMontar && d.ciclo.consultora_party_id &&
            ["conferida", "expedida", "transito", "recebida"].includes(d.ciclo.status) && (
            <Panel title="Entregar para a consultora">
              {d.ciclo.status === "recebida" ? (
                <p className="text-sm text-ledger-muted">
                  Entregue. Aguardando a consultora conferir e aceitar a maleta no app dela.
                </p>
              ) : viaRep || pelaRep.isPending ? (
                <p className="text-sm text-ledger-muted">
                  {pelaRep.isPending ? "Conferindo a rota de entrega…" : (
                    <>
                      <strong className="text-ledger-text">Esta maleta é entregue pelo representante.</strong>{" "}
                      A equipe entrega a maleta ao representante (botão "Entregar ao representante" na remessa, ou "Via representante" aqui em Operação).
                      Ele confirma no aplicativo que recebeu, entrega em mãos e a consultora confere e aceita. A entrega direta fica desligada para não tirar a maleta da lista dele.
                    </>
                  )}
                </p>
              ) : (
                <>
                  <p className="text-sm text-ledger-muted">
                    Já conferida e impressa? Um clique confirma a entrega. Depois, a consultora confere e aceita no app dela.
                    Fica registrado o seu login, a data e a hora.
                  </p>
                  <button
                    type="button"
                    className="admin-btn admin-btn-primary mt-4 w-full"
                    disabled={liberarM.isPending}
                    onClick={() => liberarM.mutate()}
                  >
                    <CheckCircle2 aria-hidden className="size-4" /> {liberarM.isPending ? "Confirmando…" : "Confirmar entrega à consultora"}
                  </button>
                </>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
