/**
 * Acréscimo de peças (Daniel, 03/12/2026): escolheu o modelo do anel, a lista de aros aparece
 * logo abaixo — mesma regra da montagem (QuadroAros). Aro que ainda não existe é registrado na
 * hora pela rotina oficial anel_aro_variante (código próprio, sem mexer em estoque, preço ou kits).
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { VariantOption } from "@/components/admin/VariantPicker";
import { GRADE_PADRAO, aroDaPeca, aroDaVariante, arosDaGrade, ehAnelAjustavel, normalizarAro } from "@/lib/anel-aro";
import { traduzir } from "@/lib/maletas";

type Variacao = { id: string; label: string; sku: string | null; aro: string | null };

export function AroDoAnel({
  peca,
  productId,
  semAro,
  maisVendidos,
  aoEscolher,
  aoSemAro,
}: {
  peca: VariantOption;
  productId: string;
  semAro: boolean;
  maisVendidos: string[];
  aoEscolher: (v: VariantOption) => void;
  aoSemAro: (v: VariantOption) => void;
}) {
  const qc = useQueryClient();
  const grade = arosDaGrade(GRADE_PADRAO.de, GRADE_PADRAO.ate);
  const [outro, setOutro] = React.useState("");
  const ajustavel = ehAnelAjustavel(peca.produto);
  const aroAtual = aroDaVariante(peca);

  const variacoes = useQuery({
    queryKey: ["anel-aros", productId],
    staleTime: 60_000,
    queryFn: async (): Promise<Variacao[]> => {
      const { data, error } = await supabase
        .from("product_variants")
        .select("id, label, sku, size")
        .eq("product_id", productId)
        .eq("is_active", true);
      if (error) throw error;
      return (data ?? []).map((v) => ({ id: v.id, label: v.label, sku: v.sku, aro: aroDaVariante({ tamanho: v.size, label: v.label }) }));
    },
  });
  const existentes = new Set((variacoes.data ?? []).map((v) => v.aro).filter((a): a is string => !!a));
  const semTamanho = (variacoes.data ?? []).find((v) => !v.aro);

  const escolher = useMutation({
    mutationFn: (aro: string) => aroDaPeca(productId, aro),
    onSuccess: (r, aro) => {
      if (!r.variant_id) {
        toast.error("Não foi possível registrar este aro.");
        return;
      }
      aoEscolher({
        id: r.variant_id,
        label: r.variante ?? `Aro ${aro}`,
        sku: null,
        produto: r.produto ?? peca.produto,
        referencia: peca.referencia ?? null,
        product_id: productId,
        tamanho: r.tamanho ?? aro,
      });
      setOutro("");
      if (r.variante_criada) {
        toast.success(`Aro ${aro} registrado agora para este anel.`);
        void qc.invalidateQueries({ queryKey: ["anel-aros", productId] });
      }
    },
    onError: (e) => toast.error(`Aro não escolhido: ${traduzir(e)}`),
  });

  const outroAro = normalizarAro(outro);

  return (
    <div className="space-y-3 rounded-xl border-2 border-warning/60 bg-warning/10 p-3" data-testid="aro-do-anel">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-warning">Anel · escolha o aro</p>
        <p className="text-xs font-semibold text-ledger-text" aria-live="polite">
          {aroAtual ? `Aro ${aroAtual} escolhido` : semAro || ajustavel ? "Sem aro (ajustável)" : "Nenhum aro escolhido"}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Aro de ${peca.produto}`}>
        {grade.map((a) => {
          const existe = existentes.has(a);
          const campeao = maisVendidos.includes(a);
          const escolhido = aroAtual === a;
          return (
            <button
              key={a}
              type="button"
              aria-label={`Aro ${a}`}
              aria-pressed={escolhido}
              disabled={escolher.isPending}
              className={`h-10 min-w-10 rounded-lg border px-1.5 font-display text-base font-bold tabular-nums transition disabled:opacity-60 ${
                escolhido
                  ? "border-ink bg-ink text-surface"
                  : `bg-surface hover:bg-surface-muted ${existe ? "border-2 border-champagne text-ledger-text" : "border-line text-ledger-muted"}`
              } ${campeao ? "ring-2 ring-success/50" : ""}`}
              onClick={() => escolher.mutate(a)}
            >
              {a}
              {campeao ? "★" : ""}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (outroAro) escolher.mutate(outroAro);
          }}
        >
          <input
            inputMode="numeric"
            maxLength={2}
            aria-label="Outro aro"
            placeholder="Outro aro"
            className="admin-input h-10 w-28"
            value={outro}
            onChange={(e) => setOutro(e.target.value.replace(/\D/g, ""))}
          />
          <button type="submit" className="admin-btn" disabled={!outroAro || escolher.isPending}>
            Usar
          </button>
        </form>
        <button
          type="button"
          className="admin-btn"
          aria-pressed={semAro}
          disabled={!semTamanho || escolher.isPending}
          onClick={() => {
            if (!semTamanho) return;
            aoSemAro({
              id: semTamanho.id,
              label: semTamanho.label,
              sku: semTamanho.sku,
              produto: peca.produto,
              referencia: peca.referencia ?? null,
              product_id: productId,
              tamanho: null,
            });
          }}
        >
          Sem aro (ajustável)
        </button>
      </div>
      {variacoes.isError ? (
        <p className="text-xs text-danger">Não deu para ler os aros já cadastrados. A escolha do aro continua funcionando.</p>
      ) : null}
      <p className="text-xs text-ledger-muted">
        {escolher.isPending
          ? "Registrando o aro…"
          : `Contorno dourado = aro já cadastrado${maisVendidos.length > 0 ? " · ★ = aros que ela mais vende" : ""}. Aro novo é registrado na hora, com código próprio se precisar.`}
      </p>
    </div>
  );
}
