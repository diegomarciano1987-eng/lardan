/** A situação da integração revela configuração interna e é exclusiva da Matriz. */
export function exigirMasterClicksign(master: unknown): void {
  if (master !== true) throw new Error("Sem permissão.");
}
