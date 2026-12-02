/** Preview only; the protected RPC recalculates custody and the official balance. */
export function partePixAcerto(saldoCents: number, chequesCents: number, outraParteCents = 0) {
  return Math.max(0, saldoCents - chequesCents - outraParteCents);
}

export function validarDivisaoAcerto(saldoCents: number, chequesCents: number, outraParteCents: number) {
  const livre = partePixAcerto(saldoCents, chequesCents);
  if (!Number.isSafeInteger(outraParteCents) || outraParteCents <= 0 || outraParteCents >= livre) return "Informe uma parte maior que zero e menor que o saldo disponível.";
  if (livre - outraParteCents < 500) return "A parte do Pix deve ser de pelo menos R$ 5,00.";
  return null;
}