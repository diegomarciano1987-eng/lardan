/**
 * Avisos dos relatórios financeiros (pedido do Daniel, 03/12/2026).
 * - Comissão das consultoras (4.3.2): avisa quando fica abaixo de um percentual mínimo da receita do mês, não só quando é zero.
 * - Cobertura de caixa: dias que o caixa cobre TODAS as saídas pagas no período (não só as despesas).
 */
export const COMISSAO_MINIMA_PCT = 25;

/** Percentual da receita que a comissão lançada representa; null quando não há receita. */
export function comissaoPctDaReceita(receitaCents: number, comissaoCents: number): number | null {
  return receitaCents > 0 ? (100 * Math.max(0, comissaoCents)) / receitaCents : null;
}

/** true quando há receita e a comissão lançada está abaixo do mínimo (zero incluído). */
export function comissaoAbaixoDoMinimo(receitaCents: number, comissaoCents: number, minimoPct = COMISSAO_MINIMA_PCT): boolean {
  const p = comissaoPctDaReceita(receitaCents, comissaoCents);
  return p !== null && p < minimoPct;
}

/** Dias que o saldo cobre, pelo ritmo das saídas do período; null sem saídas ou período inválido. */
export function diasDeCaixa(saldoCents: number, saidasCents: number, diasDoPeriodo: number): number | null {
  if (!(saidasCents > 0) || !(diasDoPeriodo > 0)) return null;
  return Math.max(0, Math.round(saldoCents / (saidasCents / diasDoPeriodo)));
}
