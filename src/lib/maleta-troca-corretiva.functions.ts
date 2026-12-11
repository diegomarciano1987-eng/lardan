/**
 * 0529 — troca corretiva de maleta entregue por engano (só Master). O banco faz tudo numa transação
 * (maleta_troca_corretiva); aqui só recusamos na ZapSign a promissória pendente da maleta errada e mandamos
 * a promissória da maleta certa quando a errada já tinha uma.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

export interface ResultadoTrocaCorretiva {
  errada: string | null; certa: string | null; consultora: string | null; aceite_herdado: boolean; situacao_certa: string | null;
  promissoria: { antiga_recusada: number; antiga_pendente_fila: number; nova: "nao_precisa" | "enviada" | "ja_existia" | "falhou"; aviso?: string };
}

export const maletaTrocaCorretiva = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { errada: string; certa: string; motivo: string }) => {
    if (!UUID.test(d?.errada ?? "") || !UUID.test(d?.certa ?? "")) throw new Error("Maleta inválida.");
    const motivo = (d.motivo ?? "").trim();
    if (motivo.length < 10) throw new Error("Escreva o motivo da troca (mínimo 10 letras).");
    return { errada: d.errada, certa: d.certa, motivo: motivo.slice(0, 500) };
  })
  .handler(async ({ data, context }): Promise<ResultadoTrocaCorretiva> => {
    const c = context as unknown as { supabase: { rpc: Rpc }; userId: string };
    const { data: bruto, error } = await c.supabase.rpc("maleta_troca_corretiva", { _errada: data.errada, _certa: data.certa, _motivo: data.motivo });
    if (error) throw new Error(error.message);
    const r = (bruto ?? {}) as Record<string, unknown>;
    const promissoria: ResultadoTrocaCorretiva["promissoria"] = { antiga_recusada: 0, antiga_pendente_fila: 0, nova: "nao_precisa" };
    const tokens = Array.isArray(r["zapsign_cancelar"]) ? (r["zapsign_cancelar"] as string[]) : [];
    if (tokens.length) {
      const { recusarNaZapsign } = await import("@/lib/zapsign/enviar.server");
      const x = await recusarNaZapsign(tokens).catch(() => ({ recusados: 0, finais: 0, falhas: tokens.length }));
      promissoria.antiga_recusada = x.recusados + x.finais;
      promissoria.antiga_pendente_fila = x.falhas;
    }
    const consultora = (r["consultora_party_id"] as string | null) ?? null;
    if (r["tinha_promissoria"] === true && consultora) {
      try {
        const { enviarAssinatura } = await import("@/lib/zapsign/enviar.server");
        const e = await enviarAssinatura(c, { tipo: "promissoria", partyId: consultora, cycleId: data.certa, rep: null });
        promissoria.nova = e.jaExistia ? "ja_existia" : "enviada";
      } catch (e) {
        promissoria.nova = "falhou";
        promissoria.aviso = (e as Error).message;
      }
    }
    return {
      errada: (r["errada"] as string | null) ?? null,
      certa: (r["certa"] as string | null) ?? null,
      consultora: (r["consultora"] as string | null) ?? null,
      aceite_herdado: r["aceite_herdado"] === true,
      situacao_certa: (r["situacao_certa"] as string | null) ?? null,
      promissoria,
    };
  });
