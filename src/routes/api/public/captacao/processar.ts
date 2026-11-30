import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** 0395 — A cada minuto: consulta o crédito e decide as candidaturas que terminaram o teste (até 10 por vez). */
export const Route = createFileRoute("/api/public/captacao/processar")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { processarFila } = await import("@/lib/captacao/processar.server");
          const credito = await processarFila(10);
          // 0435: conferência dos documentos + contrato (uma por minuto); uma falha aqui não afeta a decisão de crédito.
          let esteira: unknown = null;
          try {
            const { processarEsteira } = await import("@/lib/captacao/esteira.server");
            esteira = await processarEsteira(1);
          } catch (e) {
            console.error("[captacao] esteira:", (e as Error).message.slice(0, 200));
          }
          return Response.json({ ok: true, ...credito, documentos: esteira });
        } catch (e) {
          return Response.json({ ok: false, erro: (e as Error).message }, { status: 500 });
        }
      },
    },
  },
});
