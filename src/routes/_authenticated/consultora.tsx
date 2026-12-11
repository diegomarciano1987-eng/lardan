import { comReferencia, useReferencias } from "@/lib/referencias-pecas";
import { marcarAppConsultora } from "@/components/vitrine/VoltarAoApp";
import { Biblioteca } from "@/components/consultora/Biblioteca";
import { AcertoApp } from "@/components/consultora/AcertoApp";
import { PecasExtrasConsultora, RemarcadasConsultora } from "@/components/consultora/PecasExtrasConsultora";
import { MeuFinanceiro } from "@/components/consultora/MeuFinanceiro";
import { Indicacoes } from "@/components/consultora/Indicacoes";
import { PedidosConsultora } from "@/components/consultora/PedidosConsultora";
import { FotoPeca } from "@/components/FotoPeca";
import { BotaoFotoPropria, useFotosProprias } from "@/components/vitrine/FotosPropriasMaleta";
import * as React from "react";
import { Movimentacoes } from "@/components/admin/maletas/Movimentacoes";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ciclosDoGrupo } from "@/lib/pre-baixa";
import { BriefcaseBusiness, PackageCheck, ShoppingBag, Store } from "lucide-react";
import { toast } from "sonner";
import { Estudio } from "@/components/vitrine/Estudio";
import { CascaConsultora, Clientes, FichaCliente, FormCliente, Inicio, Mais, NovoPedido, Topo, type AbaApp, type Ir, type Nav } from "@/components/consultora/AppConsultora";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AcessoNaoLiberado } from "@/components/site/AcessoNaoLiberado";
import { ConexaoInstavel } from "@/components/site/ConexaoInstavel";
import { estadoPermissao } from "@/lib/sessao-regras";
import { fetchMyRoles } from "@/lib/session";
import { portaLiberada } from "@/lib/portas";
import { useServerFn } from "@tanstack/react-start";
import { iniciarAssinatura } from "@/lib/clicksign.functions";
import { TermosMaleta, useSituacaoTermo } from "@/components/maletas/TermoAssinatura";
import {
  SITUACAO_MALETA,
  SITUACAO_PEDIDO,
  aceitar,
  brl,
  chaveIdempotencia,
  confirmarEntrega,
  detalheMaleta,
  imagem,
  listarMaletas,
  listarPedidos,
  mudarSituacaoPedido,
  publicarPeca,
  traduzir,
  type TipoDivergencia,
  type EntregaMaleta,
} from "@/lib/maletas";
import { buscarPecas } from "@/lib/consultora";
import { FotosDivergencia } from "@/components/consultora/FotosDivergencia";
import { conferenciaMaleta, pendenciasAceite } from "@/lib/aceite-maleta";
import { Button } from "@/components/ui/button";
import { CartaoLiga } from "@/components/consultora/LigaEAcerto";
import { iconeCategoria } from "@/lib/consultora-combinado";
import { clientesQuery, ganhosQuery, pedidosQuery } from "@/lib/consultora-queries";
import { estadoAceite } from "@/lib/consultora-progresso";
import { FinanceiroFamilia } from "@/components/familia/FinanceiroFamilia";
import { HistoricoVendas } from "@/components/consultora/HistoricoVendas";
import { Vendidos } from "@/components/consultora/Vendidos";
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const ABAS_VALIDAS: AbaApp[] = ["inicio", "clientes", "pedidos", "maleta", "vitrine", "historico", "indicacoes", "biblioteca", "financeiro", "vendas", "vendidos", "familia", "mais", "novo", "jornada", "liga"];
const str = (v: unknown) => (typeof v === "string" && v.length > 0 && v.length < 200 ? v : undefined);

