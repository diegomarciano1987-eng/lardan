/**
 * 0492 — Itens comerciais da maleta (sacolas, embalagens, brindes): a equipe adiciona depois da montagem,
 * em maleta direta ou de remessa. Sai do Estoque comercial e aparece no "Consumo comercial" da consultora. Sem cobrança.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Loader2, Minus, Plus, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { Panel, StatusBadge, formatBRLFromCents, formatDateTime } from "@/components/admin/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { chaveIdempotencia } from "@/lib/maletas";
import { comercialAdicionarNaMaleta, comercialDaMaleta, comercialEstornarDaMaleta } from "@/lib/estoque-comercial";

export function ComercialMaleta({ cycleId }: { cycleId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["estoque-comercial", "maleta", cycleId], queryFn: () => comercialDaMaleta(cycleId) });
  const [qtds, setQtds] = React.useState<Record<string, number>>({});
  const [obs, setObs] = React.useState("");
  const [estornar, setEstornar] = React.useState<{ id: string; rotulo: string } | null>(null);
  const [motivo, setMotivo] = React.useState("");
  const chave = React.useRef(chaveIdempotencia());
  const atualizar = () => { void qc.invalidateQueries({ queryKey: ["estoque-comercial"] }); void qc.invalidateQueries({ queryKey: ["maletas"] }); };

  const escolhidos = Object.entries(qtds).filter(([, n]) => n > 0);
  const total = escolhidos.reduce((s, [, n]) => s + n, 0);
  const gravar = useMutation({
    mutationFn: () => comercialAdicionarNaMaleta(cycleId, escolhidos.map(([item_id, quantidade]) => ({ item_id, quantidade })), obs, chave.current),
    onSuccess: (r) => {
      toast.success(r.repetida ? "Este envio já estava gravado." : `${r.quantidade} item(ns) comercial(is) registrados nesta maleta.`);
      chave.current = chaveIdempotencia(); setQtds({}); setObs(""); atualizar();
    },
    onError: (e) => { chave.current = chaveIdempotencia(); toast.error(`Nada foi gravado: ${(e as Error).message}`, { duration: 10000 }); },
  });
  const desfazer = useMutation({
    mutationFn: () => comercialEstornarDaMaleta(estornar!.id, motivo),
    onSuccess: () => { toast.success("Envio estornado. O item voltou para o estoque comercial."); setEstornar(null); setMotivo(""); atualizar(); },
    onError: (e) => toast.error((e as Error).message, { duration: 10000 }),
  });

  if (q.error || !q.data) return null;
  const d = q.data;
  const vivos = d.enviados.filter((e) => !e.estornado);
  if (!d.pode_adicionar && d.enviados.length === 0) return null;
  const mudar = (id: string, n: number, max: number) => setQtds((s) => ({ ...s, [id]: Math.max(0, Math.min(max, n)) }));

  return (
    <Panel title="Itens comerciais (sacolas, embalagens e brindes)" action={<Link to="/admin/estoque/comercial" className="text-xs font-semibold text-primary underline-offset-2 hover:underline">Ver estoque comercial</Link>}>
      <div data-testid="comercial-maleta" className="space-y-4">
        {vivos.length === 0 && d.enviados.length === 0 ? (
          <p className="text-sm text-ledger-muted">Nenhum item comercial foi registrado nesta maleta.</p>
        ) : (
          <ul className="space-y-2">
            {d.enviados.map((e) => (
              <li key={e.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line-soft px-3 py-2 text-sm ${e.estornado ? "opacity-60" : ""}`}>
                <Gift aria-hidden className="size-4 shrink-0 text-ledger-muted" />
                <span className="min-w-0 flex-1"><strong className="tabular-nums">{e.quantidade} {e.unidade}</strong> · {e.item}
                  <span className="block text-xs text-ledger-muted">{formatDateTime(e.created_at)}{e.autor ? ` · ${e.autor}` : ""}{e.observacao ? ` · ${e.observacao}` : ""}</span></span>
                {d.ve_custo && e.custo_cents != null && e.custo_cents > 0 && <span className="text-xs tabular-nums text-ledger-muted">{formatBRLFromCents(e.custo_cents)}</span>}
                {e.estornado ? <StatusBadge tone="neutral">Estornado</StatusBadge>
                  : d.pode_adicionar && <button type="button" className="admin-btn" onClick={() => setEstornar({ id: e.id, rotulo: `${e.quantidade} ${e.unidade} · ${e.item}` })}><Undo2 aria-hidden className="mr-1.5 inline size-4" />Estornar</button>}
              </li>
            ))}
          </ul>
        )}

        {d.pode_adicionar && (
          <div className="space-y-3 rounded-xl border border-line-soft p-4">
            <p className="text-sm font-semibold text-ledger-text">Adicionar a esta maleta</p>
            {d.disponiveis.length === 0 ? (
              <p className="text-sm text-ledger-muted">Nenhum item cadastrado no estoque comercial. <Link to="/admin/estoque/comercial" className="font-semibold text-primary underline-offset-2 hover:underline">Cadastrar e dar entrada</Link></p>
            ) : (
              <ul className="space-y-2">
                {d.disponiveis.map((i) => {
                  const n = qtds[i.id] ?? 0;
                  return (
                    <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
                      <span className="min-w-0"><span className="block truncate font-medium text-ledger-text">{i.nome}</span>
                        <span className={`text-xs ${i.saldo === 0 ? "text-danger" : "text-ledger-muted"}`}>{i.saldo === 0 ? "Sem saldo — dê entrada no Estoque comercial" : `${i.saldo} ${i.unidade} em estoque`}</span></span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <button type="button" className="admin-btn" aria-label={`Tirar um de ${i.nome}`} disabled={n === 0} onClick={() => mudar(i.id, n - 1, i.saldo)}><Minus aria-hidden className="size-4" /></button>
                        <input type="number" min={0} max={i.saldo} aria-label={`Quantidade de ${i.nome}`} className="admin-input w-16 text-center tabular-nums" disabled={i.saldo === 0}
                          value={n === 0 ? "" : n} placeholder="0" onChange={(e) => mudar(i.id, Math.floor(Number(e.target.value) || 0), i.saldo)} />
                        <button type="button" className="admin-btn" aria-label={`Pôr mais um de ${i.nome}`} disabled={n >= i.saldo} onClick={() => mudar(i.id, n + 1, i.saldo)}><Plus aria-hidden className="size-4" /></button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {d.disponiveis.length > 0 && (
              <>
                <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-ledger-muted">Observação</span>
                  <input className="admin-input w-full" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
                <button type="button" className="admin-btn-primary w-full justify-center" disabled={total === 0 || gravar.isPending} onClick={() => gravar.mutate()}>
                  {gravar.isPending && <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" />}{gravar.isPending ? "Gravando…" : `Registrar na maleta${total ? ` (${total})` : ""}`}
                </button>
                <p className="text-xs text-ledger-muted">Sai do estoque comercial na hora e aparece no Consumo comercial da consultora. Não gera cobrança.</p>
              </>
            )}
          </div>
        )}
      </div>

      <Dialog open={!!estornar} onOpenChange={(o) => { if (!o) { setEstornar(null); setMotivo(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Estornar envio</DialogTitle>
            <DialogDescription>{estornar?.rotulo} volta para o estoque comercial. O registro continua no histórico, marcado como estornado.</DialogDescription></DialogHeader>
          <label className="text-sm"><span className="mb-1 block text-xs font-semibold text-ledger-muted">Motivo</span>
            <input className="admin-input w-full" autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
          <DialogFooter>
            <button type="button" className="admin-btn" onClick={() => { setEstornar(null); setMotivo(""); }}>Cancelar</button>
            <button type="button" className="admin-btn-primary" disabled={motivo.trim().length < 5 || desfazer.isPending} onClick={() => desfazer.mutate()}>Estornar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
