import { Button } from "@/components/ui/button";
/**
 * 0450 — Central de Relatórios do Financeiro: painel de BI + relatórios exportáveis.
 * Período = o mesmo seletor do Financeiro (de/ate na barra de endereço), com atalhos e comparação.
 */
import * as React from "react";
import { flushSync } from "react-dom";
import logoLardan from "@/assets/lardan-logo-completa.png.asset.json";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BarChart3 } from "lucide-react";
import { AreaFinanceiraGuard } from "@/components/admin/financeiro/FinanceiroShell";
import { usePeriodoFinanceiro } from "@/components/admin/financeiro/PeriodoGlobal";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { atalho, dataBR, periodoComparacao, relOpcoes, type Comparacao, type Filtros } from "@/lib/relatorios";
import { botaoChip } from "@/components/admin/financeiro/relatorios/comum";
import { PainelBI } from "@/components/admin/financeiro/relatorios/PainelBI";
import { CobrancaRelatorio, ContasRelatorio, DreMensal, ProdutosVendidos, RankingVendedoras } from "@/components/admin/financeiro/relatorios/Abas";

const ABAS = [
  ["painel", "Painel"], ["vendedoras", "Ranking de vendedoras"], ["produtos", "Produtos e categorias"],
  ["receber", "Contas a receber"], ["pagar", "Contas a pagar"], ["cobranca", "Cobrança"], ["dre", "DRE e comissão"],
] as const;
type Aba = (typeof ABAS)[number][0];

interface Busca { de?: string; ate?: string; aba?: Aba; cmp?: Comparacao; praca?: string; rep?: string }
type Mudanca = { [K in keyof Busca]?: Busca[K] | undefined };

