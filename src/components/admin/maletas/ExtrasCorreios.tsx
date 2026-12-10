/** 0495 — Peças extras pelos Correios: pré-postagem, etiqueta, rastreio e cancelamento por botões, como a maleta. */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Printer, RefreshCw, Truck, X } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge, formatBRLFromCents, formatDateTime } from "@/components/admin/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { extraCorreiosCancelar, extraCorreiosEnviar, extraCorreiosEtiqueta, extraCorreiosPrevia, extraCorreiosRastrear } from "@/lib/correios/extras.functions";
import type { ExtraCorreios } from "@/lib/maletas";

const SIT: Record<string, { rotulo: string; tom: "success" | "warning" | "danger" | "info" | "neutral" }> = {
  criando: { rotulo: "Criando", tom: "neutral" }, pre_postada: { rotulo: "Etiqueta pronta · falta postar", tom: "warning" },
  postada: { rotulo: "Postada", tom: "info" }, em_transito: { rotulo: "A caminho", tom: "info" }, entregue: { rotulo: "Entregue", tom: "success" },
  erro: { rotulo: "Erro nos Correios", tom: "danger" }, cancelada: { rotulo: "Cancelada", tom: "neutral" },
};
const erro = (e: unknown) => toast.error((e as Error).message, { duration: 12000 });