export const Route = createFileRoute("/_authenticated/consultora")({
  validateSearch: (s: Record<string, unknown>): { aba?: AbaApp | undefined; id?: string | undefined; modo?: "nova" | "editar" | undefined; q?: string | undefined } => ({
    aba: ABAS_VALIDAS.includes(s["aba"] as AbaApp) ? (s["aba"] as AbaApp) : undefined,
    id: str(s["id"]),
    modo: s["modo"] === "nova" || s["modo"] === "editar" ? s["modo"] : undefined,
    q: str(s["q"]),
  }),
  component: AreaConsultora,
  head: () => ({
    meta: [
      { title: "Minha área — Consultora LARDAN" },
      { name: "description", content: "Clientes, pedidos, maleta e vitrine da consultora LARDAN." },
      { property: "og:title", content: "Minha área — Consultora LARDAN" },
      { property: "og:description", content: "Área de atendimento e vendas da consultora LARDAN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "theme-color", content: "#1c1614" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "LARDAN" },
    ],
    // Atalho instalável existe só na área da consultora.
    links: [
      { rel: "manifest", href: "/consultora.webmanifest" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/consultora-apple-180.png" },
    ],
  }),
});

type Aba = "maleta" | "vitrine" | "pedidos" | "historico";

const ABAS: { id: Aba; rotulo: string; icone: typeof Store }[] = [
  { id: "maleta", rotulo: "Minha maleta", icone: BriefcaseBusiness },
  { id: "vitrine", rotulo: "Minha vitrine", icone: Store },
  { id: "pedidos", rotulo: "Pedidos", icone: ShoppingBag },
  { id: "historico", rotulo: "Entregas", icone: PackageCheck },
];

function Cartao({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line-soft bg-surface p-5 ${className}`}>{children}</section>;
}

/* ---------------- maleta ---------------- */
function MinhaMaleta({ cycleId, obrigatoria = false }: { cycleId: string | null; obrigatoria?: boolean }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const qc = useQueryClient();
  const [divergencias, setDivergencias] = React.useState<Record<string, number>>({});
  const [tipos, setTipos] = React.useState<Record<string, TipoDivergencia>>({});
  const [motivos, setMotivos] = React.useState<Record<string, string>>({});
  const [chave] = React.useState(chaveIdempotencia);
  const [buscaPeca, setBuscaPeca] = React.useState("");
  const [catPeca, setCatPeca] = React.useState("");
  const [soDisp, setSoDisp] = React.useState(false);
  const opcoes = useQuery({ queryKey: ["consultora", "pecas", "opcoes"], queryFn: () => buscarPecas() });
  const proprias = useFotosProprias(user.id);
  const catDe = React.useMemo(() => Object.fromEntries((opcoes.data ?? []).filter((p) => p.cycle_id === cycleId && p.categoria).map((p) => [p.variant_id, p.categoria as string])), [opcoes.data, cycleId]);

  const ficha = useQuery({
    queryKey: ["consultora", "maleta", cycleId, user.id],
    queryFn: () => { if (!cycleId) throw new Error("Maleta não selecionada."); return conferenciaMaleta(cycleId); },
    enabled: !!cycleId,
  });
  const termo = useSituacaoTermo(cycleId);
  const exigeTermo = !!termo.data && termo.data.modo !== "desligado";
  const termoAtivo = termo.data?.termos.find((t) => ["preparado", "enviado", "assinado"].includes(t.estado));
  const assinar = useServerFn(iniciarAssinatura);
  const recarregar = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ["consultora"] }), qc.invalidateQueries({ queryKey: ["termo-maleta"] })]);
  };
  React.useEffect(() => {
    if (termo.data?.termos.some((t) => t.estado === "finalizado")) void qc.invalidateQueries({ queryKey: ["consultora"] });
  }, [termo.data, qc]);

  const confirmar = useMutation({
    mutationFn: (transfer: string) => confirmarEntrega(transfer),
    onSuccess: async () => {
      toast.success("Recebimento confirmado.");
      await recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const aceite = useMutation({
    mutationFn: () => {
      if (!cycleId || !ficha.data || !termo.data) throw new Error("Aguarde a conferência e a verificação do termo.");
      if (ficha.data.ciclo.status !== "recebida") throw new Error("Confirme primeiro o recebimento físico da maleta.");
      const itens = (ficha.data?.composicao ?? []).map((c) => {
        const div = Math.min(Math.max(divergencias[c.variant_id] ?? 0, 0), c.quantidade);
        const tipo = tipos[c.variant_id] ?? "faltante";
        return {
          variant_id: c.variant_id,
          qty_accepted: c.quantidade - div,
          qty_divergent: div,
          ...(div > 0
            ? {
                tipo_divergencia: tipo,
                motivo:
                  motivos[c.variant_id]?.trim() ||
                  (tipo === "faltante" ? "Peça não veio na maleta" : "Peça recebida com defeito"),
              }
            : {}),
        };
      });
      if (exigeTermo) {
        return assinar({ data: { cycleId, itens, chave } }).then((r) => {
          if (!r.ok) throw new Error(r.faltando?.length ? `${r.erro} Falta: ${r.faltando.join(", ")}.` : r.erro);
          return { termo: true, canal: r.canal } as { termo: boolean; canal?: string; repetida?: boolean };
        });
      }
      return aceitar(cycleId, itens, chave).then((r) => ({ termo: false, repetida: r.repetida }) as { termo: boolean; canal?: string; repetida?: boolean });
    },
    onSuccess: async (r) => {
      if (r.termo) toast.success(`Termo gerado. Enviamos o link de assinatura para o seu ${r.canal === "whatsapp" ? "WhatsApp" : "e-mail"}.`);
      else toast.success(r.repetida ? "Aceite já registrado." : "Aceite registrado. Suas peças já estão liberadas.");
      await recarregar();
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const publicar = useMutation({
    mutationFn: (v: { variant: string; publicar: boolean }) => publicarPeca(cycleId!, v.variant, v.publicar),
    onSuccess: () => recarregar(),
    onError: (e) => toast.error(traduzir(e)),
  });

  // 0341: referência sempre junto do nome da peça
  const refs = useReferencias([...(ficha.data?.composicao ?? []).map((c) => c.variant_id), ...(ficha.data?.saldos ?? []).map((b) => b.variant_id)]);
  const refDe = (variantId: string) => (ficha.data?.composicao ?? []).find((c) => c.variant_id === variantId)?.referencia || refs.data?.get(variantId) || null;
  if (!cycleId) {
    return (
      <div className="space-y-4">
        <Cartao>
          <p className="font-semibold">Nenhuma maleta com você no momento.</p>
          <p className="mt-1 text-sm text-ledger-muted">
            Assim que a matriz expedir uma maleta para o seu nome, ela aparece aqui para conferência.
          </p>
        </Cartao>
        <RemarcadasConsultora />
      </div>
    );
  }
  if (ficha.isLoading) return <Cartao>Carregando sua maleta…</Cartao>;
  if (ficha.isError) return <Cartao>{traduzir(ficha.error)}</Cartao>;

  const d = ficha.data;
  if (!d) return <Cartao>Não foi possível carregar a conferência.</Cartao>;
  const s = SITUACAO_MALETA[d.ciclo.status];
  const aguardandoRecebimento = d.entregas.find(
    (t) => t.situacao === "transito" && t.para_party_id === d.ciclo.consultora_party_id,
  );
  // 0254: maleta com o representante (ainda não entregue em mãos): só divulgação, sem conferência nem venda
  const comRepresentante = ["expedida", "transito"].includes(d.ciclo.status) && !aguardandoRecebimento;
  const precisaAceitar = !comRepresentante && ["expedida", "transito", "recebida"].includes(d.ciclo.status);
  // Mesmo botão (mesma ação e travas) no topo e no fim da lista: a consultora não precisa rolar todas as peças para aceitar.
  const botaoAceite = (posicao: "topo" | "rodape") => termoAtivo ? null : (
    <Button
      data-aceite={posicao}
      className="mt-4 min-h-14 w-full whitespace-normal text-base"
      disabled={aceite.isPending || confirmar.isPending || d.ciclo.status !== "recebida" || !termo.data || termo.isError}
      onClick={() => aceite.mutate()}
    >
      {aceite.isPending ? "Registrando…" : exigeTermo ? "Conferi as peças — gerar termo e assinar" : Object.values(divergencias).some((n) => n > 0) ? "Confirmar conferência com divergência" : "Conferi e recebi todas as peças"}
    </Button>
  );

  return (
    <div className="space-y-4">
      <Cartao>
        <p className="text-xs uppercase tracking-widest text-ledger-muted">
          Maleta {d.maleta.codigo} · ciclo {d.ciclo.cycle_no}
        </p>
        {d.remessa_numero != null && <p className="mt-2 text-base font-semibold">Remessa {String(d.remessa_numero).padStart(5, "0")}</p>}
        <p className="mt-1 text-2xl font-semibold">{d.ciclo.status === "operacao" ? "Está com você" : s?.rotulo ?? d.ciclo.status}</p>
        <p className="mt-1 text-sm text-ledger-muted">
          {d.ciclo.quantity_total} peças · valor de venda {brl(Number(d.ciclo.reference_total_cents ?? 0))}
        </p>
        <p className="mt-3 text-xs text-ledger-muted">
          Valor de venda das peças enviadas para você. Não é o valor do acerto.
        </p>
      </Cartao>

      {["operacao", "acerto", "encerrada"].includes(d.ciclo.status) && <AcertoApp cycleId={cycleId} podeComecar={d.ciclo.status !== "encerrada"} />}
      {cycleId && <PecasExtrasConsultora cycleIds={[cycleId]} />}
      <RemarcadasConsultora />

      {comRepresentante && (
        <Cartao className="border-primary">
          <p className="font-semibold">Sua maleta está a caminho com o representante</p>
          <p className="mt-1 text-sm text-ledger-muted">
            As peças já aparecem na sua vitrine para você divulgar. Para vender, espere o representante entregar a maleta em mãos;
            depois você confirma aqui que recebeu e confere as peças.
          </p>
        </Cartao>
      )}

      {aguardandoRecebimento && (
        <Cartao className="border-warning">
          <p className="font-semibold">Sua maleta chegou?</p>
          <p className="mt-1 text-sm text-ledger-muted">Confirme o recebimento para depois conferir peça por peça.</p>
          <DetalheEntrega t={aguardandoRecebimento} />
          <Button
            className="mt-3 min-h-12 w-full"
            disabled={confirmar.isPending}
            onClick={() => confirmar.mutate(aguardandoRecebimento.id)}
          >
            Confirmar recebimento
          </Button>
        </Cartao>
      )}

      {termoAtivo && (
        <Cartao className="border-warning">
          <p className="font-semibold">Aguardando confirmação da assinatura</p>
          <p className="mt-1 text-sm text-ledger-muted">
            Abra o link que enviamos e assine o termo. Assim que a assinatura for confirmada, sua maleta fica pronta para operação.
          </p>
        </Cartao>
      )}
      {termo.data?.termos.some((t) => t.estado === "finalizado") && (
        <Cartao className="border-success">
          <p className="font-semibold">Seu termo foi assinado e a maleta está pronta para operação.</p>
        </Cartao>
      )}
      {cycleId && (termo.data?.termos.length ?? 0) > 0 && (
        <Cartao>
          <TermosMaleta cycleId={cycleId} />
        </Cartao>
      )}

      {precisaAceitar && (
        <Cartao>
          <p className="font-semibold">Conferência</p>
          <p className="mt-1 text-sm text-ledger-muted">
            Toda peça precisa ser classificada: o que você não informar como faltante ou com defeito
            é registrado como recebido em ordem.
          </p>
          {botaoAceite("topo")}
          <div className="mt-4 space-y-4">
            {d.composicao.map((c, index) => {
              const div = Math.min(Math.max(divergencias[c.variant_id] ?? 0, 0), c.quantidade);
              return (
                <div key={c.variant_id} className="space-y-2 border-b border-line-soft pb-3 last:border-0">
                  {(index === 0 || d.composicao[index - 1]?.categoria !== c.categoria) && <h3 className="py-2 text-lg font-semibold text-foreground">{c.categoria || "Peças"}</h3>}
                  <div className="flex items-center gap-3">
                    <FotoPeca mediaId={c.media_id} variantId={c.variant_id} className="size-14 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold leading-snug">{c.produto}</p>
                      <p className="text-base font-semibold text-foreground">Referência: {c.referencia || "Sem referência"}</p>
                      <p className="text-[0.95rem] text-ledger-muted">
                        {c.variante ?? "Sem variação"} · enviadas {c.quantidade} · aceitas {c.quantidade - div}
                      </p>
                      <p className="text-base text-foreground">{brl(c.valor_unitario)} / unidade · Total {brl(c.valor_unitario * c.quantidade)}</p>
                    </div>
                  </div>
                  {!termoAtivo && <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[0.95rem]">Unidades com problema</span>
                    <div className="flex items-center gap-2" role="group" aria-label={`Unidades com problema de ${c.produto}`}>
                      <button type="button" className="admin-btn size-12 justify-center p-0 text-xl" aria-label="Diminuir"
                        disabled={div <= 0}
                        onClick={() => setDivergencias((v) => ({ ...v, [c.variant_id]: Math.max(0, div - 1) }))}>−</button>
                      <span className="w-10 text-center text-xl font-semibold num" aria-live="polite">{div}</span>
                      <button type="button" className="admin-btn size-12 justify-center p-0 text-xl" aria-label="Aumentar"
                        disabled={div >= c.quantidade}
                        onClick={() => setDivergencias((v) => ({ ...v, [c.variant_id]: Math.min(c.quantidade, div + 1) }))}>+</button>
                    </div>
                  </div>}
                  {div > 0 && !termoAtivo && (
                    <div className="grid gap-2">
                      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={`Tipo da divergência de ${c.produto}`}>
                        {([["faltante", "Não veio na maleta"], ["defeito", "Veio com defeito"]] as const).map(([v, r]) => {
                          const sel = (tipos[c.variant_id] ?? "faltante") === v;
                          return (
                            <button key={v} type="button" role="radio" aria-checked={sel}
                              onClick={() => setTipos((t) => ({ ...t, [c.variant_id]: v as TipoDivergencia }))}
                              className={`min-h-12 rounded-xl border px-3 text-[0.95rem] font-medium ${sel ? "border-ink bg-ink text-warm-ivory" : "border-line bg-surface"}`}>
                              {sel ? "✓ " : ""}{r}
                            </button>
                          );
                        })}
                      </div>
                      <label className="grid gap-1">
                        <span className="text-[0.95rem] font-medium">O que aconteceu?</span>
                        <input
                          className="admin-input"
                          autoComplete="off"
                          placeholder="Ex.: veio sem o fecho"
                          value={motivos[c.variant_id] ?? ""}
                          onChange={(e) => setMotivos((v) => ({ ...v, [c.variant_id]: e.target.value }))}
                        />
                      </label>
                      <FotosDivergencia cycleId={cycleId} variantId={c.variant_id} produto={c.produto} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {botaoAceite("rodape")}
          {termo.isError && <p role="alert" className="mt-3 text-destructive">{traduzir(termo.error)} <Button variant="outline" onClick={() => void termo.refetch()}>Tentar novamente</Button></p>}
          {d.ciclo.status !== "recebida" && <p className="mt-3 text-base text-ledger-muted">A conferência só pode ser confirmada depois de registrar o recebimento físico.</p>}
          {exigeTermo && (
            <p className="mt-2 text-sm text-ledger-muted">
              Revise as informações acima. O termo será gerado exatamente com esta conferência.
            </p>
          )}
        </Cartao>
      )}

      {!obrigatoria && d.saldos.length > 0 && (() => {
        const termo = semAcento(buscaPeca.trim());
        const lista = d.saldos.filter((b) => (!catPeca || catDe[b.variant_id] === catPeca) && (!soDisp || b.disponivel > 0)
          && (!termo || semAcento(`${refDe(b.variant_id) ?? ""} ${b.produto} ${b.variante ?? ""}`).includes(termo)));
        const cats = Array.from(new Set(d.saldos.map((b) => catDe[b.variant_id]).filter((c): c is string => !!c)));
        return (
        <Cartao>
          <p className="font-semibold">Minhas peças <span className="font-normal text-ledger-muted">· <span data-testid="minhas-pecas-total">{lista.reduce((t, x) => t + Number((soDisp ? x.disponivel : x.alocado) ?? 0), 0)} de {d.saldos.reduce((t, x) => t + Number(x.alocado ?? 0), 0)} peças</span></span></p>
          <input type="search" aria-label="Buscar peça na maleta" placeholder="Buscar peça pela referência ou nome" value={buscaPeca} onChange={(e) => setBuscaPeca(e.target.value)} className="admin-input mt-3 min-h-12 text-base" />
          <div role="radiogroup" aria-label="Categoria" className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {["", ...cats].map((c) => (
              <button key={c || "todas"} type="button" role="radio" aria-checked={catPeca === c} onClick={() => setCatPeca(c)}
                className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 text-[0.98rem] font-medium ${catPeca === c ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
                <span aria-hidden>{iconeCategoria(c)}</span>{c || "Todas"}
              </button>
            ))}
            <button type="button" role="switch" aria-checked={soDisp} onClick={() => setSoDisp(!soDisp)}
              className={`min-h-12 shrink-0 rounded-full border px-4 text-[0.98rem] font-medium ${soDisp ? "border-primary bg-primary/10" : "border-border bg-card"}`}>{soDisp ? "✓ " : ""}Só disponíveis</button>
          </div>
          {lista.length === 0 && <p className="mt-4 text-base text-ledger-muted">Nenhuma peça com esse filtro.</p>}
          <div className="mt-4 space-y-3">
            {lista.map((b) => (
              <div key={b.variant_id} className="flex items-center gap-3">
                {(() => {
                  const mini = proprias.data?.mapa[b.variant_id]
                    ? <img src={proprias.data.mapa[b.variant_id]} alt="" className="size-14 shrink-0 rounded-xl object-cover" loading="lazy" />
                    : <FotoPeca mediaId={b.media_id} variantId={b.variant_id} className="size-14 rounded-xl" />;
                  return proprias.data?.party
                    ? <BotaoFotoPropria userId={user.id} party={proprias.data.party} variantId={b.variant_id} produto={b.produto}
                        temPropria={proprias.data.tem.has(b.variant_id)} temOficial={!!b.media_id}>{mini}</BotaoFotoPropria>
                    : mini;
                })()}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{comReferencia(refDe(b.variant_id), b.produto)}</p>
                  <p className="text-xs text-ledger-muted">
                    disponível {b.disponivel} · reservadas {b.reservado}
                    {b.divergente > 0 ? ` · divergentes ${b.divergente}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => publicar.mutate({ variant: b.variant_id, publicar: !b.publicado })}
                >
                  {b.publicado ? "Na vitrine" : "Oculta"}
                </button>
              </div>
            ))}
          </div>
        </Cartao>
        );
      })()}

      {!obrigatoria && <Movimentacoes
        cycleId={cycleId}
        nomes={Object.fromEntries([
          ...d.composicao.map((c) => [c.variant_id, `${comReferencia(c.referencia, c.produto)}${c.variante ? ` · ${c.variante}` : ""}`] as const),
          ...d.saldos.map((b) => [b.variant_id, `${comReferencia(refDe(b.variant_id), b.produto)}${b.variante ? ` · ${b.variante}` : ""}`] as const),
        ])}
        podeGerir={false}
      />}
    </div>
  );
}

