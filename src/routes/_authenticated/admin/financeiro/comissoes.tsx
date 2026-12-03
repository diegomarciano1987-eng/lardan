/**
 * 0455 — Central de Comissões do Financeiro: Comissões · Acertos · Vendas (VEN).
 * Período = o seletor global do Financeiro (de/ate na barra de endereço). Busca por nome, código, VEN ou MAL; filtro por remessa.
 */
import * as React from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HandCoins } from "lucide-react";
import { AreaFinanceiraGuard } from "@/components/admin/financeiro/FinanceiroShell";
import { usePeriodoFinanceiro } from "@/components/admin/financeiro/PeriodoGlobal";
import { atalho, dataBR } from "@/lib/relatorios";
import { botaoChip } from "@/components/admin/financeiro/relatorios/comum";
import { AbaAcertos, AbaComissoes, AbaVendas, DetalheVendaDialog, FiltrosCentral, useAtraso } from "@/components/admin/financeiro/comissoes/CentralComissoes";

const ABAS = [["comissoes", "Comissões"], ["acertos", "Acertos"], ["vendas", "Vendas"]] as const;
type Aba = (typeof ABAS)[number][0];
interface Busca { de?: string; ate?: string; aba?: Aba; rem?: string; q?: string; venda?: string }
type Mudanca = { [K in keyof Busca]?: Busca[K] | undefined };

export const Route = createFileRoute("/_authenticated/admin/financeiro/comissoes")({
  component: () => (
    <AreaFinanceiraGuard capacidade="finance.view">
      <Central />
    </AreaFinanceiraGuard>
  ),
  validateSearch: (s: Record<string, unknown>): Busca => ({
    ...(typeof s["de"] === "string" ? { de: s["de"] } : {}),
    ...(typeof s["ate"] === "string" ? { ate: s["ate"] } : {}),
    ...(typeof s["aba"] === "string" && ABAS.some(([k]) => k === s["aba"]) ? { aba: s["aba"] as Aba } : {}),
    ...(typeof s["rem"] === "string" || typeof s["rem"] === "number" ? { rem: String(s["rem"]) } : {}),
    ...(typeof s["q"] === "string" ? { q: s["q"] } : {}),
    ...(typeof s["venda"] === "string" ? { venda: s["venda"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "Comissões, acertos e vendas — Financeiro Lardan" },
    { name: "description", content: "Comissão de cada consultora, resultado dos acertos por forma de pagamento e todas as vendas (VEN) da Lardan." },
    { property: "og:title", content: "Comissões, acertos e vendas — Financeiro Lardan" },
    { property: "og:description", content: "Comissões por consultora, acertos e vendas VEN." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
});

const ATALHOS: [Parameters<typeof atalho>[0], string][] = [["30d", "30 dias"], ["90d", "90 dias"], ["mes_passado", "Mês passado"], ["trimestre", "Trimestre"], ["12m", "12 meses"]];

function Central() {
  const busca = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { de, ate } = usePeriodoFinanceiro();
  const aba: Aba = busca.aba ?? "comissoes";
  const set = (p: Mudanca) => void navigate({ search: (prev: Busca) => { const n: Record<string, unknown> = { ...prev, ...p }; for (const k of Object.keys(n)) if (n[k] === undefined || n[k] === "") delete n[k]; return n as Busca; }, replace: true });
  const [texto, setTexto] = React.useState(busca.q ?? "");
  const q = useAtraso(texto);
  React.useEffect(() => { if ((busca.q ?? "") !== q) set({ q: q || undefined }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const rem = busca.rem ?? "";
  const f = { de, ate, remessa: rem ? Number(rem) : null, busca: busca.q ?? "" };
  const abrirVenda = (id: string) => set({ venda: id });

  return (
    <div className="space-y-4">
      <section className="rounded-[14px] border border-line-soft bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-10 place-items-center rounded-[12px] bg-cream-2"><HandCoins aria-hidden className="size-5 text-champagne" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ledger-text">Comissões, acertos e vendas</h2>
            <p className="text-xs text-ledger-muted">{dataBR(de)} a {dataBR(ate)} · cada maleta acertada é uma venda: MAL-00738 → VEN-00738</p>
          </div>
        </div>
        <div role="tablist" aria-label="Central de Comissões" className="mt-4 flex gap-1.5 overflow-x-auto pb-1">
          {ABAS.map(([k, r]) => <button key={k} role="tab" type="button" aria-selected={aba === k} className={botaoChip(aba === k)} onClick={() => set({ aba: k })}>{r}</button>)}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
          <span className="text-xs font-semibold text-ledger-muted">Atalhos</span>
          {ATALHOS.map(([k, r]) => { const a = atalho(k); return <button key={k} type="button" className={botaoChip(a.de === de && a.ate === ate)} onClick={() => set(a)}>{r}</button>; })}
        </div>
        <div className="mt-3">
          <FiltrosCentral remessa={rem} setRemessa={(v) => set({ rem: v || undefined })} busca={texto} setBusca={setTexto} />
        </div>
      </section>
      {aba === "comissoes" && <AbaComissoes f={f} />}
      {aba === "acertos" && <AbaAcertos f={f} abrirVenda={abrirVenda} />}
      {aba === "vendas" && <AbaVendas f={f} abrirVenda={abrirVenda} />}
      <DetalheVendaDialog preBaixa={busca.venda ?? null} onClose={() => set({ venda: undefined })} />
    </div>
  );
}
