/**
 * 0435 — Remessas › "Captação aprovadas": consultoras novas (contrato assinado e destino escolhido) esperando a 1ª maleta.
 * Serve para medir e cobrar: com quem está (Comercial Interno, Correios, representante) e há quanto tempo espera.
 * A maleta é aberta pelos botões de sempre (Nova maleta / dentro da remessa): aqui só se acompanha.
 */
import * as React from "react";
import { formatarTelefone } from '@/lib/br/canonico';
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Building2, Sparkles, Truck, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, Panel, Skeleton } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

type Modo = "interno" | "correios" | "representante";
type Item = {
  lead_id: string; party_id: string | null; nome: string; code: string | null; cpf: string | null; cidade: string | null; uf: string | null;
  telefone: string | null; praca: string | null; modo: Modo; representante: string | null; definido_em: string | null; contrato_assinado_em: string | null; liberada: boolean; desde: string;
};
type Painel = { itens: Item[]; media_horas: number | null; agora: string };

async function buscar(): Promise<Painel> {
  const { data, error } = await supabase.rpc("captacao_montagem_painel" as never);
  if (error) throw new Error(error.message.includes("sem_permissao") ? "Sem permissão para ver a captação." : error.message);
  return data as unknown as Painel;
}

const MODOS: { modo: Modo; rotulo: string; Icone: typeof Truck }[] = [
  { modo: "interno", rotulo: "Comercial Interno", Icone: Building2 },
  { modo: "correios", rotulo: "Correios", Icone: Truck },
  { modo: "representante", rotulo: "Representante", Icone: UserRound },
];

export function espera(desde: string, agora: string) {
  const h = Math.max(0, (new Date(agora).getTime() - new Date(desde).getTime()) / 3_600_000);
  if (h < 1) return { texto: "menos de 1 h", horas: h };
  if (h < 48) return { texto: `${Math.floor(h)} h`, horas: h };
  return { texto: `${Math.floor(h / 24)} dias`, horas: h };
}

export function CaptacaoAprovadas({ aoMontar }: { aoMontar?: ((item: Item) => void) | undefined }) {
  const [aberto, setAberto] = React.useState(false);
  const [filtro, setFiltro] = React.useState<Modo | "todas">("todas");
  const q = useQuery({ queryKey: ["captacao-montagem"], queryFn: buscar, staleTime: 60_000, refetchInterval: 120_000 });
  const itens = q.data?.itens ?? [];
  const agora = q.data?.agora ?? new Date().toISOString();

  if (!aberto) {
    return (
      <button type="button" className="admin-btn inline-flex items-center gap-1.5" onClick={() => setAberto(true)}
        title="Consultoras novas da captação, com contrato assinado, esperando a primeira maleta.">
        <Sparkles aria-hidden className="size-4" /> Captação aprovadas
        {q.isSuccess && <span className={cn("rounded-full px-1.5 text-[0.6875rem] font-bold", itens.length ? "bg-bronze text-white" : "bg-surface-muted text-ledger-muted")}>{itens.length}</span>}
      </button>
    );
  }

  const visiveis = itens.filter((i) => filtro === "todas" || i.modo === filtro);
  const maisAntiga = itens[0] ? espera(itens[0].desde, agora).texto : "sem dados";
  return (
    <Panel title={`Captação aprovadas · ${itens.length} esperando maleta`} className="w-full" flush
      action={<button type="button" className="admin-btn inline-flex items-center gap-1.5" onClick={() => setAberto(false)}><X aria-hidden className="size-4" /> Fechar</button>}>
      {q.isLoading ? <div className="p-5"><Skeleton className="h-40 w-full" /></div>
        : q.error ? <div className="p-5"><ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} /></div>
        : (
          <>
            <div className="grid gap-3 border-b border-line px-5 py-4 sm:grid-cols-2 lg:grid-cols-5">
              <button type="button" onClick={() => setFiltro("todas")} className={cn("rounded-lg border px-3 py-2 text-left", filtro === "todas" ? "border-bronze bg-champagne-soft" : "border-line")}>
                <span className="ledger-eyebrow">Esperando maleta</span>
                <span className="block text-xl font-semibold text-ledger-text">{itens.length}</span>
              </button>
              {MODOS.map(({ modo, rotulo, Icone }) => (
                <button key={modo} type="button" onClick={() => setFiltro(modo)} className={cn("rounded-lg border px-3 py-2 text-left", filtro === modo ? "border-bronze bg-champagne-soft" : "border-line")}>
                  <span className="ledger-eyebrow inline-flex items-center gap-1"><Icone aria-hidden className="size-3.5" /> {rotulo}</span>
                  <span className="block text-xl font-semibold text-ledger-text">{itens.filter((i) => i.modo === modo).length}</span>
                </button>
              ))}
              <div className="rounded-lg border border-line px-3 py-2">
                <span className="ledger-eyebrow">Espera mais longa</span>
                <span className="block text-xl font-semibold text-ledger-text">{maisAntiga}</span>
                <span className="block text-[0.6875rem] text-ledger-muted">
                  {q.data?.media_horas == null ? "Média até a 1ª maleta: sem dados ainda" : `Média até a 1ª maleta (90 dias): ${q.data.media_horas} h`}
                </span>
              </div>
            </div>
            {visiveis.length === 0 ? (
              <div className="px-5"><EmptyState title="Nenhuma consultora nova esperando maleta aqui." description="Elas entram quando assinam o contrato e a Captação escolhe quem cuida da maleta." /></div>
            ) : (
              <ul className="divide-y divide-line-soft">
                {visiveis.map((i) => {
                  const e = espera(i.desde, agora);
                  const M = MODOS.find((m) => m.modo === i.modo);
                  if (!M) return null;
                  return (
                    <li key={i.lead_id} className="grid gap-2 px-5 py-3 lg:grid-cols-[1.6fr_1.2fr_0.8fr_auto] lg:items-center">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <p className="font-semibold text-ledger-text">{i.code ? `[Cód. ${i.code}] ` : ""}{i.nome}</p>
                          <span data-testid="telefone-captacao" className="whitespace-nowrap text-sm text-ledger-text">{i.telefone ? formatarTelefone(i.telefone) : 'Telefone não informado'}</span>
                        </div>
                        <p className="text-xs text-ledger-muted">{[i.cidade && `${i.cidade}/${i.uf ?? ""}`, i.praca && `praça ${i.praca}`, i.cpf].filter(Boolean).join(" · ")}</p>
                      </div>
                      <p className="inline-flex items-center gap-1.5 text-sm"><M.Icone aria-hidden className="size-4" /> {i.modo === "representante" ? i.representante ?? "Representante" : M.rotulo}</p>
                      <p className={cn("text-sm font-semibold", e.horas >= 72 ? "text-danger" : e.horas >= 24 ? "text-warning" : "text-ledger-text")} title="Tempo desde o contrato assinado e a escolha de quem cuida da maleta.">
                        Esperando há {e.texto}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                        {!i.contrato_assinado_em && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-warning" title="Encaminhada antes de assinar o contrato.">Sem contrato assinado</span>}
                        {!i.liberada ? (
                          <span className="text-xs text-ledger-muted" title="O cadastro de consultora dela ainda não foi criado (falta a conferência dos documentos).">Ainda não aparece na montagem</span>
                        ) : aoMontar && i.modo !== "representante" ? (
                          <button type="button" className="admin-btn admin-btn-primary" onClick={() => aoMontar(i)}>Montar maleta</button>
                        ) : (
                          <Link to="/admin/candidaturas/$id" params={{ id: i.lead_id }} className="admin-btn">Ver ficha</Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
    </Panel>
  );
}
