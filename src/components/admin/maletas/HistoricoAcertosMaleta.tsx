/**
 * 0531 (Daniel, 11/12/2026): histórico de acertos por maleta na ficha da consultora.
 * Substitui o botão "ACERTOS desta consultora": cada maleta é uma linha; clicar abre o acerto dela.
 * Só leitura aqui; a tela do acerto continua com as mesmas travas de sempre.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { ErrorState, Panel, Skeleton, formatBRLFromCents } from "@/components/admin/ui";
import { SITUACAO_ACERTO, consultoraAcertosHistorico, type AcertoMaleta } from "@/lib/acertos";
import { AcertoTela } from "@/components/acertos/AcertoTela";

const dataBr = (v?: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "—");
const dinheiro = (v: number | null) => (v == null ? "—" : formatBRLFromCents(v));
const ROTULO: Record<AcertoMaleta["situacao"], string> = { ...SITUACAO_ACERTO, sem_acerto: "Sem acerto registrado" };
const COR: Record<AcertoMaleta["situacao"], string> = {
  a_fazer: "text-ledger-muted", lancando: "text-asaas", conferido: "text-ledger-text", a_receber: "text-warning",
  a_conferir: "text-ledger-text", pendencia: "text-danger", encerrado: "text-success", sem_acerto: "text-ledger-muted",
};

export function HistoricoAcertosMaleta({ partyId }: { partyId: string }) {
  const [aberto, setAberto] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ["acertos", "historico-consultora", partyId], queryFn: () => consultoraAcertosHistorico(partyId) });
  const lista = q.data ?? [];

  return (
    <Panel title="Histórico de acertos por maleta" flush>
      <div data-testid="historico-acertos-maleta">
        {q.isLoading ? (
          <div className="px-6 py-4"><Skeleton className="h-16 w-full" /></div>
        ) : q.isError ? (
          <div className="px-6 py-4"><ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} /></div>
        ) : lista.length === 0 ? (
          <p className="px-6 py-4 text-sm text-ledger-muted">Nenhuma maleta do Lardan para este cadastro, então ainda não há acerto.</p>
        ) : (
          <>
            <p className="px-6 pt-4 text-sm text-ledger-muted">Clique na maleta para ver o acerto dela: peças que voltaram, vendidas, comissão e pagamentos.</p>
            <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">
              {lista.map((m) => {
                const abre = m.situacao !== "sem_acerto";
                const corpo = (
                  <>
                    <div className="min-w-0">
                      <strong className="block font-semibold text-ledger-text">
                        {m.maleta}{m.ciclo && m.ciclo > 1 ? ` · ciclo ${m.ciclo}` : ""}{m.remessa ? ` · remessa ${m.remessa}` : ""}
                      </strong>
                      <span className="mt-0.5 block text-xs text-ledger-muted">
                        Saída {dataBr(m.saida)} · acerto {dataBr(m.acerto_em)} · {m.pecas ?? "—"} peças · {dinheiro(m.valor_cents)}
                      </span>
                    </div>
                    <dl className="grid grid-cols-3 gap-x-5 text-right text-xs">
                      <div><dt className="text-ledger-muted">Vendido</dt><dd className="font-semibold tabular-nums text-ledger-text">{dinheiro(m.vendido_cents)}</dd></div>
                      <div><dt className="text-ledger-muted">A pagar</dt><dd className="font-semibold tabular-nums text-ledger-text">{dinheiro(m.valor_pagar_cents)}</dd></div>
                      <div><dt className="text-ledger-muted">Em aberto</dt><dd className={`font-semibold tabular-nums ${m.saldo_cents && m.saldo_cents > 0 ? "text-warning" : "text-ledger-text"}`}>{dinheiro(m.saldo_cents)}</dd></div>
                    </dl>
                    <span className={`inline-flex items-center justify-end gap-1 text-xs font-semibold ${COR[m.situacao]}`}>
                      {ROTULO[m.situacao]}{abre && <ChevronRight aria-hidden className="size-4" />}
                    </span>
                  </>
                );
                const grade = "grid w-full items-center gap-3 px-6 py-3 text-left text-sm md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,0.8fr)]";
                return (
                  <li key={m.cycle_id}>
                    {abre ? (
                      <button type="button" data-testid="acerto-da-maleta" onClick={() => setAberto(m.cycle_id)}
                        className={`${grade} cursor-pointer transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring`}>
                        {corpo}
                      </button>
                    ) : (
                      <div className={grade}>{corpo}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      <AcertoTela cycle={aberto} onClose={() => setAberto(null)} />
    </Panel>
  );
}
