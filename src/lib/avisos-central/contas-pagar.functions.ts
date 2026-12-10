import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** 0524 — Master manda agora o e-mail das contas a pagar: destinatário cadastrado + o e-mail da própria conta. */
export const enviarContasPagarAgoraFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: master } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "master" });
    if (!master) throw new Error("Somente o Master envia o e-mail das contas fora do horário.");
    const { data: u } = await context.supabase.auth.getUser();
    const { enviarContasPagarAgora } = await import("./contas-pagar.server");
    return enviarContasPagarAgora(u.user?.email ?? null);
  });
