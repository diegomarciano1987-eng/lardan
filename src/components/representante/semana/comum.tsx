/** 0513 — peças visuais comuns do app do representante por semana (mesmo desenho do protótipo do Daniel). */
import * as React from "react";
import type { SemanaChip } from "@/lib/rep-semana";
import { dm, nomesPracas } from "@/lib/rep-semana";

export function Indicador({ rotulo, valor, sufixo, sub, tom }: { rotulo: string; valor: string; sufixo?: string | undefined; sub?: string | undefined; tom?: "verde" | "rosa" | "ouro" | undefined }) {
  const cor = tom === "verde" ? "text-success" : tom === "rosa" ? "text-destructive" : tom === "ouro" ? "text-warning" : "text-foreground";
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
      <p className="text-[0.7rem] uppercase tracking-[0.14em] text-muted-foreground">{rotulo}</p>
      <p className={`mt-2 font-display text-3xl tabular-nums leading-none md:text-[2.1rem] ${cor}`}>
        {valor}{sufixo ? <span className="ml-1.5 text-lg text-muted-foreground">{sufixo}</span> : null}
      </p>
      {sub && <p className="mt-3 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function Barra({ valor, total, rotulo, tom = "verde" }: { valor: number; total: number; rotulo: string; tom?: "verde" | "rosa" }) {
  const p = total > 0 ? Math.min(100, Math.round((100 * valor) / total)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={rotulo}>
        <div className={`h-full rounded-full transition-all ${tom === "verde" ? "bg-success" : "bg-primary"}`} style={{ width: `${p}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
    </div>
  );
}

export function ChipsSemana({ semanas, inicio, onEscolher }: { semanas: SemanaChip[]; inicio: string; onEscolher: (s: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Outras semanas">
      {semanas.map((s) => {
        const ativa = s.inicio === inicio;
        return (
          <button key={s.inicio} type="button" role="tab" aria-selected={ativa} onClick={() => onEscolher(s.inicio)}
            className={`rounded-full border px-3.5 py-1.5 text-xs transition-colors ${ativa ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {dm(s.inicio)} a {dm(s.fim)} <strong className="font-semibold text-foreground">{nomesPracas(s.pracas) || "sem praça"}</strong>
            {s.atual && <span className="ml-1 text-[0.65rem] text-success">atual</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Abas<T extends string>({ op, valor, set }: { op: [T, string, number?][]; valor: T; set: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist">
      {op.map(([v, r, n]) => (
        <button key={v} type="button" role="tab" aria-selected={valor === v} onClick={() => set(v)}
          className={`rounded-full border px-4 py-1.5 text-sm ${valor === v ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground"}`}>
          {r}{n != null ? <strong className="ml-1.5 font-semibold">{n}</strong> : null}
        </button>
      ))}
    </div>
  );
}

export function Selo({ children, tom = "neutro" }: { children: React.ReactNode; tom?: "rosa" | "ouro" | "verde" | "neutro" }) {
  const c = tom === "rosa" ? "border-destructive/50 text-destructive" : tom === "ouro" ? "border-warning/60 text-warning" : tom === "verde" ? "border-success/50 text-success" : "border-border text-muted-foreground";
  return <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs ${c}`}>{children}</span>;
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export function Cabecalho({ eyebrow, titulo, sub, acao }: { eyebrow?: string | undefined; titulo: string; sub?: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <p className="text-[0.7rem] uppercase tracking-[0.18em] text-muted-foreground">{eyebrow}</p>}
        <h2 className="font-display text-3xl leading-tight md:text-4xl">{titulo}</h2>
        {sub && <div className="mt-2">{sub}</div>}
      </div>
      {acao}
    </header>
  );
}
