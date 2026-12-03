import { Button } from "@/components/ui/button";
/** 0450 — Peças comuns da Central de Relatórios: cores, KPI com variação e mini-gráfico, dica, exportar. */
import * as React from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { ArrowDownRight, ArrowUpRight, Download, Minus, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import { exportarExcel, pct, variacao } from "@/lib/relatorios";

/** Paleta categórica em ordem fixa (slot 1 = principal). Validada para fundo claro e escuro. */
export const COR = {
  s1: "var(--rel-1)", s2: "var(--rel-2)", s3: "var(--rel-3)", s4: "var(--rel-4)", s5: "var(--rel-5)", s6: "var(--rel-6)",
  s1Suave: "var(--rel-1-soft)", grade: "var(--rel-grid)", sobe: "var(--rel-up)", desce: "var(--rel-down)",
  texto: "var(--color-ledger-text)", mudo: "var(--color-ledger-muted)", superficie: "var(--color-surface)",
};
/** Rótulo curto do eixo de valores (sem "R$", que já está no título). */
export const eixoValor = (c: number) => {
  const r = Number(c) / 100, a = Math.abs(r);
  if (a >= 1_000_000) return `${(r / 1_000_000).toFixed(1).replace(".", ",")} mi`;
  if (a >= 1_000) return `${Math.round(r / 1_000)} mil`;
  return `${Math.round(r)}`;
};
export const EIXO = { fontSize: 11, fill: "var(--color-ledger-muted)" } as const;

/** Textura para a série secundária (maletas perdidas), para não depender só da cor. */
export function Hachura() {
  return (
    <defs>
      <pattern id="rel-hachura" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="var(--rel-2)" fillOpacity={0.35} />
        <line x1="0" y1="0" x2="0" y2="6" stroke="var(--rel-2)" strokeWidth="2.5" />
      </pattern>
    </defs>
  );
}

export function Variacao({ atual, base, inverter, sufixo = "vs comparação" }: { atual: number; base: number; inverter?: boolean | undefined; sufixo?: string | undefined }) {
  const v = variacao(atual, base);
  if (v === null) return <span className="text-xs text-ledger-muted">sem base para comparar</span>;
  const bom = inverter ? v < 0 : v > 0;
  const Icone = Math.abs(v) < 0.5 ? Minus : v > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: Math.abs(v) < 0.5 ? COR.mudo : bom ? COR.sobe : COR.desce }}>
      <Icone aria-hidden className="size-3.5" /> {v > 0 ? "+" : ""}{pct(v)} <span className="font-normal text-ledger-muted">{sufixo}</span>
    </span>
  );
}

/** Indicador grande com variação e mini-série (os últimos 12 meses). */
export function Kpi({ rotulo, valor, detalhe, atual, base, inverter, serie, destaque, tom }: {
  rotulo: string; valor: string; detalhe?: React.ReactNode | undefined; atual?: number | undefined; base?: number | undefined; inverter?: boolean | undefined;
  serie?: number[] | undefined; destaque?: boolean | undefined; tom?: "alerta" | "perigo" | undefined;
}) {
  const id = React.useId().replace(/:/g, "");
  return (
    <div className={cn("relative overflow-hidden rounded-[14px] border bg-surface p-4",
      destaque ? "border-champagne shadow-sm" : "border-line-soft", "p-3 sm:p-4",
      tom === "perigo" && "border-danger/50", tom === "alerta" && "border-warning/50")}>
      <p className="text-[11px] font-semibold tracking-[0.08em] text-ledger-muted uppercase">{rotulo}</p>
      <p className={cn("mt-1 font-bold tabular-nums text-ledger-text", destaque ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")}>{valor}</p>
      <div className="mt-1 min-h-4">{atual !== undefined && base !== undefined ? <Variacao atual={atual} base={base} inverter={inverter} /> : null}</div>
      {detalhe ? <p className="mt-1 text-[11px] text-ledger-muted sm:text-xs">{detalhe}</p> : null}
      {serie && serie.length > 1 && (
        <div className="pointer-events-none mt-2 h-8 sm:h-10" aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={serie.map((v, i) => ({ i, v }))} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COR.s1} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={COR.s1} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="v" stroke={COR.s1} strokeWidth={2} fill={`url(#g${id})`} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** Dica dos gráficos: rótulo + uma linha por série com o formato certo. */
export function Dica({ active, payload, label, fmt, rotulo }: {
  active?: boolean; payload?: { name?: string; value?: number; color?: string; dataKey?: string; payload?: Record<string, unknown> }[];
  label?: string; fmt: (v: number, chave?: string) => string; rotulo?: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[10px] border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-ledger-text">{rotulo ? rotulo(String(label)) : label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-ledger-text">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: p.color }} />
          <span className="text-ledger-muted">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums">{fmt(Number(p.value ?? 0), String(p.dataKey))}</span>
        </p>
      ))}
    </div>
  );
}

/** Legenda simples (sempre presente com 2+ séries). */
export function Legenda({ itens }: { itens: { cor: string; rotulo: string; hachura?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ledger-muted">
      {itens.map((i) => (
        <li key={i.rotulo} className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm" style={i.hachura
            ? { background: `repeating-linear-gradient(45deg, ${i.cor} 0 2px, transparent 2px 5px)`, border: `1px solid ${i.cor}` }
            : { background: i.cor }} />
          {i.rotulo}
        </li>
      ))}
    </ul>
  );
}

/** Cartão de gráfico com título, subtítulo e ação. */
export function Cartao({ titulo, sub, acao, children, className }: { titulo: string; sub?: string; acao?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rel-root rounded-[14px] border border-line-soft bg-surface p-4", className)}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-ledger-text">{titulo}</h3>
          {sub && <p className="text-xs text-ledger-muted">{sub}</p>}
        </div>
        {acao}
      </header>
      {children}
    </section>
  );
}

type Col = { chave: string; titulo: string; tipo?: "brl" | "pct" | "data" };
/** Exportar para Excel e imprimir/salvar PDF. */
export function Exportar({ nome, colunas, linhas }: { nome: string; colunas: Col[]; linhas: Record<string, unknown>[] }) {
  return (
    <div className="rel-sem-impressao flex gap-2">
      <Button variant="outline" type="button" disabled={!linhas.length} onClick={() => exportarExcel(nome, colunas, linhas)}
        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 text-xs font-semibold text-ledger-text hover:bg-cream-2 disabled:opacity-40">
        <Download aria-hidden className="size-3.5" /> Excel
      </Button>
      <Button variant="outline" type="button" onClick={() => window.print()}
        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 text-xs font-semibold text-ledger-text hover:bg-cream-2">
        <Printer aria-hidden className="size-3.5" /> PDF
      </Button>
    </div>
  );
}

/** Barra horizontal fina dentro de tabela (proporção do maior). */
export function BarraFina({ valor, max, cor = COR.s1 }: { valor: number; max: number; cor?: string }) {
  const w = max > 0 ? Math.max(2, Math.round((100 * valor) / max)) : 0;
  return (
    <div className="h-1.5 w-full rounded-full bg-surface-muted" aria-hidden>
      <div className="h-1.5 rounded-full" style={{ width: `${w}%`, background: cor }} />
    </div>
  );
}

export const botaoChip = (ativo: boolean) =>
  cn("rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap",
    ativo ? "border-champagne bg-surface text-ledger-text shadow-sm" : "border-line-soft bg-cream-2 text-ledger-muted hover:text-ledger-text");
