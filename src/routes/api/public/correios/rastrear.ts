import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * 2x por dia (8h e 15h de Brasília): rastreio de maletas e trocas; entrega confirmada sozinha pelos eventos dos Correios.
 * 0437: 1x por dia (6h) vem com { completa: true } e consulta todos os objetos a caminho, sem intervalo nem teto.
 */
export const Route = createFileRoute("/api/public/correios/rastrear")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { atualizarRastros } = await import("@/lib/correios/correios.functions");
          const { atualizarRastrosTrocas } = await import("@/lib/correios/troca.functions");
          const corpo = (await request.json().catch(() => null)) as { completa?: boolean } | null;
          const completa = corpo?.completa === true;
          const maletas = await atualizarRastros(undefined, completa);
          const { atualizarRastrosExtras } = await import("@/lib/correios/extras.functions");
          return Response.json({ ok: true, completa, maletas, trocas: await atualizarRastrosTrocas(), extras: await atualizarRastrosExtras() });
        } catch (e) {
          return Response.json({ ok: false, erro: (e as Error).message }, { status: 500 });
        }
      },
    },
  },
});
