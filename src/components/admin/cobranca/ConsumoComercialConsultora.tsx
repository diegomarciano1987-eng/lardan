/** 0492 — Cockpit da consultora › Consumo comercial: tudo o que ela recebeu de sacolas, embalagens e brindes. Só leitura, sem cobrança. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { consumoComercial } from "@/lib/estoque-comercial";

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function useConsumoComercial(partyId: string) {
  return useQuery({ queryKey: ["estoque-comercial", "consumo", partyId], queryFn: () => consumoComercial(partyId) });
}

export function ConsumoComercialConsultora({ partyId }: { partyId: string }) {
  const q = useConsumoComercial(partyId);
  if (q.isLoading) return <p className="p-5 text-sm text-muted-foreground">Carregando o consumo comercial…</p>;
  if (q.error || !q.data) return <p className="rounded-xl border border-dashed p-8 text-center text-sm text-destructive">Não foi possível carregar o consumo comercial: {(q.error as Error | null)?.message ?? "sem resposta"}</p>;
  const d = q.data;
  if (d.linhas.length === 0) return <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nenhuma sacola, embalagem ou brinde registrado para esta consultora.</p>;
  return (
    <div className="space-y-4" data-testid="consumo-comercial">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Itens recebidos</p><p className="mt-1 font-mono text-lg tabular-nums">{d.total_itens}</p></div>
        {d.ve_custo && d.total_custo_cents != null && (
          <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Custo para a Lardan</p><p className="mt-1 font-mono text-lg tabular-nums">{brl(d.total_custo_cents)}</p></div>
        )}
        {d.por_item.slice(0, d.ve_custo ? 2 : 3).map((i) => (
          <div key={i.codigo} className="rounded-xl border border-border bg-card p-4"><p className="truncate text-xs text-muted-foreground">{i.item}</p><p className="mt-1 font-mono text-lg tabular-nums">{i.quantidade} {i.unidade}</p></div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Controle interno: estes itens não são cobrados da consultora.</p>
      <div className="overflow-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground"><tr>
            {["Data", "Item", "Quantidade", "Maleta", ...(d.ve_custo ? ["Custo"] : []), "Quem registrou", "Observação"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
          </tr></thead>
          <tbody>
            {d.linhas.map((l) => (
              <tr key={l.id} className={`border-t border-border ${l.estornado ? "text-muted-foreground line-through" : ""}`}>
                <td className="px-4 py-3 whitespace-nowrap">{dataHora(l.created_at)}</td>
                <td className="px-4 py-3"><span className="font-mono text-xs text-muted-foreground">{l.codigo}</span> · {l.item}</td>
                <td className="px-4 py-3 font-semibold tabular-nums">{l.quantidade} {l.unidade}</td>
                <td className="px-4 py-3">{l.cycle_id ? <Link to="/admin/maletas/$id" params={{ id: l.cycle_id }} className="font-semibold text-primary underline-offset-2 hover:underline">{l.maleta ?? "Maleta"}</Link> : "—"}{l.remessa != null ? ` · Remessa ${l.remessa}` : ""}</td>
                {d.ve_custo && <td className="px-4 py-3 tabular-nums">{l.custo_cents ? brl(l.custo_cents) : "—"}</td>}
                <td className="px-4 py-3">{l.autor ?? "—"}</td>
                <td className="px-4 py-3">{l.estornado ? "Estornado" : l.observacao ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
