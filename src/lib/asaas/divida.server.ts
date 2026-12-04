/** Liquidar dívida pelo motor oficial + cancelamento imediato no Asaas (somente servidor). */
type Rpc = (f: string, a: object) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
export type CtxDivida = { supabase: { rpc: Rpc }; userId: string };

export type ResultadoLiquidar = {
  modo: "cancelado" | "abatido" | "ja_liquidada";
  valor_cents: number;
  numero: string | null;
  asaas: { external_id: string | null; resultado: "cancelada" | "ja_excluida" | "paga_no_asaas" | "falhou"; erro: string | null }[];
};

/**
 * A rotina fin_divida_liquidar confere a permissão com a sessão da própria pessoa e grava quem fez;
 * cobrança aberta no Asaas é cancelada na hora (a varredura de 1 minuto continua como rede de segurança).
 */
export async function liquidarDividaComAsaas(c: CtxDivida, titleId: string, installmentId: string | null, motivo: string): Promise<ResultadoLiquidar> {
  const r = await c.supabase.rpc("fin_divida_liquidar", { _title: titleId, _installment: installmentId, _motivo: motivo });
  if (r.error) throw new Error(r.error.message);
  const d = r.data as { modo: ResultadoLiquidar["modo"]; valor_cents: number; numero: string | null; cobrancas: { id: string }[] };
  const asaas: ResultadoLiquidar["asaas"] = [];
  if (d.cobrancas?.length) {
    const { cancelarCobrancaComRegistro } = await import("./cancelar.server");
    for (const cob of d.cobrancas) {
      const x = await cancelarCobrancaComRegistro(cob.id, c.userId, `Dívida liquidada: ${motivo}`);
      asaas.push({ external_id: x.external_id, resultado: x.resultado, erro: x.erro });
    }
  }
  return { modo: d.modo, valor_cents: Number(d.valor_cents ?? 0), numero: d.numero ?? null, asaas };
}
