/**
 * 0430 — Aviso no topo da Captação quando a consulta da Assertiva está falhando: quantas candidatas esperam, desde
 * quando e o motivo. A fila continua tentando sozinha (no máximo a cada 15 min); "Tentar agora" força uma volta.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { captacaoTentarAgora } from "@/lib/captacao/fila.functions";

type Saude = { esperando: number; com_erro: number; desde: string | null; ultimo_erro: string | null; proxima: string | null };

const explicar = (erro: string) =>
  /\(403\)|403/.test(erro)
    ? "A Assertiva está bloqueando o acesso do sistema (erro 403, bloqueio no lado deles). Peça à Assertiva para liberar o acesso da chave de API."
    : /\(401\)|401/.test(erro)
      ? "A Assertiva recusou as chaves (erro 401). Confira as chaves no Lovable."
      : erro;

export function AvisoFilaCaptacao({ podeEditar }: { podeEditar: boolean }) {
  const qc = useQueryClient();
  const tentar = useServerFn(captacaoTentarAgora);
  const q = useQuery({
    queryKey: ["crm", "captacao-fila-saude"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("captacao_fila_saude" as never);
      if (error) throw error;
      return data as unknown as Saude;
    },
    refetchInterval: 60_000,
  });
  const agora = useMutation({
    mutationFn: () => tentar(),
    onSuccess: (r) => {
      if (r.com_erro === 0) toast.success(r.processadas ? `${r.processadas} consulta(s) feita(s).` : "Nada pendente agora.");
      else toast.error(`Ainda falhando: ${explicar(r.erro ?? "")}`);
      void qc.invalidateQueries({ queryKey: ["crm"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const s = q.data;
  if (!s || !s.com_erro) return null;
  const desde = s.desde ? new Date(s.desde).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null;
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
      <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Consulta da Assertiva falhando: {s.com_erro} candidata(s) esperando{desde ? ` (desde ${desde})` : ""}.</p>
        <p className="mt-0.5 text-ledger-muted">
          {explicar(s.ultimo_erro ?? "")} O sistema tenta de novo sozinho a cada 15 minutos; assim que a Assertiva responder, a decisão e o pedido de documentos saem na hora.
        </p>
      </div>
      {podeEditar && (
        <button type="button" disabled={agora.isPending} onClick={() => agora.mutate()} className="admin-btn shrink-0">
          {agora.isPending ? "Tentando…" : "Tentar agora"}
        </button>
      )}
    </div>
  );
}
