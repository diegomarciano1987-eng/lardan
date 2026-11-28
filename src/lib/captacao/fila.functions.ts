/**
 * 0430 — "Tentar agora" da fila da Captação (consulta Assertiva + decisão). A permissão (candidaturas.edit) é
 * conferida pelo banco com a sessão de quem pediu; só depois o servidor processa a fila.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Rpc = (f: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export const captacaoTentarAgora = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const cliente = (context as unknown as { supabase: { rpc: Rpc } }).supabase;
    const r = await cliente.rpc("captacao_fila_tentar_agora", {});
    if (r.error) throw new Error(r.error.message);
    const { processarFila } = await import("./processar.server");
    const p = await processarFila(10);
    const comErro = p.resultados.filter((x) => x.erro).length;
    return { candidatas: Number(r.data ?? 0), processadas: p.processadas, com_erro: comErro, erro: p.resultados.find((x) => x.erro)?.erro ?? null };
  });
