/**
 * 0499 — leitura de peça no acerto e na conferência. O leitor (ou quem digita) pode mandar o código de barras
 * com ou sem zeros na frente, com o "U" de unidade no fim, a referência da etiqueta (LGRP0055), o código antigo
 * ou, no anel, o código-base sem o aro. O "U" de unidade só vale para peça que NÃO é anel (Diego, 10/12).
 */
import { supabase } from "@/integrations/supabase/client";

export interface CodigosPeca {
  variant_id: string;
  anel: boolean;
  referencia: string | null;
  /** código de barras e SKU da própria peça */
  fortes: string[];
  /** referência da etiqueta e código interno */
  referencias: string[];
  /** código do produto, código antigo e base do anel (com e sem aro) */
  base: string[];
}
export interface CodigoFora {
  pecas: { variant_id: string; nome: string; variante: string | null; referencia: string | null }[];
  onde: { maleta: string; consultora: string }[];
}

/** Mesmo tratamento do banco (codigo_leitura_norm): maiúsculas, sem espaços, sem zeros à esquerda em código numérico. */
export function normalizarCodigo(codigo: string, semU = false): string {
  let x = codigo.replace(/\s+/g, "").toUpperCase();
  if (semU && /[0-9]U$/.test(x)) x = x.slice(0, -1);
  if (/^[0-9]+$/.test(x)) x = x.replace(/^0+/, "") || "0";
  return x;
}

/** Peças da lista que respondem ao código lido, da correspondência mais forte para a mais fraca. */
export function acharPecas(codigo: string, codigos: CodigosPeca[]): string[] {
  const exato = normalizarCodigo(codigo);
  const semU = normalizarCodigo(codigo, true);
  if (!exato) return [];
  for (const nivel of ["fortes", "referencias", "base"] as const) {
    const ids = codigos
      .filter((c) => c[nivel].some((x) => x === exato || (!c.anel && normalizarCodigo(x, true) === semU)))
      .map((c) => c.variant_id);
    if (ids.length) return [...new Set(ids)];
  }
  return [];
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}
export const codigosDoAcerto = (cycle: string) => rpc<CodigosPeca[]>("acerto_codigos", { _cycle: cycle });
export const codigoForaDoAcerto = (cycle: string, codigo: string) => rpc<CodigoFora>("acerto_codigo_fora", { _cycle: cycle, _code: codigo });

/** Frase pronta para a tela quando o código lido não está na lista do acerto. */
export function explicarCodigoFora(codigo: string, r: CodigoFora): string {
  const p = r.pecas[0];
  if (!p) return `Código ${codigo}: não existe nenhuma peça cadastrada com esse código.`;
  const nome = `${p.referencia ? `${p.referencia} · ` : ""}${p.nome}${p.variante && p.variante !== p.nome ? ` · ${p.variante}` : ""}`;
  const onde = r.onde.length
    ? ` Nesta remessa ela consta na maleta ${r.onde.map((o) => `${o.maleta} (${o.consultora})`).join(", ")}.`
    : " Ela não foi bipada na montagem desta maleta: se veio na bolsa, adicione como peça extra na ficha da maleta antes de fechar.";
  return `Código ${codigo}: é ${nome}, mas não está na lista desta maleta.${onde}`;
}
