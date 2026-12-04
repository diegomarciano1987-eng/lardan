import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { mensagemDeErro } from "@/lib/catalog";
import { GRADE_PADRAO, aroDaPeca, aroDaVariante, arosDaGrade, normalizarAro, type AnelEtiqueta } from "@/lib/anel-aro";

/**
 * Escolha do aro na impressão da etiqueta (04/12/2026): em qualquer lista de produtos,
 * a impressora de um anel sem aro abre esta grade (4 ao 30, igual à montagem).
 * O aro escolhido usa a rotina oficial anel_aro_variante — acha a variação daquele aro
 * ou registra agora, sem repetir código — e a etiqueta sai com o aro e o código dele.
 * Não mexe em estoque, preço nem maletas.
 */
export function AroParaEtiqueta({
  anel,
  aberto,
  aoMudar,
  quantidade,
  aoImprimir,
  children,
}: {
  anel: AnelEtiqueta;
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  quantidade: number;
  /** Imprime a variação escolhida; devolve true quando a etiqueta foi enviada. */
  aoImprimir: (variantId: string) => Promise<boolean>;
  children: React.ReactNode;
}) {
  const qc = useQueryClient();
  const grade = arosDaGrade(GRADE_PADRAO.de, GRADE_PADRAO.ate);
  const [outro, setOutro] = React.useState("");
  const [ultimo, setUltimo] = React.useState<string | null>(null);
  const outroAro = normalizarAro(outro);

  const variacoes = useQuery({
    queryKey: ["anel-aros", anel.productId],
    staleTime: 60_000,
    enabled: aberto,
    queryFn: async () => {
      const { data, error } = await supabase.from("product_variants").select("id, label, size").eq("product_id", anel.productId).eq("is_active", true);
      if (error) throw error;
      return (data ?? []).map((v) => ({ id: v.id, aro: aroDaVariante({ tamanho: v.size, label: v.label }) }));
    },
  });
  const existentes = new Set((variacoes.data ?? []).map((v) => v.aro).filter((a): a is string => !!a));
  const semTamanho = (variacoes.data ?? []).find((v) => !v.aro);

  const escolher = useMutation({
    mutationFn: async (aro: string) => {
      const r = await aroDaPeca(anel.productId, aro);
      if (!r.variant_id) throw new Error("Não foi possível registrar este aro.");
      const ok = await aoImprimir(r.variant_id);
      return { ok, criada: !!r.variante_criada };
    },
    onSuccess: (r, aro) => {
      setOutro("");
      if (r.ok) setUltimo(aro);
      if (r.criada) {
        void qc.invalidateQueries({ queryKey: ["anel-aros", anel.productId] });
        void qc.invalidateQueries({ queryKey: ["products"] });
        void qc.invalidateQueries({ queryKey: ["produto-variantes", anel.productId] });
      }
    },
    onError: (e) => toast.error(`Aro não escolhido: ${mensagemDeErro(e)}`),
  });
  const semAro = useMutation({
    mutationFn: async () => (semTamanho ? aoImprimir(semTamanho.id) : false),
    onSuccess: (ok) => { if (ok) setUltimo("sem aro"); },
    onError: (e) => toast.error(mensagemDeErro(e)),
  });
  const ocupado = escolher.isPending || semAro.isPending;

  return (
    <Popover open={aberto} onOpenChange={(v) => { if (!v) setUltimo(null); aoMudar(v); }}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent align="start" className="admin-scope z-[170] w-[26rem] max-w-[92vw] space-y-3 border-2 border-warning/60 bg-surface p-4 text-ledger-text" data-testid="aro-para-etiqueta" onClick={(e) => e.stopPropagation()}>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-warning">Anel · qual aro vai na etiqueta?</p>
          <p className="mt-0.5 truncate text-sm font-semibold">{anel.nome}</p>
          <p className="text-xs text-ledger-muted">Clique no aro: {quantidade === 1 ? "sai 1 etiqueta" : `saem ${quantidade} etiquetas`} com o número do aro e o código de barras dele.</p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Aro da etiqueta de ${anel.nome}`}>
          {grade.map((a) => (
            <button key={a} type="button" aria-label={`Aro ${a}`} data-existe={existentes.has(a) ? "sim" : "nao"} disabled={ocupado}
              style={existentes.has(a) ? { background: "var(--color-bronze)", borderColor: "var(--color-bronze)", color: "var(--color-primary-foreground)" } : undefined}
              className={`h-10 min-w-10 rounded-lg border px-1.5 font-display text-base font-bold tabular-nums transition disabled:opacity-60 ${existentes.has(a) ? "border-bronze bg-bronze text-primary-foreground hover:opacity-90" : "border-line bg-surface text-ledger-muted hover:bg-surface-muted"} ${ultimo === a ? "ring-2 ring-success/60" : ""}`}
              onClick={() => escolher.mutate(a)}>
              {a}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (outroAro) escolher.mutate(outroAro); }}>
            <input inputMode="numeric" maxLength={2} aria-label="Outro aro" placeholder="Outro aro" className="admin-input h-10 w-28" value={outro} onChange={(e) => setOutro(e.target.value.replace(/\D/g, ""))} />
            <button type="submit" className="admin-btn" disabled={!outroAro || ocupado}>Imprimir</button>
          </form>
          <button type="button" className="admin-btn" disabled={!semTamanho || ocupado} title={semTamanho ? "Imprime a etiqueta sem número de aro" : "Este anel não tem cadastro sem aro"} onClick={() => semAro.mutate()}>Sem aro (ajustável)</button>
        </div>
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-ledger-muted">
          {ocupado ? <><Loader2 aria-hidden className="size-3.5 animate-spin" />Preparando a etiqueta…</>
            : ultimo ? <span className="font-semibold text-success">{ultimo === "sem aro" ? "Etiqueta sem aro enviada." : `Etiqueta do aro ${ultimo} enviada.`} Pode escolher outro aro.</span>
            : variacoes.isError ? "Não deu para ler os aros já cadastrados. A escolha continua funcionando."
            : "Em destaque = aro já cadastrado. Aro novo é registrado na hora, sem repetir código."}
        </p>
      </PopoverContent>
    </Popover>
  );
}