/* ---------------- 0354: duas maletas da mesma remessa e do mesmo acerto, juntas para a consultora ---------------- */
function MaletaUnida({ cycleIds }: { cycleIds: string[] }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const qc = useQueryClient();
  const [buscaPeca, setBuscaPeca] = React.useState("");
  const [catPeca, setCatPeca] = React.useState("");
  const [soDisp, setSoDisp] = React.useState(false);
  const proprias = useFotosProprias(user.id);
  const opcoes = useQuery({ queryKey: ["consultora", "pecas", "opcoes"], queryFn: () => buscarPecas() });
  const fichas = useQueries({ queries: cycleIds.map((id) => ({ queryKey: ["consultora", "maleta", id, user.id], queryFn: () => conferenciaMaleta(id) })) });
  const publicar = useMutation({
    mutationFn: (v: { cycle: string; variant: string; publicar: boolean }) => publicarPeca(v.cycle, v.variant, v.publicar),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["consultora"] }),
    onError: (e) => toast.error(traduzir(e)),
  });
  const prontas = fichas.every((f) => f.data);
  const saldos = prontas ? fichas.flatMap((f, i) => (f.data!.saldos ?? []).map((b) => ({ ...b, cycle_id: cycleIds[i]!, maleta: f.data!.maleta.codigo }))) : [];
  const composicao = prontas ? fichas.flatMap((f) => f.data!.composicao ?? []) : [];
  const refs = useReferencias(saldos.map((b) => b.variant_id));
  const refDe = (v: string) => composicao.find((c) => c.variant_id === v)?.referencia || refs.data?.get(v) || null;
  const catDe = React.useMemo(() => Object.fromEntries((opcoes.data ?? []).filter((p) => cycleIds.includes(p.cycle_id) && p.categoria).map((p) => [p.variant_id, p.categoria as string])), [opcoes.data, cycleIds]);
  if (fichas.some((f) => f.isError)) return <Cartao>{traduzir(fichas.find((f) => f.isError)!.error)}</Cartao>;
  if (!prontas) return <Cartao>Carregando suas maletas…</Cartao>;
  const ds = fichas.map((f) => f.data!);
  const pecas = ds.reduce((t, d) => t + Number(d.ciclo.quantity_total ?? 0), 0);
  const valor = ds.reduce((t, d) => t + Number(d.ciclo.reference_total_cents ?? 0), 0);
  const termo = semAcento(buscaPeca.trim());
  const lista = saldos.filter((b) => (!catPeca || catDe[b.variant_id] === catPeca) && (!soDisp || b.disponivel > 0)
    && (!termo || semAcento(`${refDe(b.variant_id) ?? ""} ${b.produto} ${b.variante ?? ""}`).includes(termo)));
  const cats = Array.from(new Set(saldos.map((b) => catDe[b.variant_id]).filter((c): c is string => !!c)));
  return (
    <div className="space-y-4" data-maleta-unida="">
      <Cartao>
        <p className="text-xs uppercase tracking-widest text-ledger-muted">Maletas {ds.map((d) => d.maleta.codigo).join(" + ")}</p>
        {ds[0]?.remessa_numero != null && <p className="mt-2 text-base font-semibold">Remessa {String(ds[0].remessa_numero).padStart(5, "0")}</p>}
        <p className="mt-1 text-2xl font-semibold">Estão com você</p>
        <p className="mt-1 text-sm text-ledger-muted">{pecas} peças · valor de venda {brl(valor)}</p>
        <p className="mt-3 text-[0.95rem]">Suas {ds.length} maletas desta remessa aparecem juntas aqui: uma lista de peças, um acerto e um Pix só.</p>
        <p className="mt-1 text-xs text-ledger-muted">Valor de venda das peças enviadas para você. Não é o valor do acerto.</p>
      </Cartao>

      <AcertoApp cycleId={cycleIds[0]!} />
      <PecasExtrasConsultora cycleIds={cycleIds} />
      <RemarcadasConsultora />

      {saldos.length > 0 && (
        <Cartao>
          <p className="font-semibold">Minhas peças <span className="font-normal text-ledger-muted">· <span data-testid="minhas-pecas-total">{lista.reduce((t, x) => t + Number((soDisp ? x.disponivel : x.alocado) ?? 0), 0)} de {saldos.reduce((t, x) => t + Number(x.alocado ?? 0), 0)} peças</span></span></p>
          <input type="search" aria-label="Buscar peça na maleta" placeholder="Buscar peça pela referência ou nome" value={buscaPeca} onChange={(e) => setBuscaPeca(e.target.value)} className="admin-input mt-3 min-h-12 text-base" />
          <div role="radiogroup" aria-label="Categoria" className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {["", ...cats].map((c) => (
              <button key={c || "todas"} type="button" role="radio" aria-checked={catPeca === c} onClick={() => setCatPeca(c)}
                className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 text-[0.98rem] font-medium ${catPeca === c ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
                <span aria-hidden>{iconeCategoria(c)}</span>{c || "Todas"}
              </button>
            ))}
            <button type="button" role="switch" aria-checked={soDisp} onClick={() => setSoDisp(!soDisp)}
              className={`min-h-12 shrink-0 rounded-full border px-4 text-[0.98rem] font-medium ${soDisp ? "border-primary bg-primary/10" : "border-border bg-card"}`}>{soDisp ? "✓ " : ""}Só disponíveis</button>
          </div>
          {lista.length === 0 && <p className="mt-4 text-base text-ledger-muted">Nenhuma peça com esse filtro.</p>}
          <div className="mt-4 space-y-3">
            {lista.map((b) => (
              <div key={`${b.cycle_id}:${b.variant_id}`} className="flex items-center gap-3">
                {(() => {
                  const mini = proprias.data?.mapa[b.variant_id]
                    ? <img src={proprias.data.mapa[b.variant_id]} alt="" className="size-14 shrink-0 rounded-xl object-cover" loading="lazy" />
                    : <FotoPeca mediaId={b.media_id} variantId={b.variant_id} className="size-14 rounded-xl" />;
                  return proprias.data?.party
                    ? <BotaoFotoPropria userId={user.id} party={proprias.data.party} variantId={b.variant_id} produto={b.produto}
                        temPropria={proprias.data.tem.has(b.variant_id)} temOficial={!!b.media_id}>{mini}</BotaoFotoPropria>
                    : mini;
                })()}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{comReferencia(refDe(b.variant_id), b.produto)}</p>
                  <p className="text-xs text-ledger-muted">
                    disponível {b.disponivel} · reservadas {b.reservado}{b.divergente > 0 ? ` · divergentes ${b.divergente}` : ""}
                  </p>
                </div>
                <button type="button" className="admin-btn" onClick={() => publicar.mutate({ cycle: b.cycle_id, variant: b.variant_id, publicar: !b.publicado })}>
                  {b.publicado ? "Na vitrine" : "Oculta"}
                </button>
              </div>
            ))}
          </div>
        </Cartao>
      )}

      {ds.map((d, i) => (
        <Movimentacoes key={cycleIds[i]} cycleId={cycleIds[i]!}
          nomes={Object.fromEntries([
            ...d.composicao.map((c) => [c.variant_id, `${comReferencia(c.referencia, c.produto)}${c.variante ? ` · ${c.variante}` : ""}`] as const),
            ...d.saldos.map((b) => [b.variant_id, `${comReferencia(refDe(b.variant_id), b.produto)}${b.variante ? ` · ${b.variante}` : ""}`] as const),
          ])}
          podeGerir={false} />
      ))}
    </div>
  );
}

