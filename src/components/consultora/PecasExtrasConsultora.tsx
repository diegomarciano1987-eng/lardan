/** 0495 — App da consultora: peças extras (chegaram depois da primeira leva), em bloco separado, com a forma de entrega e o rastreio. */
import { useQuery } from "@tanstack/react-query";
import { PackagePlus, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface ExtraDaConsultora {
  id: string; cycle_id: string; maleta: string; quando: string; via: "representante" | "retirada" | "correios" | "extra" | "remarcada" | null;
  correios: { status: string; codigo_objeto: string | null; previsto_entrega: string | null; postado_em: string | null; entregue_em: string | null; ultimo_evento: string | null } | null;
  itens: { variant_id: string; quantidade: number; produto: string; variante: string | null; referencia: string | null; preco_cents: number | null }[];
}
const VIA: Record<string, string> = { representante: "Entregue pelo representante", retirada: "Você retirou na Lardan", correios: "Enviadas pelos Correios", extra: "Colocadas na sua maleta pela Lardan", remarcada: "Remarcadas: ficaram com você no acerto anterior" };
const SIT: Record<string, string> = { pre_postada: "Pacote sendo preparado", postada: "Postado nos Correios", em_transito: "A caminho", entregue: "Entregue" };
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

export function PecasExtrasConsultora({ cycleIds }: { cycleIds: string[] }) {
  const q = useQuery({
    queryKey: ["consultora", "pecas-extras"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("consultora_pecas_extras" as never);
      if (error) throw error;
      return (data ?? []) as ExtraDaConsultora[];
    },
    staleTime: 60_000,
  });
  const extras = (q.data ?? []).filter((e) => cycleIds.includes(e.cycle_id));
  if (extras.length === 0) return null;
  const total = extras.reduce((s, e) => s + e.itens.reduce((t, i) => t + i.quantidade, 0), 0);
  return (
    <section data-testid="pecas-extras-consultora" className="rounded-2xl border border-border bg-card p-5">
      <p className="flex items-center gap-2 font-semibold"><PackagePlus aria-hidden className="size-5 shrink-0" />Peças extras <span className="font-normal text-muted-foreground">· {total} {total === 1 ? "peça" : "peças"}</span></p>
      <p className="mt-1 text-sm text-muted-foreground">Chegaram depois da primeira leva da sua maleta. Já contam nas suas peças e no seu acerto.</p>
      <div className="mt-4 space-y-4">
        {extras.map((e) => (
          <div key={e.id} className="rounded-xl border border-border p-4">
            <p className="text-sm font-semibold">{e.via ? VIA[e.via] : "Peças extras"} <span className="font-normal text-muted-foreground">· {dia(e.quando)}</span></p>
            {e.via === "correios" && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                <Truck aria-hidden className="size-4 shrink-0" />
                {e.correios ? (
                  <>
                    <span className="font-medium text-foreground">{SIT[e.correios.status] ?? "A caminho"}</span>
                    {e.correios.codigo_objeto && (
                      <a className="font-mono font-semibold text-primary underline underline-offset-2" target="_blank" rel="noopener noreferrer"
                        href={`https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(e.correios.codigo_objeto)}`}>{e.correios.codigo_objeto}</a>
                    )}
                    {e.correios.ultimo_evento && <span className="basis-full">{e.correios.ultimo_evento}</span>}
                  </>
                ) : <span>A Lardan ainda está preparando o envio.</span>}
              </p>
            )}
            <ul className="mt-3 space-y-2">
              {e.itens.map((i) => (
                <li key={i.variant_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 text-[0.98rem]">
                  <span className="min-w-0"><span className="font-mono text-sm text-muted-foreground">{i.referencia ?? "Sem referência"}</span> · {i.produto}{i.variante && i.variante !== "Padrão" ? ` · ${i.variante}` : ""}</span>
                  <span className="shrink-0 tabular-nums">{i.quantidade} un{i.preco_cents ? ` · ${brl(i.preco_cents)}` : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** 0502 — peças remarcadas que ainda aguardam a próxima maleta (as que já entraram aparecem no bloco de peças extras). */
export function RemarcadasConsultora() {
  const q = useQuery({
    queryKey: ["consultora", "remarcadas"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("consultora_remarcadas" as never);
      if (error) throw error;
      return (data ?? []) as { id: string; variant_id: string; produto: string; variante: string | null; referencia: string | null; quantidade: number; preco_cents: number; status: string; maleta_origem: string }[];
    },
    staleTime: 60_000,
  });
  const aguardando = (q.data ?? []).filter((r) => r.status === "aguardando_maleta");
  if (aguardando.length === 0) return null;
  const total = aguardando.reduce((s, r) => s + r.quantidade, 0);
  return (
    <section data-testid="remarcadas-consultora" className="rounded-2xl border border-border bg-card p-5">
      <p className="flex items-center gap-2 font-semibold"><PackagePlus aria-hidden className="size-5 shrink-0" />Peças remarcadas <span className="font-normal text-muted-foreground">· {total} {total === 1 ? "peça" : "peças"}</span></p>
      <p className="mt-1 text-sm text-muted-foreground">Ficaram com você no último acerto. Entram na sua próxima maleta assim que ela ficar pronta.</p>
      <ul className="mt-3 space-y-2">
        {aguardando.map((r) => (
          <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 text-[0.98rem]">
            <span className="min-w-0"><span className="font-mono text-sm text-muted-foreground">{r.referencia ?? "Sem referência"}</span> · {r.produto}{r.variante && r.variante !== "Padrão" ? ` · ${r.variante}` : ""}
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">Remarcada</span></span>
            <span className="shrink-0 tabular-nums">{r.quantidade} un · {brl(r.preco_cents)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
