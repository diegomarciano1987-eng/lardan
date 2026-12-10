import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAdminRoles } from "@/components/admin/AdminShell";
import { hasAny } from "@/lib/session";
import { definirSituacaoColaborador } from "@/lib/colaborador-situacao";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { DataTable } from "@/components/admin/DataTable";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { NewRecordPicker } from "@/components/admin/NewRecordPicker";
import { useCapabilities } from "@/lib/capabilities";
import { useColabEscopo } from "@/lib/colab-escopo";
import { maskDoc, formatDoc } from "@/lib/docs-br";
import {
  listParties,
  PARTY_ROLE_LABEL,
  PARTY_ROLE_OPTIONS,
  PARTY_STATUS_LABEL,
  type Party,
  type PartyKind,
  type PartyRoleKind,
  type PartyStatus,
} from "@/lib/registry";
import { formatDateTime } from "@/components/admin/ui";

export const Route = createFileRoute("/_authenticated/admin/cadastros/pessoas")({
  component: PessoasPage,
  // O papel escolhido vive na URL: o filtro sobrevive ao recarregar a página.
  validateSearch: (s: Record<string, unknown>): { papel?: string } =>
    typeof s["papel"] === "string" && s["papel"] ? { papel: s["papel"] } : {},
  head: () => ({
    meta: [
      { title: "Pessoas e empresas — Central de Cadastros LARDAN" },
      { name: "description", content: "Consulta autorizada de pessoas e consultoras LARDAN." },
      { property: "og:title", content: "Pessoas e consultoras — LARDAN" },
      { property: "og:description", content: "Consulta autorizada de cadastros e vínculos LARDAN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

const PAGE_SIZE = 20;

const TITULO_POR_PAPEL: Record<string, { titulo: string; descricao: string }> = {
  consultora: { titulo: "Consultoras", descricao: "Pessoas aprovadas que trabalham com maletas LARDAN. É a mesma ficha da base de pessoas." },
  vendedora_interna: { titulo: "Vendedoras internas", descricao: "Equipe de balcão das lojas. Só elas podem ser vinculadas a uma loja e vender no PDV." },
  representante: { titulo: "Representantes", descricao: "Quem leva, acompanha e recolhe as maletas. É a mesma ficha da base de pessoas." },
  colaborador: { titulo: "Colaboradores", descricao: "Time interno da LARDAN. É a mesma ficha da base de pessoas." },
  cliente: { titulo: "Clientes", descricao: "Consumidoras finais atendidas pela rede. É a mesma ficha da base de pessoas." },
  loja: { titulo: "Lojas", descricao: "Empresas e pontos comerciais parceiros. É a mesma ficha da base de pessoas e empresas." },
  candidata: { titulo: "Candidaturas", descricao: "Pessoas que se candidataram e ainda não foram aprovadas." },
};

function PessoasPage() {
  const caps = useCapabilities();
  const escopo = useColabEscopo();
  const colab = escopo.data?.colaboradora === true;
  const podeVerDoc = caps.includes("registry.doc.view");
  const navigate = useNavigate();
  const { papel } = Route.useSearch();

  const [busca, setBusca] = useState("");
  // Busca no servidor só depois de uma pausa curta na digitação (não dispara a cada letra)
  const [buscaFeita, setBuscaFeita] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setBuscaFeita(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);
  const [pagina, setPagina] = useState(0);
  const [kind, setKind] = useState<PartyKind | "todos">("todos");
  const [status, setStatus] = useState<PartyStatus | "todos">("todos");

  // Colaboradores: Master/Diretoria ativam e desativam direto na lista (0518).
  const roles = useAdminRoles();
  const podeSituacao = !colab && papel === "colaborador" && hasAny(roles, ["master", "diretoria"]);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const qc = useQueryClient();
  const situacao = useMutation({
    mutationFn: (v: { id: string; ativo: boolean }) => definirSituacaoColaborador(v.id, v.ativo),
    onSuccess: (_r, v) => {
      toast.success(v.ativo ? "Colaboradora ativada." : "Colaboradora desativada. Ela não entra mais no sistema.");
      setConfirmar(null);
      void qc.invalidateQueries({ queryKey: ["registry"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível mudar a situação."),
  });

  const role = (colab ? "consultora" : papel ?? "todos") as PartyRoleKind | "todos";
  const setRole = (v: PartyRoleKind | "todos") => {
    setPagina(0);
    void navigate({
      to: "/admin/cadastros/pessoas",
      search: v === "todos" ? {} : { papel: v },
      replace: true,
    });
  };
  const cabecalho = colab ? TITULO_POR_PAPEL["consultora"] : papel ? TITULO_POR_PAPEL[papel] : undefined;

  const query = useQuery({
    queryKey: ["registry", "parties", buscaFeita, pagina, kind, role, status],
    enabled: escopo.isSuccess,
    placeholderData: keepPreviousData,
    queryFn: () => listParties({ search: buscaFeita, page: pagina, pageSize: PAGE_SIZE, kind, role, status }),
  });

  const filtro = (
    <div className="flex flex-wrap items-center gap-2">
      {!colab && <SmartSelect
        className="w-40"
        value={kind}
        onChange={(v) => {
          setKind(v as PartyKind | "todos");
          setPagina(0);
        }}
        options={[
          { value: "todos", label: "Pessoas e empresas" },
          { value: "pessoa", label: "Somente pessoas" },
          { value: "organizacao", label: "Somente empresas" },
        ]}
      />}
      {!colab && <SmartSelect
        className="w-44"
        value={role}
        onChange={(v) => setRole(v as PartyRoleKind | "todos")}
        options={[
          { value: "todos", label: "Todos os papéis" },
          ...PARTY_ROLE_OPTIONS.map((value) => ({ value, label: PARTY_ROLE_LABEL[value] })),
        ]}
      />}
      <SmartSelect
        className="w-40"
        value={status}
        onChange={(v) => {
          setStatus(v as PartyStatus | "todos");
          setPagina(0);
        }}
        options={[
          { value: "todos", label: "Todas as situações" },
          ...Object.entries(PARTY_STATUS_LABEL).map(([value, label]) => ({ value, label })),
        ]}
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Base operacional · Cadastros"
        title={cabecalho?.titulo ?? "Pessoas e empresas"}
        description={
          cabecalho?.descricao ??
          "Identidade única: a mesma pessoa pode ser candidata, consultora, cliente e colaboradora sem cadastro repetido."
        }
        actions={!colab && caps.includes("registry.manage") ? <NewRecordPicker /> : undefined}
      />

      <DataTable<Party>
        columns={[
          {
            key: "nome",
            header: "Nome",
            render: (r) => (
              <span className="font-semibold">
                {r.display_name?.trim() || r.legal_name?.trim() || (
                  <span className="text-ledger-muted italic">Sem nome informado</span>
                )}
              </span>
            ),
          },
          { key: "code", header: "Código", render: (r) => <span className="num">{r.code}</span> },
          {
            key: "doc",
            header: "Documento",
            // O banco já entrega mascarado para quem não tem registry.doc.view.
            render: (r) => (
              <span className="num">
                {r.doc?.trim()
                  ? podeVerDoc
                    ? formatDoc(r.doc)
                    : maskDoc(r.doc)
                  : "—"}
              </span>
            ),
          },
          {
            key: "tipo",
            header: "Tipo",
            render: (r) => (r.kind === "pessoa" ? "Pessoa" : "Empresa"),
          },
          {
            key: "status",
            header: "Situação",
            render: (r) => (
              <StatusBadge
                tone={
                  r.status === "ativo"
                    ? "success"
                    : r.status === "bloqueado" || r.status === "desligado"
                      ? "danger"
                      : r.status === "rascunho"
                        ? "warning"
                        : "neutral"
                }
              >
                {PARTY_STATUS_LABEL[r.status]}
              </StatusBadge>
            ),
          },
          {
            key: "updated",
            header: "Última alteração",
            render: (r) => <span className="num text-xs">{formatDateTime(r.updated_at)}</span>,
          },
          ...(podeSituacao
            ? [
                {
                  key: "situacao-acao",
                  header: "Ação",
                  render: (r: Party) => {
                    const ativo = r.status === "ativo";
                    if (r.status === "bloqueado" || r.status === "desligado") return <span className="text-ledger-muted">—</span>;
                    if (confirmar === r.id) {
                      return (
                        <span className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            data-testid="colaborador-situacao-confirmar"
                            disabled={situacao.isPending}
                            onClick={() => situacao.mutate({ id: r.id, ativo: !ativo })}
                            className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground disabled:opacity-60"
                          >
                            {situacao.isPending ? "Salvando…" : "Confirmar: ela perde o acesso"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmar(null)}
                            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"
                          >
                            Cancelar
                          </button>
                        </span>
                      );
                    }
                    return (
                      <button
                        type="button"
                        data-testid={ativo ? "colaborador-desativar" : "colaborador-ativar"}
                        disabled={situacao.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (ativo) setConfirmar(r.id);
                          else situacao.mutate({ id: r.id, ativo: true });
                        }}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-muted disabled:opacity-60"
                      >
                        {ativo ? "Desativar" : "Ativar"}
                      </button>
                    );
                  },
                },
              ]
            : []),
        ]}
        rows={query.data?.rows ?? []}
        rowKey={(r) => r.id}
        total={query.data?.total ?? 0}
        page={pagina}
        pageSize={PAGE_SIZE}
        onPageChange={setPagina}
        search={busca}
        onSearchChange={(v) => {
          setBusca(v);
          setPagina(0);
        }}
        searchPlaceholder="Nome, código interno ou documento…"
        filters={filtro}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        onRowClick={(r) => void navigate({ to: "/admin/cadastros/pessoas/$id", params: { id: r.id } })}
        emptyTitle="Nenhum cadastro"
        emptyDescription="Nenhuma pessoa ou empresa encontrada com os filtros atuais."
      />
    </div>
  );
}
