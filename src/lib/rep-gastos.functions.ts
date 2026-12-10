/**
 * 0515 — comprovante (foto) do gasto de viagem do representante. O banco confere quem pode
 * (rep_gasto_comprovante_pode, com a sessão do usuário); só depois o servidor guarda a foto no
 * armazenamento privado "assinaturas" (pasta rep-gastos/) e anota o caminho no gasto.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const UUID = /^[0-9a-f-]{36}$/i;
const MAX_BYTES = 6 * 1024 * 1024;

export const repGastoComprovante = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { gastoId: string; foto: string; tipo?: string | null }) => {
    if (!UUID.test(d?.gastoId ?? "")) throw new Error("Gasto inválido.");
    if (!d.foto) throw new Error("Escolha a foto do comprovante.");
    if (d.foto.length > Math.ceil(MAX_BYTES * 1.37)) throw new Error("Foto grande demais (máximo 6 MB).");
    const tipo = d.tipo === "image/png" ? "image/png" : d.tipo === "image/webp" ? "image/webp" : d.tipo === "application/pdf" ? "application/pdf" : "image/jpeg";
    return { gastoId: d.gastoId, foto: d.foto, tipo };
  })
  .handler(async ({ data, context }) => {
    const c = context as unknown as { supabase: { rpc: Rpc } };
    const { data: r, error } = await c.supabase.rpc("rep_gasto_comprovante_pode", { _id: data.gastoId });
    if (error) throw new Error(error.message);
    const g = r as { id: string; rep: string };
    const bytes = Uint8Array.from(atob(data.foto), (ch) => ch.charCodeAt(0));
    if (bytes.length > MAX_BYTES) throw new Error("Foto grande demais (máximo 6 MB).");
    const ext = data.tipo === "image/png" ? "png" : data.tipo === "image/webp" ? "webp" : data.tipo === "application/pdf" ? "pdf" : "jpg";
    const caminho = `rep-gastos/${g.rep}/${g.id}.${ext}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const up = await supabaseAdmin.storage.from("assinaturas").upload(caminho, bytes, { contentType: data.tipo, upsert: true });
    if (up.error) throw new Error("Não foi possível guardar o comprovante. Tente de novo.");
    const u = await supabaseAdmin.from("rep_gastos_viagem" as never).update({ comprovante_path: caminho } as never).eq("id" as never, g.id as never);
    if (u.error) throw new Error("Comprovante guardado, mas não foi possível ligar ao gasto. Tente de novo.");
    return { ok: true };
  });

/** Link temporário (1 minuto) para abrir o comprovante de um gasto. */
export const repGastoComprovanteVer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { gastoId: string }) => {
    if (!UUID.test(d?.gastoId ?? "")) throw new Error("Gasto inválido.");
    return { gastoId: d.gastoId };
  })
  .handler(async ({ data, context }) => {
    const c = context as unknown as { supabase: { rpc: Rpc } };
    const { data: r, error } = await c.supabase.rpc("rep_gasto_comprovante_pode", { _id: data.gastoId });
    if (error) throw new Error(error.message);
    const g = r as { path: string | null };
    if (!g.path) throw new Error("Este gasto não tem comprovante.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const s = await supabaseAdmin.storage.from("assinaturas").createSignedUrl(g.path, 60);
    if (s.error || !s.data) throw new Error("Não foi possível abrir o comprovante.");
    return { url: s.data.signedUrl };
  });
