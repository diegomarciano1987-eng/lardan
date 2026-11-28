import type { Fator, RespostaDisc } from "./perguntas";

export type EscolhaDisc = { mais: Fator | null; menos: Fator | null };

export function selecionarDisc(atual: EscolhaDisc, lado: keyof EscolhaDisc, fator: Fator): EscolhaDisc {
  const outro = lado === "mais" ? "menos" : "mais";
  return { ...atual, [lado]: fator, [outro]: atual[outro] === fator ? null : atual[outro] };
}

export function respostaDiscCompleta(escolha: EscolhaDisc): RespostaDisc | null {
  if (!escolha.mais || !escolha.menos || escolha.mais === escolha.menos) return null;
  return { mais: escolha.mais, menos: escolha.menos };
}