/* ---------------- pedidos ---------------- */
function Pedidos() {
  const qc = useQueryClient();
  const pedidos = useQuery({ queryKey: ["consultora", "pedidos"], queryFn: () => listarPedidos() });
  const mudar = useMutation({
    mutationFn: (v: { id: string; status: string }) => mudarSituacaoPedido(v.id, v.status),
    onSuccess: () => {
      toast.success("Pedido atualizado.");
      void qc.invalidateQueries({ queryKey: ["consultora"] });
    },
    onError: (e) => toast.error(traduzir(e)),
  });

  if (pedidos.isLoading) return <Cartao>Carregando pedidos…</Cartao>;
  if (pedidos.isError) return <Cartao>{traduzir(pedidos.error)}</Cartao>;
  if ((pedidos.data ?? []).length === 0) {
    return (
      <Cartao>
        <p className="font-semibold">Nenhum pedido ainda</p>
        <p className="mt-1 text-sm text-ledger-muted">
          Quando uma cliente enviar um pedido pela sua vitrine, ele aparece aqui na hora.
        </p>
      </Cartao>
    );
  }

  return (
    <div className="space-y-3">
      {pedidos.data!.map((p) => {
        const s = SITUACAO_PEDIDO[p.status];
        return (
          <Cartao key={p.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{p.customer_name}</p>
                <p className="text-xs text-ledger-muted">
                  {p.code} · {p.items_count} peça(s) · {brl(Number(p.subtotal_cents))}
                </p>
              </div>
              <span className="rounded-lg border border-line px-2 py-1 text-[0.7rem] uppercase tracking-widest">
                {s?.rotulo ?? p.status}
              </span>
            </div>
            {p.customer_phone && (
              <a
                className="admin-btn mt-3 inline-flex"
                href={`https://wa.me/55${p.customer_phone}`}
                target="_blank"
                rel="noreferrer"
              >
                Falar no WhatsApp
              </a>
            )}
            {p.status !== "concluido" && p.status !== "cancelado" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => mudar.mutate({ id: p.id, status: "em_atendimento" })}
                >
                  Atendendo
                </button>
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => mudar.mutate({ id: p.id, status: "aguardando_pagamento" })}
                >
                  Aguardando pagamento
                </button>
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => mudar.mutate({ id: p.id, status: "cancelado" })}
                >
                  Cancelar e devolver peças
                </button>
              </div>
            )}
            <p className="mt-3 text-xs text-ledger-muted">
              Pedido é intenção de compra. Nenhum pagamento é registrado aqui enquanto o financeiro não
              estiver conectado.
            </p>
          </Cartao>
        );
      })}
    </div>
  );
}