export function ExtrasCorreios({ movimentoId, envio, podeGerir, onFeito }: { movimentoId: string; envio: ExtraCorreios | null; podeGerir: boolean; onFeito: () => void }) {
  const qc = useQueryClient();
  const previaFn = useServerFn(extraCorreiosPrevia);
  const enviarFn = useServerFn(extraCorreiosEnviar);
  const etiquetaFn = useServerFn(extraCorreiosEtiqueta);
  const rastrearFn = useServerFn(extraCorreiosRastrear);
  const cancelarFn = useServerFn(extraCorreiosCancelar);
  const [aberto, setAberto] = React.useState(false);
  const [cancelando, setCancelando] = React.useState(false);
  const [motivo, setMotivo] = React.useState("");
  const vivo = envio && !["erro", "cancelada"].includes(envio.status) ? envio : null;
  const previa = useQuery({ queryKey: ["extras-correios-previa", movimentoId], enabled: aberto, retry: false, queryFn: () => previaFn({ data: { movimentoId } }) });
  const feito = () => { void qc.invalidateQueries({ queryKey: ["maletas"] }); onFeito(); };

  const enviar = useMutation({
    mutationFn: () => enviarFn({ data: { movimentoId } }),
    onSuccess: (r) => {
      toast.success(`Pré-postagem criada: ${r.codigoObjeto}`);
      if (r.rotulo) window.open(r.rotulo, "_blank", "noopener,noreferrer"); else if (r.aviso) toast.warning(r.aviso);
      setAberto(false); feito();
    },
    onError: (e) => { erro(e); feito(); },
  });
  const etiqueta = useMutation({ mutationFn: () => etiquetaFn({ data: { envioId: vivo!.id } }), onSuccess: (r) => { window.open(r.url, "_blank", "noopener,noreferrer"); }, onError: erro });
  const rastrear = useMutation({
    mutationFn: () => rastrearFn({ data: { envioId: vivo!.id } }),
    onSuccess: (r) => { toast.success(r.erros ? "Os Correios não responderam agora. Tente de novo em instantes." : "Rastreio atualizado."); feito(); }, onError: erro,
  });
  const cancelar = useMutation({
    mutationFn: () => cancelarFn({ data: { envioId: vivo!.id, motivo } }),
    onSuccess: () => { toast.success("Envio cancelado nos Correios."); setCancelando(false); setMotivo(""); feito(); }, onError: erro,
  });

  const p = previa.data;
  return (
    <div data-testid="extras-correios" className="mt-3 rounded-lg border border-line-soft bg-surface-muted px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Truck aria-hidden className="size-4 shrink-0 text-ledger-muted" />
        <span className="text-sm font-semibold text-ledger-text">Correios</span>
        {vivo ? <StatusBadge tone={SIT[vivo.status]?.tom ?? "neutral"}>{SIT[vivo.status]?.rotulo ?? vivo.status}</StatusBadge>
          : envio ? <StatusBadge tone={SIT[envio.status]?.tom ?? "neutral"}>{SIT[envio.status]?.rotulo ?? envio.status}</StatusBadge>
          : <StatusBadge tone="warning">Envio ainda não criado</StatusBadge>}
        {vivo?.codigo_objeto && (
          <a className="font-mono text-sm font-semibold text-primary underline-offset-2 hover:underline" target="_blank" rel="noopener noreferrer"
            href={`https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(vivo.codigo_objeto)}`}>{vivo.codigo_objeto}</a>
        )}
      </div>
      {vivo && (
        <p className="mt-1 text-xs text-ledger-muted">
          {vivo.frete_cents != null ? `Frete ${formatBRLFromCents(vivo.frete_cents)} · ` : ""}
          {vivo.entregue_em ? `Entregue em ${formatDateTime(vivo.entregue_em)}` : vivo.postado_em ? `Postado em ${formatDateTime(vivo.postado_em)}` : `Criado em ${formatDateTime(vivo.criado_em)}`}
          {vivo.ultimo_evento ? ` · ${vivo.ultimo_evento}` : ""}
        </p>
      )}
      {!vivo && envio?.erro && <p className="mt-1 text-xs text-danger">{envio.erro}</p>}
      {podeGerir && (
        <div className="mt-2 flex flex-wrap gap-2">
          {!vivo && <button type="button" className="admin-btn-primary" onClick={() => setAberto(true)}><Truck aria-hidden className="mr-1.5 inline size-4" />Enviar pelos Correios</button>}
          {vivo?.tem_etiqueta && <button type="button" className="admin-btn" disabled={etiqueta.isPending} onClick={() => etiqueta.mutate()}><Printer aria-hidden className="mr-1.5 inline size-4" />Etiqueta</button>}
          {vivo && vivo.status !== "entregue" && vivo.codigo_objeto && <button type="button" className="admin-btn" disabled={rastrear.isPending} onClick={() => rastrear.mutate()}>
            {rastrear.isPending ? <Loader2 aria-hidden className="mr-1.5 inline size-4 animate-spin" /> : <RefreshCw aria-hidden className="mr-1.5 inline size-4" />}Atualizar rastreio</button>}
          {vivo && ["criando", "pre_postada"].includes(vivo.status) && <button type="button" className="admin-btn" onClick={() => setCancelando(true)}><X aria-hidden className="mr-1.5 inline size-4" />Cancelar envio</button>}
        </div>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Enviar peças extras pelos Correios</DialogTitle>
            <DialogDescription>Cria a pré-postagem (PAC) no contrato da Lardan e abre a etiqueta para imprimir. O frete é faturado pelos Correios.</DialogDescription></DialogHeader>
          {previa.isLoading ? <p className="text-sm text-ledger-muted">Conferindo o cadastro…</p>
            : previa.error ? <p className="text-sm text-danger">{(previa.error as Error).message}</p>
            : p && (
              <div className="space-y-3 text-sm">
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
                  <dt className="text-ledger-muted">Para</dt><dd className="font-semibold text-ledger-text">{p.destinatario.nome ?? "—"}</dd>
                  <dt className="text-ledger-muted">Destino</dt><dd>{[p.destinatario.cidade, p.destinatario.uf].filter(Boolean).join(" / ") || "—"} · CEP {p.destinatario.cep || "—"}</dd>
                  <dt className="text-ledger-muted">Peças</dt><dd className="tabular-nums">{p.pecas}</dd>
                  <dt className="text-ledger-muted">Valor declarado</dt><dd className="tabular-nums">{formatBRLFromCents(p.valor_declarado_cents)}</dd>
                </dl>
                {p.pendencias.length > 0 && (
                  <div className="rounded-lg border border-danger/60 px-3 py-2 text-danger" role="alert">
                    <p className="font-semibold">Falta corrigir antes de enviar:</p>
                    <ul className="mt-1 list-disc pl-5">{p.pendencias.map((x) => <li key={x}>{x}</li>)}</ul>
                  </div>
                )}
                {p.debito_vencido_cents > 0 && (
                  <p className="rounded-lg border border-warning/60 px-3 py-2 text-warning" role="status">Atenção: esta consultora tem {formatBRLFromCents(p.debito_vencido_cents)} em débito vencido.</p>
                )}
                {!p.configurado && <p className="text-danger">Os Correios não estão configurados neste ambiente.</p>}
                {p.envio_vivo && <p className="text-warning">Este lote já tem um envio ({p.envio_vivo.codigo_objeto ?? p.envio_vivo.status}).</p>}
              </div>
            )}
          <DialogFooter>
            <button type="button" className="admin-btn" onClick={() => setAberto(false)}>Fechar</button>
            <button type="button" className="admin-btn-primary" disabled={!p || p.pendencias.length > 0 || !p.configurado || !!p.envio_vivo || enviar.isPending} onClick={() => enviar.mutate()}>
              {enviar.isPending && <Loader2 aria-hidden className="mr-2 inline size-4 animate-spin" />}{enviar.isPending ? "Criando nos Correios…" : "Criar envio e etiqueta"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelando} onOpenChange={(o) => { setCancelando(o); if (!o) setMotivo(""); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Cancelar envio pelos Correios</DialogTitle>
            <DialogDescription>Cancela a pré-postagem {vivo?.codigo_objeto ?? ""}. As peças extras continuam na maleta da consultora.</DialogDescription></DialogHeader>
          <label className="text-sm"><span className="mb-1 block text-xs font-semibold text-ledger-muted">Motivo</span>
            <input className="admin-input w-full" autoFocus maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
          <DialogFooter>
            <button type="button" className="admin-btn" onClick={() => setCancelando(false)}>Voltar</button>
            <button type="button" className="admin-btn-primary" disabled={motivo.trim().length < 3 || cancelar.isPending} onClick={() => cancelar.mutate()}>Cancelar envio</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
