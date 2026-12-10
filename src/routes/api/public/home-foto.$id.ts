import { createFileRoute } from "@tanstack/react-router";
import { HOME_FOTOS_PERMITIDAS } from "@/lib/home-vitrine";

/**
 * Fotos das vitrines de exposição da página inicial.
 * O balde continua privado: só sai daqui um id que está na curadoria fixa
 * de src/lib/home-vitrine.ts (mesmo que a peça ainda esteja em rascunho).
 * Qualquer outro id, ou foto arquivada, devolve 404.
 */
export const Route = createFileRoute("/api/public/home-foto/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const id = params.id.toLowerCase();
        if (!/^[0-9a-f-]{36}$/.test(id) || !HOME_FOTOS_PERMITIDAS.has(id)) {
          return new Response("Not found", { status: 404 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: media } = await supabaseAdmin
          .from("media_assets")
          .select("id, storage_path, content_type, is_archived")
          .eq("id", id)
          .maybeSingle();

        if (!media || media.is_archived || !media.storage_path) {
          return new Response("Not found", { status: 404 });
        }

        const etag = `"home-${media.id}-${media.storage_path.length}"`;
        if (request.headers.get("if-none-match") === etag) {
          return new Response(null, { status: 304, headers: { etag } });
        }

        const { data: arquivo, error } = await supabaseAdmin.storage.from("media").download(media.storage_path);
        if (error || !arquivo) return new Response("Not found", { status: 404 });

        return new Response(await arquivo.arrayBuffer(), {
          headers: {
            "content-type": media.content_type ?? "image/webp",
            etag,
            "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
