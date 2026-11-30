/**
 * 0437 — entrega dos Correios confirmada pela equipe (Daniel, 30/11).
 * Quando a equipe já sabe que a maleta chegou e não quer esperar o rastreio, confirma aqui: a maleta é liberada
 * para a consultora e os 30 dias contam da data informada (com representante, o acerto segue a data da remessa).
 * Tudo acontece em correios_entrega_confirmar (quem cuida das maletas, data e motivo obrigatórios, histórico).
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { toast } from "sonner";
import { PackageCheck, Truck, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, Panel, Skeleton } from "@/components/admin/ui";
import { DateField } from "@/components/premium/DateField";
import { useCodigosPorMaleta } from "@/lib/codigos-consultoras";
import { comCodigo } from "@/lib/busca-maletas";
import { cn } from "@/lib/utils";

const dia = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("pt-BR") : "sem data");
export const A_CAMINHO = ["pre_postada", "postada", "em_transito"];

export function ConfirmarEntrega({ envioId, aoConfirmar }: { envioId: string; aoConfirmar?: () => void }) {
  const qc = useQueryClient();
  const [aberto, setAberto] = React.useState(false);
  const [data, setData] = React.useState<Date | undefined>(() => new Date());
  const [motivo, setMotivo] = React.useState("");
  const [tentou, setTentou] = React.useState(false);
  const falta = !data ? "Escolha a data em que a maleta foi entregue."
    : data.getTime() > Date.now() ? "A data da entrega não pode ser no futuro."
    : motivo.trim().length < 5 ? "Diga como soube da entrega (ex.: a consultora confirmou no WhatsApp)." : null;
  const confirmar = useMutation({
    mutationFn: async () => {
      const { data: r, error } = await supabase.rpc("correios_entrega_confirmar" as never,
        { _envio: envioId, _data: format(data!, "yyyy-MM-dd"), _motivo: motivo.trim() } as never);
      if (error) throw new Error(error.message);
      return r as unknown as { acerto_em: string | null; com_representante: boolean };
    },
    onSuccess: (r) => {
      toast.success(r.com_representante
        ? "Entrega confirmada. Maleta com representante: o acerto segue a data da remessa."
        : `Entrega confirmada. Os 30 dias já contam: acerto em ${dia(r.acerto_em)}.`);
      setAberto(false); setMotivo(""); setTentou(false);
      void qc.invalidateQueries({ queryKey: ["correios-painel"] });
      void qc.invalidateQueries({ queryKey: ["remessas"] });
      aoConfirmar?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não deu para confirmar a entrega."),
  });

  if (!aberto) {
    return (
      <button type="button" className="admin-btn h-9 px-3 text-xs" onClick={() => setAberto(true)}
        title="A maleta já chegou e o rastreio ainda não mostrou: confirme para os 30 dias começarem a contar.">
        <PackageCheck aria-hidden className="size-4" /> Confirmar entrega
      </button>
    );
  }
  return (
    <div className="w-full space-y-3 rounded-xl bg-surface-muted p-4 text-left text-sm">
      <p className="font-semibold">Confirmar que a maleta foi entregue</p>
      <p className="text-xs text-ledger-muted">Use quando você já sabe que ela chegou e o rastreio dos Correios ainda não mostrou. A maleta é liberada para a consultora e os 30 dias de venda contam da data abaixo.</p>
      <div className="grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
        <label className="grid gap-1"><span className="ledger-eyebrow">Data da entrega</span>
          <DateField value={data} onChange={setData} toYear={new Date().getFullYear()} /></label>
        <label className="grid gap-1"><span className="ledger-eyebrow">Como soube da entrega</span>
          <input className="admin-input" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300}
            placeholder="Ex.: a consultora confirmou no WhatsApp" /></label>
      </div>
      {tentou && falta && <p role="alert" className="text-xs text-destructive">{falta}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="admin-btn admin-btn-primary" disabled={confirmar.isPending}
          onClick={() => { setTentou(true); if (!falta) confirmar.mutate(); }}>
          {confirmar.isPending ? "Confirmando…" : "Confirmar entrega e começar os 30 dias"}
        </button>
        <button type="button" className="admin-btn" disabled={confirmar.isPending} onClick={() => { setAberto(false); setTentou(false); }}>Voltar</button>
      </div>
    </div>
  );
}

type EnvioPainel = {
  id: string; cycle_id: string; kit: string; consultora: string | null; direcao: string; status: string; codigo_objeto: string | null;
  postado_em: string | null; previsto_entrega: string | null; ultimo_evento: string | null; created_at: string; pode_confirmar?: boolean;
};
const SITUACAO: Record<string, string> = { pre_postada: "Etiqueta emitida", postada: "Postada", em_transito: "Em trânsito" };

/** Remessas › "Correios a caminho": maletas enviadas que ainda não constam como entregues, com "Confirmar entrega". */
export function CorreiosACaminho() {
  const [aberto, setAberto] = React.useState(false);
  const q = useQuery({
    queryKey: ["correios-painel", "a-caminho"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("correios_painel" as never, {} as never);
      if (error) throw new Error(error.message);
      return ((data as unknown as { envios: EnvioPainel[] }).envios ?? [])
        .filter((e) => e.direcao === "ida" && !!e.codigo_objeto && A_CAMINHO.includes(e.status));
    },
    retry: false, staleTime: 60_000,
  });
  const itens = q.data ?? [];
  const codigos = useCodigosPorMaleta(itens.map((e) => e.cycle_id));
  if (q.error && !aberto) return null;   // sem permissão para ver os envios
  if (!aberto) {
    return (
      <button type="button" className="admin-btn inline-flex items-center gap-1.5" onClick={() => setAberto(true)}
        title="Maletas enviadas pelos Correios que ainda não constam como entregues.">
        <Truck aria-hidden className="size-4" /> Correios a caminho
        {q.isSuccess && <span className={cn("rounded-full px-1.5 text-[0.6875rem] font-bold", itens.length ? "bg-bronze text-white" : "bg-surface-muted text-ledger-muted")}>{itens.length}</span>}
      </button>
    );
  }
  return (
    <Panel title={`Correios a caminho · ${itens.length} ${itens.length === 1 ? "maleta" : "maletas"}`} className="w-full"
      action={<button type="button" className="admin-btn inline-flex items-center gap-1.5" onClick={() => setAberto(false)}><X aria-hidden className="size-4" /> Fechar</button>}>
      <p className="mb-4 text-xs text-ledger-muted">
        O rastreio confere os Correios sozinho às 6h (todos os objetos), 8h e 15h. Quando a entrega aparece, a maleta é liberada e os 30 dias começam.
        Se você já sabe que chegou, confirme aqui para começar a contar agora.
      </p>
      {q.isLoading ? <Skeleton className="h-24 w-full" />
        : q.error ? <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
        : itens.length === 0 ? <EmptyState title="Nenhuma maleta a caminho" description="Todas as maletas enviadas pelos Correios já constam como entregues." />
        : (
          <ul className="divide-y divide-line-soft">
            {itens.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">
                    <Link to="/admin/maletas/$id" params={{ id: e.cycle_id }} className="admin-link">{e.kit}</Link>
                    {" · "}{e.consultora ? comCodigo(e.consultora, codigos.data?.get(e.cycle_id)) : "sem consultora"}
                  </p>
                  <p className="text-xs text-ledger-muted">
                    <span className="font-mono">{e.codigo_objeto}</span> · {SITUACAO[e.status] ?? e.status}
                    {e.postado_em ? ` · postada ${dia(e.postado_em)}` : ` · etiqueta de ${dia(e.created_at)}`}
                    {e.ultimo_evento ? ` · ${e.ultimo_evento}` : ""}
                  </p>
                </div>
                {e.pode_confirmar && <ConfirmarEntrega envioId={e.id} />}
              </li>
            ))}
          </ul>
        )}
    </Panel>
  );
}
