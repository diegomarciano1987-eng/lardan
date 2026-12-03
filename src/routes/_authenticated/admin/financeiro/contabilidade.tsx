/**
 * 0455 — Contabilidade: notas de cada movimento (remessa, retorno, venda, perda), XML e DANFE, lote .zip e pacote do contador.
 */
import { createFileRoute } from "@tanstack/react-router";
import { Landmark } from "lucide-react";
import { AreaFinanceiraGuard } from "@/components/admin/financeiro/FinanceiroShell";
import { usePeriodoFinanceiro } from "@/components/admin/financeiro/PeriodoGlobal";
import { dataBR } from "@/lib/relatorios";
import { Contabilidade } from "@/components/admin/financeiro/comissoes/Contabilidade";

interface Busca { de?: string; ate?: string }

export const Route = createFileRoute("/_authenticated/admin/financeiro/contabilidade")({
  component: () => (
    <AreaFinanceiraGuard capacidade="finance.view">
      <Tela />
    </AreaFinanceiraGuard>
  ),
  validateSearch: (s: Record<string, unknown>): Busca => ({
    ...(typeof s["de"] === "string" ? { de: s["de"] } : {}),
    ...(typeof s["ate"] === "string" ? { ate: s["ate"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "Contabilidade — Financeiro Lardan" },
    { name: "description", content: "Notas fiscais de remessa, retorno, venda e perda com XML e DANFE, e o pacote do contador do período." },
    { property: "og:title", content: "Contabilidade — Financeiro Lardan" },
    { property: "og:description", content: "XML, DANFE e pacote do contador por período." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
});

function Tela() {
  const { de, ate } = usePeriodoFinanceiro();
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line-soft bg-surface p-4">
        <span className="grid size-10 place-items-center rounded-[12px] bg-cream-2"><Landmark aria-hidden className="size-5 text-champagne" /></span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ledger-text">Contabilidade</h2>
          <p className="text-xs text-ledger-muted">{dataBR(de)} a {dataBR(ate)} · notas, XML e tudo o que se mexeu em cada movimento da maleta</p>
        </div>
      </section>
      <Contabilidade de={de} ate={ate} />
    </div>
  );
}
