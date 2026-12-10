import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * 0520 — todos os dias às 6h30 de Brasília: confere a central de avisos e manda por e-mail as contas a pagar
 * que vencem no dia. Só a rotina agendada chama; a resposta traz apenas contagens.
 */
export const Route = createFileRoute("/api/public/avisos/contas-a-pagar")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { enviarContasPagarDoDia } = await import("@/lib/avisos-central/contas-pagar.server");
          const r = await enviarContasPagarDoDia();
          return Response.json({ ok: true, ...r });
        } catch (e) {
          console.error("[avisos/contas-a-pagar]", (e as Error).message);
          return Response.json({ ok: false, erro: "Falha ao enviar as contas do dia." }, { status: 500 });
        }
      },
    },
  },
});