const SITUACAO_ENTREGA: Record<string, string> = { pendente: "Preparando envio", transito: "A caminho", entregue: "Entregue", recusada: "Recusada", cancelada: "Cancelada" };
const quando = (s: string | null) => (s ? new Date(s).toLocaleDateString("pt-BR") : null);
function DetalheEntrega({ t }: { t: EntregaMaleta }) {
  const linhas = [
    t.enviada_em && `Enviada em ${quando(t.enviada_em)}`,
    t.entregue_em && `Entregue em ${quando(t.entregue_em)}`,
    t.transportadora && `Transportadora: ${t.transportadora}`,
    t.recusada_em && `Recusada em ${quando(t.recusada_em)}${t.motivo ? ` · ${t.motivo}` : ""}`,
  ].filter(Boolean) as string[];
  return (
    <div className="mt-1 space-y-0.5 text-[0.95rem] text-ledger-muted">
      {linhas.map((l) => <p key={l}>{l}</p>)}
      {t.rastreio && <p>Rastreio: <span className="font-mono">{t.rastreio}</span> <button type="button" className="underline" onClick={() => { void navigator.clipboard?.writeText(t.rastreio!); toast.success("Código de rastreio copiado."); }}>Copiar</button></p>}
    </div>
  );
}

/* ---------------- histórico ---------------- */
function Historico({ cycleId }: { cycleId: string | null }) {
  const ficha = useQuery({
    queryKey: ["consultora", "maleta", cycleId],
    queryFn: () => detalheMaleta(cycleId!),
    enabled: !!cycleId,
  });
  if (!cycleId) return <Cartao>Sem histórico ainda.</Cartao>;
  if (ficha.isLoading) return <Cartao>Carregando…</Cartao>;
  const d = ficha.data;
  return (
    <div className="space-y-3">
      <Cartao>
        <p className="font-semibold">Entregas</p>
        {(d?.entregas ?? []).map((t) => (
          <div key={t.id} className="mt-3 border-t border-line-soft pt-3 first:border-0">
            <p className="text-base font-semibold">Envio {t.seq}: {t.de ?? "Matriz"} → {t.para ?? "—"} · {SITUACAO_ENTREGA[t.situacao] ?? t.situacao}</p>
            <DetalheEntrega t={t} />
          </div>
        ))}
      </Cartao>
      <Cartao>
        <p className="font-semibold">Divergências</p>
        {(d?.saldos ?? []).filter((b) => b.divergente > 0).length === 0 ? (
          <p className="mt-1 text-sm text-ledger-muted">Nenhuma divergência registrada.</p>
        ) : (
          (d?.saldos ?? [])
            .filter((b) => b.divergente > 0)
            .map((b) => (
              <p key={b.variant_id} className="mt-2 text-sm text-ledger-muted">
                {comReferencia(d?.composicao.find((c) => c.variant_id === b.variant_id)?.referencia, b.produto)} · {b.divergente} un em divergência
              </p>
            ))
        )}
      </Cartao>
    </div>
  );
}