export const Route = createFileRoute("/_authenticated/admin/financeiro/relatorios")({
  component: () => (
    <AreaFinanceiraGuard capacidade="finance.dashboard.view">
      <Central />
    </AreaFinanceiraGuard>
  ),
  validateSearch: (s: Record<string, unknown>): Busca => ({
    ...(typeof s["de"] === "string" ? { de: s["de"] } : {}),
    ...(typeof s["ate"] === "string" ? { ate: s["ate"] } : {}),
    ...(typeof s["aba"] === "string" && ABAS.some(([k]) => k === s["aba"]) ? { aba: s["aba"] as Aba } : {}),
    ...(s["cmp"] === "ano_passado" || s["cmp"] === "anterior" ? { cmp: s["cmp"] as Comparacao } : {}),
    ...(typeof s["praca"] === "string" ? { praca: s["praca"] } : {}),
    ...(typeof s["rep"] === "string" ? { rep: s["rep"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "Central de Relatórios — Financeiro Lardan" },
    { name: "description", content: "Relatórios financeiros Lardan: vendas, ranking de consultoras, produtos, contas, cobrança e DRE por período." },
    { property: "og:title", content: "Central de Relatórios — Financeiro Lardan" },
    { property: "og:description", content: "Vendas, ranking, produtos, contas, cobrança e DRE do Financeiro Lardan." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
});

const ATALHOS: [Parameters<typeof atalho>[0], string][] = [["30d", "30 dias"], ["90d", "90 dias"], ["mes_passado", "Mês passado"],
  ["trimestre", "Trimestre"], ["12m", "12 meses"], ["ano_passado", "Ano passado"]];

function Central() {
  const busca = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { de, ate } = usePeriodoFinanceiro();
  const aba: Aba = busca.aba ?? "painel";
  const comparar: Comparacao = busca.cmp ?? "anterior";
  const f: Filtros = { de, ate, comparar, praca: busca.praca ?? null, rep: busca.rep ?? null };
  const op = useQuery({ queryKey: ["rel", "opcoes"], queryFn: relOpcoes, staleTime: 10 * 60_000 });
  const set = (p: Mudanca) => void navigate({ search: (prev: Busca) => { const n: Record<string, unknown> = { ...prev, ...p }; for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k]; return n as Busca; }, replace: true });
  const c = periodoComparacao(de, ate, comparar);
  const vendas = aba === "painel" || aba === "vendedoras" || aba === "produtos";
  const [emissao, setEmissao] = React.useState("");
  React.useEffect(() => {
    const prepararImpressao = () => {
      flushSync(() => setEmissao(new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short",
      }).format(new Date())));
    };
    window.addEventListener("beforeprint", prepararImpressao);
    return () => window.removeEventListener("beforeprint", prepararImpressao);
  }, []);
  const nomeRelatorio = ABAS.find(([chave]) => chave === aba)?.[1] ?? "Central de Relatórios";

  return (
    <div className="rel-central space-y-4">
      <header className="rel-cabecalho-impressao">
        <img src={logoLardan.url} alt="Lardan" width="160" height="64" />
        <div>
          <h1>{nomeRelatorio}</h1>
          <p>Período: {dataBR(de)} a {dataBR(ate)}</p>
          <p>Emissão: {emissao} · horário de Brasília</p>
        </div>
      </header>
      <section className="rel-sem-impressao rounded-[14px] border border-line-soft bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-10 place-items-center rounded-[12px] bg-cream-2"><BarChart3 aria-hidden className="size-5 text-champagne" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ledger-text">Central de Relatórios</h2>
            <p className="text-xs text-ledger-muted">{dataBR(de)} a {dataBR(ate)} · comparado com {dataBR(c.cde)} a {dataBR(c.cate)}</p>
          </div>
        </div>
        <div role="tablist" aria-label="Relatórios" className="rel-sem-impressao mt-4 flex gap-1.5 overflow-x-auto pb-1">
          {ABAS.map(([k, r]) => (
            <Button variant="outline" key={k} role="tab" type="button" aria-selected={aba === k} className={botaoChip(aba === k)} onClick={() => set({ aba: k })}>{r}</Button>
          ))}
        </div>
        <div className="rel-sem-impressao mt-3 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
          <span className="text-xs font-semibold text-ledger-muted">Atalhos</span>
          {ATALHOS.map(([k, r]) => {
            const a = atalho(k);
            return <Button variant="outline" key={k} type="button" className={botaoChip(a.de === de && a.ate === ate)} onClick={() => set(a)}>{r}</Button>;
          })}
          <span className="ml-2 text-xs font-semibold text-ledger-muted">Comparar com</span>
          <Button variant="outline" type="button" className={botaoChip(comparar === "anterior")} onClick={() => set({ cmp: "anterior" })}>Período anterior</Button>
          <Button variant="outline" type="button" className={botaoChip(comparar === "ano_passado")} onClick={() => set({ cmp: "ano_passado" })}>Mesmo período do ano passado</Button>
          {vendas && (
            <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
              <div className="w-full sm:w-52">
                <SmartSelect value={busca.praca ?? ""} onChange={(v) => set({ praca: v || undefined })} placeholder="Todas as praças"
                  options={[{ value: "", label: "Todas as praças" }, ...(op.data?.pracas ?? []).map((p) => ({ value: p.id, label: p.nome }))]} />
              </div>
              <div className="w-full sm:w-56">
                <SmartSelect value={busca.rep ?? ""} onChange={(v) => set({ rep: v || undefined })} placeholder="Todos os representantes"
                  options={[{ value: "", label: "Todos os representantes" }, ...(op.data?.representantes ?? []).map((p) => ({ value: p.id, label: p.nome }))]} />
              </div>
            </div>
          )}
        </div>
      </section>

      {aba === "painel" && <PainelBI f={f} />}
      {aba === "vendedoras" && <RankingVendedoras f={f} />}
      {aba === "produtos" && <ProdutosVendidos f={f} categorias={op.data?.categorias ?? []} />}
      {aba === "receber" && <ContasRelatorio f={f} direcao="receivable" />}
      {aba === "pagar" && <ContasRelatorio f={f} direcao="payable" />}
      {aba === "cobranca" && <CobrancaRelatorio f={f} />}
      {aba === "dre" && <DreMensal f={f} />}
    </div>
  );
}
