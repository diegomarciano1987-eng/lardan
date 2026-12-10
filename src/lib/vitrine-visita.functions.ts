/**
 * 0520 — conta uma visita na vitrine da consultora (só o número do dia; nada sobre quem visitou).
 * Porta pública: limitada por IP (uma visita por vitrine a cada 30 minutos) e só grava em vitrine publicada.
 */
import { createServerFn } from "@tanstack/react-start";

export const vitrineVisita = createServerFn({ method: "POST" })
  .inputValidator((d: { slug: string }): { slug: string } => {
    const slug = String(d?.slug ?? "").toLowerCase().trim();
    if (!/^[a-z0-9-]{2,60}$/.test(slug)) throw new Error("Vitrine inválida.");
    return { slug };
  })
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { ipCliente, dentroDoLimite } = await import("./seguranca/limite.server");
    const ip = ipCliente();
    const porVitrine = ip ? await dentroDoLimite(`vitrine-visita:${data.slug}:ip:${ip}`, 1, 1800) : await dentroDoLimite(`vitrine-visita:${data.slug}:semip`, 120, 3600);
    if (!porVitrine) return { ok: true };
    if (ip && !(await dentroDoLimite(`vitrine-visita:ip:${ip}`, 40, 3600))) return { ok: true };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await (supabaseAdmin as unknown as { rpc: (f: string, a: object) => PromiseLike<unknown> }).rpc("vitrine_visita_registrar", { _slug: data.slug });
    } catch { /* a contagem nunca atrapalha a vitrine */ }
    return { ok: true };
  });
