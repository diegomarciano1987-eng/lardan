import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * 0467 — 2x por dia (8h e 14h de Brasília): busca na SEFAZ (Focus) as notas emitidas contra a Lardan, a partir da data de corte.
 * Só entra na lista para conferência: nada de estoque nem financeiro. O botão Sincronizar continua valendo.
 */
export const Route = createFileRoute("/api/public/compras/sincronizar-notas")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { executarSincronizacao, rpcServidor } = await import("@/lib/compras/sincronizar-notas.server");
          type Sessao = Parameters<typeof executarSincronizacao>[0];
          let ab: Sessao;
          try { ab = await rpcServidor<Sessao>("nfe_sync_abrir_servico"); }
          catch (e) {
            const msg = (e as Error).message;
            if (/em andamento/.test(msg)) return Response.json({ ok: true, pulou: "sincronização em andamento" });
            throw e;
          }
          const r = await executarSincronizacao(ab, null);
          return Response.json({ ok: r.status !== "erro", status: r.status, importados: r.importados, resumos: r.resumos, completadas: r.completadas, manifestadas: r.manifestadas },
            { status: r.status === "erro" ? 500 : 200 });
        } catch (e) {
          console.error("[compras/sincronizar-notas]", (e as Error).message);
          return Response.json({ ok: false, erro: "Falha na sincronização automática." }, { status: 500 });
        }
      },
    },
  },
});
