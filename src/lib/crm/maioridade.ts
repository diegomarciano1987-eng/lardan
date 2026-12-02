/**
 * LARDAN — maioridade no Seja Lardan (0447).
 * Uma única regra para o formulário e para o servidor: a data de nascimento só é
 * aceita com 18 anos completos (calendário de São Paulo) e a candidata declara,
 * ela mesma, ser maior de 18 anos.
 */
export const IDADE_MINIMA = 18;
export const DECLARACAO_MAIORIDADE = "Declaro ser maior de 18 anos";
export const MSG_MENOR = "Data não aceita: para ser Consultora Lardan é preciso ter 18 anos ou mais.";
export const MSG_DATA_INVALIDA = "Confira a data de nascimento (dia, mês e ano).";
export const MSG_DECLARACAO_OBRIGATORIA = "É obrigatório declarar que você tem 18 anos ou mais.";
export const MSG_DECLARACAO_SEM_DATA = "Informe uma data de nascimento válida, com 18 anos ou mais, para declarar.";

/** Data de hoje (AAAA-MM-DD) em São Paulo. */
export function hojeSaoPaulo(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

/** Idade completa em anos de uma data AAAA-MM-DD; null quando a data não existe ou é futura. */
export function idadeEm(iso: string, hoje: string = hojeSaoPaulo()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [a = 0, m = 0, d = 0] = iso.split("-").map(Number);
  const nasc = new Date(Date.UTC(a, m - 1, d));
  if (nasc.getUTCFullYear() !== a || nasc.getUTCMonth() !== m - 1 || nasc.getUTCDate() !== d) return null;
  const [ha = 0, hm = 0, hd = 0] = hoje.split("-").map(Number);
  let idade = ha - a;
  if (hm < m || (hm === m && hd < d)) idade -= 1;
  return idade < 0 ? null : idade;
}

/** Máscara DD/MM/AAAA. */
export function mascaraData(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** DD/MM/AAAA → AAAA-MM-DD, só se for uma data real depois de 1900 e até hoje. */
export function brParaIso(br: string, hoje: string = hojeSaoPaulo()): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  if (idadeEm(iso, hoje) === null) return null;
  if (iso <= "1900-01-01" || iso > hoje) return null;
  return iso;
}

export type AvaliacaoNascimento = {
  estado: "incompleta" | "invalida" | "menor" | "ok";
  iso: string | null;
};

/** O que o campo de nascimento vale agora: ainda digitando, data que não existe, menor de 18 ou aceita. */
export function avaliarNascimento(br: string, hoje: string = hojeSaoPaulo()): AvaliacaoNascimento {
  if (br.replace(/\D/g, "").length < 8) return { estado: "incompleta", iso: null };
  const iso = brParaIso(br, hoje);
  if (!iso) return { estado: "invalida", iso: null };
  const idade = idadeEm(iso, hoje);
  if (idade === null || idade > 110) return { estado: "invalida", iso: null };
  if (idade < IDADE_MINIMA) return { estado: "menor", iso: null };
  return { estado: "ok", iso };
}

/** Regra do envio: a candidatura só segue com data aceita e declaração marcada. */
export function conferirMaioridade(iso: string, declarou: boolean, hoje: string = hojeSaoPaulo()):
  "ok" | "nascimento_invalido" | "menor_idade" | "declaracao_maioridade_obrigatoria" {
  const idade = idadeEm(iso, hoje);
  if (idade === null || idade > 110) return "nascimento_invalido";
  if (idade < IDADE_MINIMA) return "menor_idade";
  if (!declarou) return "declaracao_maioridade_obrigatoria";
  return "ok";
}