function AreaConsultora() {
  const rolesQ = useQuery({ queryKey: ["my-roles"], queryFn: fetchMyRoles, staleTime: 10 * 60_000 });
  const { data: roles, isLoading } = rolesQ;
  if (isLoading) return null;
  if (estadoPermissao([rolesQ]) === "instavel") return <ConexaoInstavel onTentar={() => void rolesQ.refetch()} />;
  if (!portaLiberada("consultora", roles ?? [])) return <AcessoNaoLiberado />;
  return <AreaConsultoraLiberada />;
}

function AreaConsultoraLiberada() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  React.useEffect(() => { marcarAppConsultora(); }, []);
  const nav = Route.useSearch() as Nav;
  const [navImediata, setNavImediata] = React.useState<Nav>(nav);
  React.useEffect(() => { setNavImediata(nav); }, [nav]);
  const qc = useQueryClient();
  const navigate = Route.useNavigate();
  const ir: Ir = (n) => {
    setNavImediata(n);
    const busca = n.q !== undefined || n.aba === nav.aba;
    void navigate({ search: { aba: n.aba, id: n.id, modo: n.modo, q: n.q }, replace: busca && n.aba === nav.aba && !n.id && !nav.id && !n.modo }).catch(() => { setNavImediata(nav); toast.error("Não foi possível abrir esta tela. Tente novamente."); });
    if (!(n.aba === nav.aba && n.q !== nav.q)) window.scrollTo({ top: 0 });
  };
  const [escolhida, setEscolhida] = React.useState<string | null>(null);
  const pendentes = useQuery({ queryKey: ["consultora", "aceites-pendentes", user.id], queryFn: pendenciasAceite, staleTime: 15_000, refetchInterval: 15000, retry: false });
  const bloqueada = estadoAceite(pendentes.data) !== "liberada";
  React.useEffect(() => {
    if (bloqueada) return;
    const timer = window.setTimeout(() => {
      void qc.prefetchQuery(clientesQuery());
      void qc.prefetchQuery(pedidosQuery());
      void qc.prefetchQuery(ganhosQuery());
    }, 400);
    return () => window.clearTimeout(timer);
  }, [bloqueada, qc]);
  const maletas = useQuery({ queryKey: ["consultora", "maletas"], queryFn: () => listarMaletas(), staleTime: 60_000 });
  const abertas = (maletas.data ?? []).filter((m) => ["operacao", "recebida", "transito", "expedida", "acerto"].includes(m.situacao)).sort((a, b) => {
    const prioridade = ["operacao", "recebida", "transito", "expedida", "acerto"];
    return prioridade.indexOf(a.situacao) - prioridade.indexOf(b.situacao);
  });
  // 0354: duas maletas da mesma remessa e do mesmo acerto aparecem juntas (uma entrada, um acerto, um Pix)
  const idsAbertas = abertas.map((m) => m.cycle_id);
  const grupos = useQuery({
    queryKey: ["consultora", "grupos-maleta", idsAbertas.join(",")],
    enabled: abertas.length > 1,
    staleTime: 60_000,
    queryFn: () => Promise.all(idsAbertas.map((id) => ciclosDoGrupo(id).catch(() => [id]))),
  });
  const entradas = React.useMemo(() => {
    const vistos = new Set<string>();
    const res: { ids: string[]; maletas: typeof abertas }[] = [];
    abertas.forEach((m, i) => {
      if (vistos.has(m.cycle_id)) return;
      const ids = (grupos.data?.[i] ?? [m.cycle_id]).filter((id) => idsAbertas.includes(id));
      const juntos = ids.includes(m.cycle_id) ? ids : [m.cycle_id];
      juntos.forEach((id) => vistos.add(id));
      res.push({ ids: juntos, maletas: juntos.map((id) => abertas.find((x) => x.cycle_id === id)!).filter(Boolean) });
    });
    return res;
  }, [abertas, grupos.data, idsAbertas]);
  const valida = escolhida && abertas.some((m) => m.cycle_id === escolhida) ? escolhida : null;
  const atual = valida ?? abertas[0]?.cycle_id ?? null;
  const entradaAtual = entradas.find((e) => atual && e.ids.includes(atual));
  const aba = navImediata.aba ?? "inicio";
  const ajuda = aba === "indicacoes" || aba === "biblioteca" || aba === "familia" ? "inicio" : aba === "historico" || aba === "financeiro" || aba === "vendas" || aba === "vendidos" ? "maleta" : aba === "novo" ? "pedidos" : aba === "jornada" ? "clientes" : aba === "liga" ? "inicio" : aba;

  const seletorMaleta = (soMaleta: boolean) => (soMaleta ? entradas.length > 1 : abertas.length > 1) && (
    <div role="radiogroup" aria-label="Maleta em uso" className="mb-5 grid gap-2">
      <span className="text-[1.05rem] font-semibold">Maleta em uso</span>
      {(soMaleta ? entradas : abertas.map((m) => ({ ids: [m.cycle_id], maletas: [m] }))).map((e) => {
        const sel = !!atual && e.ids.includes(atual);
        const m = e.maletas[0]!;
        return (
          <button key={e.ids.join("+")} type="button" role="radio" aria-checked={sel} onClick={() => setEscolhida(e.ids[0]!)}
            className={`flex min-h-12 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-base ${sel ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
            <span>{e.ids.length > 1 ? `${e.maletas.map((x) => x.codigo).join(" + ")} · ${e.ids.length} maletas juntas` : `${m.codigo} · ciclo ${m.ciclo}`}</span>
            <span className="text-[0.95rem]">{sel ? "✓ Em uso" : (SITUACAO_MALETA[m.situacao]?.rotulo ?? m.situacao)}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <CascaConsultora nav={{ ...navImediata, aba }} ir={bloqueada ? () => {} : ir} ajuda={ajuda} bloqueada={bloqueada}>
      {!bloqueada && pendentes.isError && <p role="status" className="mb-4 text-base text-muted-foreground">Não foi possível atualizar a conferência agora. <Button variant="outline" onClick={() => void pendentes.refetch()}>Atualizar</Button></p>}
      {bloqueada ? <><Topo titulo="Aceite de maleta" ajuda="maleta" />
        {pendentes.isError ? <Cartao><p role="alert">{traduzir(pendentes.error)}</p><Button className="mt-4" onClick={() => void pendentes.refetch()}>Tentar novamente</Button></Cartao>
          : !pendentes.data ? <Cartao><p role="status">Verificando recebimento das suas maletas…</p></Cartao>
          : <div className="space-y-8">{pendentes.data.map((m) => <MinhaMaleta key={m.cycle_id} cycleId={m.cycle_id} obrigatoria />)}</div>}
      </> : <>
      <Passeio />
      {aba === "inicio" && <Inicio ir={ir} />}
      {aba === "clientes" && (navImediata.modo ? <FormCliente id={navImediata.modo === "editar" ? navImediata.id : undefined} ir={ir} />
        : navImediata.id ? <FichaCliente id={navImediata.id} nav={navImediata} ir={ir} /> : <Clientes nav={navImediata} ir={ir} />)}
      {aba === "novo" && <NovoPedido clienteInicial={navImediata.id} ir={ir} />}
      {aba === "pedidos" && (<><Topo titulo="Minhas vendas" ajuda="pedidos"><button type="button" className="btn-app-principal hidden sm:inline-flex" onClick={() => ir({ aba: "novo" })}>Nova venda</button></Topo><PedidosConsultora /></>)}
      {aba === "maleta" && (<><Topo titulo="Minha maleta" ajuda="maleta" />{seletorMaleta(true)}<div className="max-w-3xl">{entradaAtual && entradaAtual.ids.length > 1 ? <MaletaUnida cycleIds={entradaAtual.ids} /> : <MinhaMaleta cycleId={atual} />}</div></>)}
      {aba === "historico" && (<><Topo titulo="Entregas da maleta" ajuda="maleta" voltar={() => ir({ aba: "mais" })} />{seletorMaleta(false)}<div className="max-w-3xl"><Historico cycleId={atual} /></div></>)}
      {aba === "vitrine" && (<><Topo titulo="Minha vitrine" ajuda="vitrine" voltar={() => ir({ aba: "mais" })} /><Estudio /></>)}
      {aba === "indicacoes" && (<><Topo titulo="Minhas indicadas" ajuda="inicio" voltar={() => ir({ aba: "mais" })} /><Indicacoes /></>)}
      {aba === "financeiro" && (<><Topo titulo="Meu financeiro" ajuda="maleta" voltar={() => ir({ aba: "mais" })} /><MeuFinanceiro verMaleta={() => ir({ aba: "maleta" })} /></>)}
      {aba === "vendas" && (<><Topo titulo="Histórico de vendas" ajuda="maleta" voltar={() => ir({ aba: "mais" })} /><HistoricoVendas /></>)}
      {aba === "vendidos" && (<><Topo titulo="Vendidos" ajuda="pedidos" voltar={() => ir({ aba: "mais" })} /><Vendidos /></>)}
      {aba === "familia" && (<><Topo titulo="Financeiro da família" ajuda="inicio" voltar={() => ir({ aba: "mais" })} /><div className="max-w-5xl"><FinanceiroFamilia /></div></>)}
      {aba === "biblioteca" && (<><Topo titulo="Biblioteca LARDAN" ajuda="inicio" voltar={() => ir({ aba: "mais" })} /><Biblioteca /></>)}
      {aba === "jornada" && <Clientes nav={navImediata} ir={ir} jornada />}
      {aba === "liga" && (<><Topo titulo="Liga Lardan" ajuda="inicio" voltar={() => ir({ aba: "inicio" })} /><div className="max-w-3xl"><CartaoLiga /></div></>)}
      {aba === "mais" && <Mais ir={ir} />}
      </>}
    </CascaConsultora>
  );
}

const PASSOS = [
  { t: "Bem-vinda à sua área", d: "Aqui você cuida das suas clientes, dos seus pedidos, da sua maleta, do seu acerto e da sua vitrine, tudo pelo celular." },
  { t: "Menu embaixo da tela", d: "Início, Minhas clientes, Minhas vendas, Maleta e Mais. Em “Mais” ficam Meu financeiro, a sua vitrine, as entregas e as suas indicadas." },
  { t: "Nova venda", d: "No Início, toque em “Nova venda”: escolha a cliente, as peças e confira antes de confirmar. Cliente nova? Toque em “Nova cliente”." },
  { t: "Acerto pelo app", d: "Antes da data do acerto, abra Maleta, marque o que vendeu, feche a pré-baixa e pague o Pix com o valor exato." },
  { t: "Dúvidas?", d: "Toque em “Ajuda” no alto da tela. Ao fechar, você volta para onde estava. Este passeio pode ser revisto na Central de Ajuda." },
];

/** Passeio curto e opcional: abre sozinho só na primeira visita. */
function Passeio() {
  const [aberto, setAberto] = React.useState(false);
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    try { if (!localStorage.getItem("lardan-passeio-consultora-v3")) setAberto(true); } catch { /* sem armazenamento */ }
    const reabrir = () => { setI(0); setAberto(true); };
    window.addEventListener("lardan:passeio", reabrir);
    return () => window.removeEventListener("lardan:passeio", reabrir);
  }, []);
  const fechar = () => {
    setAberto(false); setI(0);
    try { localStorage.setItem("lardan-passeio-consultora-v3", "1"); } catch { /* ok */ }
  };
  const p = PASSOS[i]!;
  return (
    <Dialog open={aberto} onOpenChange={(o) => (o ? setAberto(true) : fechar())}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <p className="text-base text-muted-foreground">Passo {i + 1} de {PASSOS.length}</p>
          <DialogTitle className="font-display text-3xl">{p.t}</DialogTitle>
          <DialogDescription className="text-[1.08rem] leading-relaxed text-foreground">{p.d}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex gap-2">
          {i > 0 && <button type="button" className="admin-btn min-h-13 flex-1 justify-center text-base" onClick={() => setI(i - 1)}>Voltar</button>}
          <button type="button" className="btn-app-principal flex-1" onClick={() => (i < PASSOS.length - 1 ? setI(i + 1) : fechar())}>
            {i < PASSOS.length - 1 ? "Próximo" : "Começar"}
          </button>
        </div>
        <button type="button" className="min-h-12 text-base underline" onClick={fechar}>Pular passeio</button>
      </DialogContent>
    </Dialog>
  );
}
