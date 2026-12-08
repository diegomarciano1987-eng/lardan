import { buscarMaletas, comCodigo } from "@/lib/busca-maletas";
import * as React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, Plus, ScanLine, Search, ShieldCheck, Undo2, X } from "lucide-react";
import { useAdminRoles } from "@/components/admin/AdminShell";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageHeader, Panel, StatusBadge, Skeleton } from "@/components/admin/ui";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { DateField } from "@/components/premium/DateField";
import { DateRangeField } from "@/components/premium/DateRangeField";
import type { DateRange } from "react-day-picker";
import { useCapabilities } from "@/lib/capabilities";
import { useColabEscopo } from "@/lib/colab-escopo";
import { supabase } from "@/integrations/supabase/client";
import { SITUACAO_MALETA, brl, traduzir } from "@/lib/maletas";
import { remessasHistorico } from "@/lib/historico-jflex";
import { RemessasHistorico } from "@/components/admin/historico/RemessasHistorico";
import { MaletasNaRua } from "@/components/admin/maletas/MaletasNaRua";
import { ConfigurarImpressora } from "@/components/admin/maletas/ConfigurarImpressora";
import { AcertosPainel } from "@/components/admin/maletas/AcertosPainel";
import { NovaMaletaDireta } from "@/components/admin/maletas/NovaMaletaDireta";
import { CaptacaoAprovadas } from "@/components/admin/maletas/CaptacaoAprovadas";
import { CorreiosACaminho } from "@/components/admin/maletas/ConfirmarEntregaCorreios";
import { BotaoAcertos } from "@/components/acertos/ModuloAcertos";
import { RelatorioAcertos } from "@/components/admin/maletas/RelatorioAcertos";
import { MaletasIndividuais } from "@/components/admin/maletas/MaletasIndividuais";
import { STATUS_REMESSA, buscarMaletasIndividuais, buscarRemessas, criarRemessa, representanteSugerido, dataBR, definirEnvioRemessa, isoDia, type RemessaCard, type TipoEnvio } from "@/lib/remessas";

