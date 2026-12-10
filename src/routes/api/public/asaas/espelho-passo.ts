import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * 0498 — a cada minuto: anda um pedaço da sincronização do dia com o Asaas (poucas páginas por vez)
 * e traz o que falta para a cobrança aparecer na ficha da pessoa (cliente do Asaas ainda não espelhada,
 * cobrança de aviso que ficou preso). Só leitura no Asaas; nada é cobrado, cancelado ou baixado aqui.
 */
export const Route = createFileRoute("/api/public/asaas/espelho-passo")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const limpo = (e: unknown) => (e as Error).message.replace(/\$aact_[A-Za-z0-9_]+/g, "[oculto]").slice(0, 200);
        try {
          const { avancarSyncAsaas, resolverFaltasEspelho } = await import("@/lib/asaas/espelho.server");
          const inicio = Date.now();
          const sync = await avancarSyncAsaas({ maxPaginas: 4, orcamentoMs: 3000 });
          let faltas: unknown = null;
          if (Date.now() - inicio < 3000) {
            try {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { data: cfg } = await supabaseAdmin.from("consultora_cobranca_config" as never).select("ator_user_id").limit(1).maybeSingle();
              const actor = (cfg as { ator_user_id: string } | null)?.ator_user_id;
              faltas = actor ? await resolverFaltasEspelho({ actor, limite: 4 }) : { erro: "Sem responsável técnico configurado" };
            } catch (e) { faltas = { erro: limpo(e) }; }
          }
          return Response.json({ ok: true, sync, faltas, ms: Date.now() - inicio });
        } catch (e) {
          return Response.json({ ok: false, erro: limpo(e) }, { status: 500 });
        }
      },
    },
  },
});
