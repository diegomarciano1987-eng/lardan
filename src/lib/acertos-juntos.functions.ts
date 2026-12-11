/** 0530 — Pagar o acerto junto com boletos anteriores da cliente (dinheiro agora e/ou UMA cobrança com o restante). */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pagarJunto, type ResultadoJunto } from "./acertos-juntos.server";

const UUID = /^[0-9a-f-]{36}$/i;

export const acertoPagarJunto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { cycle: string; installments: string[]; dinheiroCents: number; forma: "PIX" | "BOLETO" | null; vencimento?: string | null; chave: string }) => {
    if (!UUID.test(d?.cycle ?? "")) throw new Error("Acerto inválido.");
    if (!UUID.test(d?.chave ?? "")) throw new Error("Chave do pagamento ausente.");
    if (!Array.isArray(d.installments) || d.installments.length === 0 || d.installments.length > 60 || d.installments.some((i) => !UUID.test(i))) throw new Error("Marque pelo menos um boleto.");
    const dinheiroCents = Number(d.dinheiroCents ?? 0);
    if (!Number.isInteger(dinheiroCents) || dinheiroCents < 0) throw new Error("Valor recebido inválido.");
    const forma = d.forma === "PIX" || d.forma === "BOLETO" ? d.forma : null;
    const vencimento = forma === "BOLETO" ? String(d.vencimento ?? "") : null;
    if (vencimento !== null && !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) throw new Error("Fatura: escolha a data do pagamento.");
    return { cycle: d.cycle, installments: [...new Set(d.installments)], dinheiroCents, forma, vencimento, chave: d.chave };
  })
  .handler(async ({ data, context }): Promise<ResultadoJunto> =>
    pagarJunto(context.supabase as never, context.userId, data));