export const Route = createFileRoute("/_authenticated/admin/maletas")({
  component: RemessasPage,
  head: () => ({
    meta: [
      { title: "Remessas — Administração LARDAN" },
      { name: "description", content: "Remessas e maletas da carteira autorizada LARDAN." },
      { property: "og:title", content: "Remessas e maletas — LARDAN" },
      { property: "og:description", content: "Consulta e operação autorizada das remessas por representante." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

const SITUACOES = [
  { value: "todas", label: "Todas as situações" },
  ...Object.entries(STATUS_REMESSA).map(([value, v]) => ({ value, label: v.rotulo })),
];

async function buscarPracas() {
  const { data, error } = await supabase.rpc("pracas_resumo" as never);
  if (error) throw error;
  return ((data ?? []) as unknown as { id: string; nome: string; ativo: boolean; consultoras: number }[])
    .filter((p) => p.ativo)
    .map((p) => ({ value: p.id, label: `${p.nome} · ${p.consultoras} consultoras` }));
}

async function buscarRepresentantes(termo: string) {
  const { lerColabEscopo } = await import("@/lib/colab-escopo");
  const escopo = await lerColabEscopo();
  if (escopo.carteira) return escopo.representante ? [{ value: escopo.representante, label: escopo.nome ?? "Representante vinculado" }] : [];
  const { data, error } = await supabase.rpc("list_parties", {
    _limit: 40,
    _offset: 0,
    _role: "representante",
    ...(termo.trim() ? { _search: termo.trim() } : {}),
  } as never);
  if (error) throw error;
  return ((data ?? []) as unknown as { id: string; display_name: string }[]).map((p) => ({ value: p.id, label: p.display_name }));
}

async function buscarDepositos() {
  // RPC escopada: colaboradora não lê locations diretamente; Depósito Principal (DEP-01) vem primeiro.
  const { data, error } = await supabase.rpc("kit_depositos_operacao");
  if (error) throw error;
  return (data ?? []).map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }));
}

function NovaRemessa({ aoCriar }: { aoCriar: (id: string) => void }) {
  const escopo = useColabEscopo();
  const [aberto, setAberto] = React.useState(false);
  const [praca, setPraca] = React.useState("");
  const [numero, setNumero] = React.useState("");
  const [emissao, setEmissao] = React.useState<Date | undefined>(new Date());
  const [acerto, setAcerto] = React.useState<Date | undefined>();
  const [representante, setRepresentante] = React.useState("");
  const [buscaR, setBuscaR] = React.useState("");
  const [deposito, setDeposito] = React.useState("");
  const [envio, setEnvio] = React.useState<TipoEnvio>("pessoal");
  React.useEffect(() => { if (escopo.data?.carteira) setRepresentante(escopo.data.representante ?? ""); }, [escopo.data]);
  // 0385: ao escolher a praça, sugere o representante que atende a maioria das consultoras dela.
  const sugerido = useQuery({ queryKey: ["remessas", "rep-sugerido", praca], queryFn: () => representanteSugerido(praca), enabled: aberto && !!praca && !escopo.data?.carteira });
  React.useEffect(() => { if (sugerido.data?.party_id) setRepresentante(sugerido.data.party_id); }, [sugerido.data]);

  const pracas = useQuery({ queryKey: ["remessas", "pracas"], queryFn: buscarPracas, enabled: aberto });
  const reps = useQuery({ queryKey: ["remessas", "reps", escopo.data?.carteira, escopo.data?.representante, buscaR], queryFn: () => buscarRepresentantes(buscaR), enabled: aberto && escopo.isSuccess });
  const representantesBase = escopo.data?.carteira ? (escopo.data.representante ? [{ value: escopo.data.representante, label: escopo.data.nome ?? "Representante vinculado" }] : []) : reps.data ?? [];
  const representantes = sugerido.data && !representantesBase.some((o) => o.value === sugerido.data?.party_id)
    ? [{ value: sugerido.data.party_id, label: sugerido.data.nome, hint: "Representante da praça" }, ...representantesBase] : representantesBase;
  const depositos = useQuery({ queryKey: ["remessas", "depositos"], queryFn: buscarDepositos, enabled: aberto });
  React.useEffect(() => {
    const principal = depositos.data?.find((d) => d.label.startsWith("DEP-01")) ?? (depositos.data?.length === 1 ? depositos.data[0] : undefined);
    if (principal && !deposito) setDeposito(principal.value);
  }, [depositos.data, deposito]);

  const criar = useMutation({
    mutationFn: async () => {
      if (!praca) throw new Error("Escolha a praça da remessa.");
      if (!acerto) throw new Error("Informe a data de acerto: ela é obrigatória.");
      // 0477: remessa em mãos sem representante não aparece no aplicativo de nenhum representante
      const repEscolhido = escopo.data?.carteira ? escopo.data.representante ?? "" : representante;
      if (!repEscolhido && envio === "pessoal" && !window.confirm("Esta remessa está sem representante: as maletas serão entregues direto pela equipe e não aparecem no aplicativo de nenhum representante.\n\nSe a praça tem representante, cancele e escolha o nome dele.\n\nAbrir a remessa mesmo assim?")) {
        throw new Error("Escolha o representante da praça.");
      }
      const r = await criarRemessa({
        praca,
        numero: numero.trim() ? Number(numero) : null,
        data_emissao: isoDia(emissao),
        data_acerto: isoDia(acerto),
        representante: representante || null,
        deposito: deposito || null,
      });
      if (envio === "correio") await definirEnvioRemessa(r.id, "correio");
      return r;
    },
    onSuccess: (r) => {
      toast.success(`Remessa nº ${r.numero} aberta.`);
      setAberto(false);
      aoCriar(r.id);
    },
    onError: (e) => toast.error(traduzir(e)),
  });

  if (!aberto) {
    return (
      <button type="button" className="admin-btn admin-btn-primary" onClick={() => setAberto(true)}>
        <Plus aria-hidden className="size-4" /> Nova remessa
      </button>
    );
  }

  return (
    <Panel title="Nova remessa" className="w-full">
      <div className="grid gap-4 md:grid-cols-3">
        <label className="grid gap-1.5 text-sm md:col-span-2">
          <span className="ledger-eyebrow">Praça</span>
          <SmartSelect value={praca} onChange={setPraca} options={pracas.data ?? []} loading={pracas.isFetching} placeholder="Escolher praça" />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="ledger-eyebrow">Número da remessa</span>
          <input className="admin-input" inputMode="numeric" value={numero}
            onChange={(e) => setNumero(e.target.value.replace(/\D/g, ""))} placeholder="Automático: próximo número livre (nunca repete o SmallData)" />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="ledger-eyebrow">Como a maleta vai</span>
          <SmartSelect value={envio} onChange={(v) => setEnvio((v || "pessoal") as TipoEnvio)}
            options={[{ value: "pessoal", label: "Pessoalmente (representante ou retirada)" }, { value: "correio", label: "Pelo correio" }]} />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="ledger-eyebrow">Data de emissão</span>
          <DateField value={emissao} onChange={setEmissao} />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="ledger-eyebrow">Data de acerto <span className="text-destructive">*</span> (obrigatória)</span>
          <DateField value={acerto} onChange={setAcerto} />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="ledger-eyebrow">Representante</span>
          <SmartSelect value={escopo.data?.carteira ? escopo.data.representante ?? "" : representante} onChange={setRepresentante} options={representantes} {...(!escopo.data?.carteira ? { onSearch: setBuscaR } : {})}
            loading={reps.isFetching} searchPlaceholder="Buscar representante" placeholder={escopo.data?.carteira ? "Sem representante vinculado" : "Entrega direta"} />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="ledger-eyebrow">Depósito de origem</span>
          <SmartSelect value={deposito} onChange={setDeposito} options={depositos.data ?? []} placeholder="Escolher depósito" />
        </label>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" className="admin-btn admin-btn-primary" disabled={criar.isPending || !acerto || !praca} onClick={() => criar.mutate()}>
          {criar.isPending ? "Abrindo…" : "Abrir remessa"}
        </button>
        <button type="button" className="admin-btn" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </Panel>
  );
}

function Linha({ r, consultoras }: { r: RemessaCard; consultoras: number | null }) {
  const s = STATUS_REMESSA[r.status] ?? { rotulo: r.status, tom: "neutral" as const };
  return (
    <Link to="/admin/maletas/remessa/$id" params={{ id: r.id }}
      className="flex flex-wrap items-center justify-between gap-4 border-b border-line-soft px-6 py-4 transition hover:bg-surface-muted">
      <div className="min-w-0">
        <p className="font-semibold text-ledger-text">
          Remessa {r.numero} <span className="text-ledger-muted">· {r.praca}</span>
        </p>
        <p className="text-sm text-ledger-muted">
          Emissão {dataBR(r.data_emissao)} · Acerto {dataBR(r.data_acerto)}
          {r.representante ? ` · ${r.representante}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-6 text-sm">
        <span className="tabular-nums text-ledger-muted">{consultoras != null ? `${consultoras} ${consultoras === 1 ? "consultora" : "consultoras"} · ` : ""}{r.maletas} maletas · {r.maletas_conferidas} conferidas</span>
        <span className="tabular-nums text-ledger-muted">{r.pecas} peças</span>
        <span className="tabular-nums font-semibold text-ledger-text">{brl(Number(r.valor_cents ?? 0))}</span>
        <StatusBadge tone={s.tom}>{s.rotulo}</StatusBadge>
      </div>
    </Link>
  );
}

function RemessasPage() {
  const caps = useCapabilities();
  const escopo = useColabEscopo();
  const colab = escopo.data?.colaboradora === true;
  const carteira = escopo.data?.carteira === true;
  const podeMontar = caps.includes("kit.manage");
  const master = useAdminRoles().includes("master" as never);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [situacao, setSituacao] = React.useState("todas");
  const [qr, setQr] = React.useState("");
  const [texto, setTexto] = React.useState("");
  const [busca, setBusca] = React.useState("");
  const [praca, setPraca] = React.useState("");
  const [rep, setRep] = React.useState("");
  const [buscaRep, setBuscaRep] = React.useState("");
  const [fonte, setFonte] = React.useState<"lardan" | "jflex">("lardan");
  // 0362: maletas diretas (só responsável) ficam em aba própria, fora da lista de remessas
  const [aba, setAba] = React.useState<"remessas" | "individuais">("remessas");
  const [pedidoMaleta, setPedidoMaleta] = React.useState<{ busca: string; n: number } | null>(null);
  const individuais = useQuery({ queryKey: ["remessas", "individuais", "", "abertas"], queryFn: () => buscarMaletasIndividuais("", "abertas") });
  const [remessaAberta, setRemessaAberta] = React.useState<number | null>(null);
  const [periodo, setPeriodo] = React.useState<DateRange | undefined>();
  const [campoData, setCampoData] = React.useState<"emissao" | "acerto">("emissao");
  React.useEffect(() => { if (escopo.data?.carteira) setRep(escopo.data.representante ?? ""); }, [escopo.data]);
  React.useEffect(() => {
    const t = setTimeout(() => setBusca(texto), 300);
    return () => clearTimeout(t);
  }, [texto]);

  const pracas = useQuery({ queryKey: ["remessas", "pracas"], queryFn: buscarPracas });
  const reps = useQuery({ queryKey: ["remessas", "reps", carteira, escopo.data?.representante, buscaRep], queryFn: () => buscarRepresentantes(buscaRep), enabled: escopo.isSuccess });
  const representantes = carteira ? (escopo.data?.representante ? [{ value: escopo.data.representante, label: escopo.data.nome ?? "Representante vinculado" }] : []) : reps.data ?? [];
  const filtros = {
    // 0356: na carteira o servidor já limita ao representante dela; sem mandar o representante, as maletas diretas (sem representante) também aparecem
    busca, status: situacao, praca, representante: carteira ? "" : rep,
    de: isoDia(periodo?.from), ate: isoDia(periodo?.to ?? periodo?.from), campoData,
  };
  const lista = useQuery({ queryKey: ["remessas", "busca", filtros], queryFn: () => buscarRemessas(filtros) });
  // A mesma busca também consulta o Histórico SmallData (já escopado ao representante da colaboradora no servidor).
  const historico = useQuery({ queryKey: ["remessas", "busca-historico", busca], queryFn: () => remessasHistorico({ busca, limite: 30 }), enabled: busca.trim().length >= 2 });
  // 0340: a mesma busca mostra as maletas direto (número, nome ou código da consultora), sem abrir a remessa
  const maletasAchadas = useQuery({ queryKey: ["remessas", "busca-maletas", busca], queryFn: () => buscarMaletas(busca, 12), enabled: busca.trim().length >= 2 });
  const tot = (lista.data ?? []).reduce(
    (a, r) => ({ n: a.n + 1, m: a.m + Number(r.maletas), c: a.c + Number(r.maletas_conferidas), p: a.p + Number(r.pecas), v: a.v + Number(r.valor_cents) }),
    { n: 0, m: 0, c: 0, p: 0, v: 0 },
  );
  // 0422: consultoras diferentes com maleta (quem tem 2 maletas conta uma vez)
  const idsRemessas = (lista.data ?? []).map((r) => r.id);
  const consultorasQ = useQuery({
    queryKey: ["remessas", "consultoras-com-maleta", idsRemessas],
    enabled: idsRemessas.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("remessas_consultoras_com_maleta", { _remessas: idsRemessas });
      if (error) throw error;
      return data as unknown as { total: number; por_remessa: Record<string, number> };
    },
  });
  const temFiltro = !!(texto || praca || rep || periodo || situacao !== "todas");
  function limpar() {
    setTexto(""); setPraca(""); setRep(carteira ? escopo.data?.representante ?? "" : ""); setPeriodo(undefined); setSituacao("todas");
  }

  async function abrirPorQr() {
    const bruto = qr.trim();
    const token = (/[?&]qr=([^&#\s]+)/.exec(bruto)?.[1] ?? bruto.split("/").pop() ?? "").trim();
    if (!token) return;
    const { data: resolved, error } = await supabase.rpc("kit_identificacao_buscar", { _codigo: token });
    if (error || !resolved) {
      toast.error("Maleta não encontrada para este código.");
      return;
    }
    navigate({ to: "/admin/maletas/$id", params: { id: resolved } });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Núcleo comercial"
        title="Remessas"
        description="Cada remessa tem seu número e sua praça. As maletas das consultoras são abertas dentro da remessa."
        actions={
          <div className="flex flex-wrap gap-2">
            <BotaoAcertos />
            {escopo.isSuccess && !colab && <ConfigurarImpressora />}
            <RelatorioAcertos repInicial={carteira ? "" : rep} pracaInicial={praca} />
            {master && (
              <Link to="/admin/cadastros/correcoes" className="admin-btn" title="Master: cancelar remessa vazia, excluir venda de teste, vincular histórico.">
                <ShieldCheck aria-hidden className="size-4" /> Correções do administrador
              </Link>
            )}
            {(podeMontar || master) && (
              <Link to="/admin/maletas/movimentos" className="admin-btn" title="Desfazer troca errada de maleta entre consultoras.">
                <Undo2 aria-hidden className="size-4" /> Desfazer movimento
              </Link>
            )}
            {caps.includes("stock.operate") && (
              <Link to="/admin/maletas/entrada" className="admin-btn">
                <ScanLine aria-hidden className="size-4" /> Entrada de maleta
              </Link>
            )}
            {/* 0356: Nova maleta para TODA colaboradora com módulo de maletas (carteira inclusive) */}
            {/* 0435: consultoras novas da captação esperando a 1ª maleta (medir e cobrar) */}
            {(podeMontar || caps.includes("candidaturas.view" as never)) && (
              <CaptacaoAprovadas aoMontar={podeMontar ? (i) => setPedidoMaleta((p) => ({ busca: i.code ?? i.nome, n: (p?.n ?? 0) + 1 })) : undefined} />
            )}
            {/* 0437: maletas nos Correios ainda sem entrega, com "Confirmar entrega" (começa os 30 dias) */}
            {podeMontar && <CorreiosACaminho />}
            {podeMontar && (
              <NovaMaletaDireta pedido={pedidoMaleta} aoCriar={(id) => {
                qc.invalidateQueries({ queryKey: ["remessas"] });
                navigate({ to: "/admin/maletas/$id", params: { id } });
              }} />
            )}
            {podeMontar && (
              <NovaRemessa aoCriar={(id) => {
                qc.invalidateQueries({ queryKey: ["remessas"] });
                navigate({ to: "/admin/maletas/remessa/$id", params: { id } });
              }} />
            )}
          </div>
        }
      />

      <nav aria-label="Fonte dos dados de remessas" className="flex flex-wrap gap-2">
        <button type="button" className={fonte === "lardan" ? "admin-btn admin-btn-primary" : "admin-btn"} onClick={() => setFonte("lardan")}>
          Operação Lardan
        </button>
        <button type="button" className={fonte === "jflex" ? "admin-btn admin-btn-primary" : "admin-btn"} onClick={() => setFonte("jflex")}>
          Histórico SmallData
        </button>
      </nav>

      {escopo.isSuccess && !colab && <AcertosPainel />}
      {escopo.isSuccess && !colab && <MaletasNaRua />}

      {fonte === "lardan" && (
        <nav aria-label="Remessas ou maletas individuais" className="flex gap-1 border-b border-line-soft">
          {([["remessas", "Remessas"], ["individuais", `Maletas individuais${individuais.data ? ` (${individuais.data.length})` : ""}`]] as const).map(([k, r]) => (
            <button key={k} type="button" role="tab" aria-selected={aba === k} onClick={() => setAba(k)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold ${aba === k ? "border-primary text-ledger-text" : "border-transparent text-ledger-muted hover:text-ledger-text"}`}>
              {r}
            </button>
          ))}
        </nav>
      )}

      {fonte === "jflex" ? (
        <RemessasHistorico abrir={remessaAberta} aoAbrir={setRemessaAberta} />
      ) : aba === "individuais" ? (
        <MaletasIndividuais />
      ) : (
        <>
      <Panel>
        <div className="grid gap-4 lg:grid-cols-12">
          <label className="grid gap-1.5 text-sm lg:col-span-5">
            <span className="ledger-eyebrow">Buscar</span>
            <span className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ledger-muted" />
              <input className="admin-input w-full pl-9" value={texto} onChange={(e) => setTexto(e.target.value)}
                placeholder="Nº da remessa, maleta (MAL-00467), praça, representante, consultora (código, nome ou CPF)" />
            </span>
          </label>
          <label className="grid gap-1.5 text-sm lg:col-span-4">
            <span className="ledger-eyebrow">Praça / região</span>
            <SmartSelect value={praca} onChange={setPraca}
              options={[{ value: "", label: "Todas as praças" }, ...(pracas.data ?? [])]} placeholder="Todas as praças" />
          </label>
          <label className="grid gap-1.5 text-sm lg:col-span-3">
            <span className="ledger-eyebrow">Situação</span>
            <SmartSelect value={situacao} onChange={setSituacao} options={SITUACOES} placeholder="Situação" />
          </label>
          <label className="grid gap-1.5 text-sm lg:col-span-4">
            <span className="ledger-eyebrow">Representante</span>
            <SmartSelect value={carteira ? escopo.data?.representante ?? "" : rep} onChange={setRep} {...(!carteira ? { onSearch: setBuscaRep } : {})} loading={reps.isFetching}
              options={[...(!carteira ? [{ value: "", label: "Todos os representantes" }] : []), ...representantes]}
              searchPlaceholder="Buscar representante" placeholder={carteira ? "Representante vinculado" : "Todos os representantes"} />
          </label>
          <label className="grid gap-1.5 text-sm lg:col-span-2">
            <span className="ledger-eyebrow">Período por</span>
            <SmartSelect value={campoData} onChange={(v) => setCampoData(v as "emissao" | "acerto")}
              options={[{ value: "emissao", label: "Data de emissão" }, { value: "acerto", label: "Data de acerto" }]} />
          </label>
          <label className="grid gap-1.5 text-sm lg:col-span-3">
            <span className="ledger-eyebrow">Período</span>
            <DateRangeField value={periodo} onChange={setPeriodo} placeholder="Qualquer data" />
          </label>
          <div className="flex items-end gap-2 lg:col-span-3">
            <input className="admin-input min-w-0 flex-1" value={qr} onChange={(e) => setQr(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void abrirPorQr(); }} placeholder="Bipar código de barras da maleta" aria-label="Código de barras da maleta" />
            <Button variant="outline" size="icon" onClick={() => void abrirPorQr()} aria-label="Abrir maleta pelo código de barras">
              <ScanLine aria-hidden className="size-4" />
            </Button>
          </div>
        </div>
        {temFiltro && (
          <button type="button" className="mt-4 inline-flex items-center gap-1 text-sm text-ledger-muted hover:text-ledger-text" onClick={limpar}>
            <X aria-hidden className="size-4" /> Limpar filtros
          </button>
        )}
      </Panel>

      <div className="grid gap-3 md:grid-cols-5">
        {[
          ["Consultoras com maleta", consultorasQ.data ? consultorasQ.data.total : idsRemessas.length ? "…" : 0],
          ["Maletas", tot.m],
          ["Conferidas", tot.c],
          ["Peças", tot.p],
          ["Valor consignado", brl(tot.v)],
        ].map(([r, v]) => (
          <div key={r as string} className="rounded-xl border border-line-soft bg-surface p-4">
            <p className="ledger-eyebrow">{r}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ledger-text">{v}</p>
          </div>
        ))}
      </div>

      {busca.trim().length >= 2 && (
        <Panel flush>
          <div className="flex items-center justify-between gap-3 border-b border-line-soft px-6 py-4">
            <p className="ledger-eyebrow">Maletas encontradas · “{busca.trim()}”</p>
            {maletasAchadas.data && <span className="text-xs text-ledger-muted">{maletasAchadas.data.length} maleta(s)</span>}
          </div>
          {maletasAchadas.isLoading && <div className="space-y-2 p-6"><Skeleton className="h-12" /></div>}
          {maletasAchadas.isError && <div className="px-6"><ErrorState message={traduzir(maletasAchadas.error)} onRetry={() => void maletasAchadas.refetch()} /></div>}
          {maletasAchadas.data?.length === 0 && <div className="px-6 py-2"><EmptyState title="Nenhuma maleta" description="Nenhuma maleta com esse número, nome ou código de consultora." /></div>}
          {maletasAchadas.data?.map((m) => (
            <Link key={m.cycle_id} to="/admin/maletas/$id" params={{ id: m.cycle_id }}
              className="grid w-full grid-cols-[110px_1fr_auto_auto] items-center gap-4 border-b border-line-soft px-6 py-3 text-left text-sm hover:bg-surface-muted">
              <span className="font-semibold tabular-nums">{m.maleta}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{comCodigo(m.consultora, m.consultora_codigo) || (m.abertura_numero ? `ABERTURA ${String(m.abertura_numero).padStart(2, "0")}` : "Sem consultora")}</span>
                <span className="block truncate text-xs text-ledger-muted">{[m.remessa ? `Remessa ${m.remessa}` : "Sem remessa", m.praca, m.representante].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="tabular-nums text-ledger-muted">{m.data_acerto ? `Acerto ${dataBR(m.data_acerto)}` : ""}</span>
              <StatusBadge tone="neutral">{SITUACAO_MALETA[m.status]?.rotulo ?? m.status}</StatusBadge>
            </Link>
          ))}
        </Panel>
      )}

      <Panel flush>
        {lista.isLoading && <div className="space-y-2 p-6">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>}
        {lista.isError && (
          <div className="px-6"><ErrorState message={traduzir(lista.error)} onRetry={() => void lista.refetch()} /></div>
        )}
        {lista.data?.length === 0 && (
          <div className="px-6">
            <EmptyState title={temFiltro ? "Nenhuma remessa com estes filtros" : "Nenhuma remessa aberta ainda"}
              description="Abra uma nova remessa escolhendo a praça; depois as maletas das consultoras são abertas dentro dela." />
          </div>
        )}
        {lista.data?.map((r) => <Linha key={r.id} r={r} consultoras={consultorasQ.data?.por_remessa[r.id] ?? null} />)}
      </Panel>

      {busca.trim().length >= 2 && (
        <Panel flush>
          <div className="flex items-center justify-between gap-3 border-b border-line-soft px-6 py-4">
            <p className="ledger-eyebrow">Histórico SmallData · “{busca.trim()}”</p>
            {historico.data && <span className="text-xs text-ledger-muted">{historico.data.total} remessa(s){historico.data.total > historico.data.itens.length ? ` · mostrando ${historico.data.itens.length}` : ""}</span>}
          </div>
          {historico.isLoading && <div className="space-y-2 p-6">{[0, 1].map((i) => <Skeleton key={i} className="h-12" />)}</div>}
          {historico.isError && <div className="px-6"><ErrorState message={traduzir(historico.error)} onRetry={() => void historico.refetch()} /></div>}
          {historico.data?.itens.length === 0 && <div className="px-6"><EmptyState title="Sem dados no Histórico SmallData" description="Nenhuma remessa histórica corresponde a esta busca." /></div>}
          {historico.data?.itens.map((h) => (
            <button key={h.numero} type="button" onClick={() => { setRemessaAberta(h.numero); setFonte("jflex"); }}
              className="grid w-full grid-cols-[90px_1fr_1fr_auto_auto_auto] items-center gap-4 border-b border-line-soft px-6 py-3 text-left text-sm hover:bg-surface-muted">
              <span className="font-semibold tabular-nums">Nº {h.numero}</span>
              <span className="truncate">{h.praca ?? "—"}</span>
              <span className="truncate text-ledger-muted">{h.representante ?? "—"}</span>
              <span className="tabular-nums text-ledger-muted">{dataBR(h.emissao)}</span>
              <span className="tabular-nums text-ledger-muted">{h.maletas} maletas · {h.pecas_vendidas}/{h.pecas_enviadas} peças</span>
              <StatusBadge tone={h.status === "aberta" ? "warning" : "neutral"}>{h.status === "aberta" ? "Aberta" : "Fechada"}</StatusBadge>
            </button>
          ))}
        </Panel>
      )}

      <p className="flex items-center gap-2 text-xs text-ledger-muted">
        <BriefcaseBusiness aria-hidden className="size-4" />
        Peças em trânsito, divergentes ou reservadas não contam como disponíveis para venda.
      </p>
        </>
      )}
    </div>
  );
}
