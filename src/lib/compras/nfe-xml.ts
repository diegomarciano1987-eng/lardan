/**
 * 0462 — Leitura do XML de NF-e (modelo 55) recebida de fornecedor. Sem DOM: roda no servidor (Worker) e no navegador.
 * Base: parser do Pronttomob (auditado em produção), com etiqueta exata (<IE> não casa <IEST>, <det> não casa <detPag>),
 * número do item pelo nItem e informações adicionais por item (infAdProd).
 * Conferências que derrubam o arquivo: chave com dígito errado, chave de outro emitente, modelo ≠ 55, protocolo não autorizado.
 */

export interface NfeItem {
  numero: number;
  codigo: string | null;
  ean: string | null;
  descricao: string;
  ncm: string | null;
  cfop: string | null;
  unidade: string | null;
  quantidade: number;
  valor_unitario: number;
  valor_total: number;
  desconto: number;
  info_adicional: string | null;
}

export interface NfeEmitente {
  cnpj: string | null; razao_social: string | null; nome_fantasia: string | null; inscricao_estadual: string | null;
  telefone: string | null; cep: string | null; logradouro: string | null; numero: string | null; bairro: string | null;
  cidade: string | null; uf: string | null;
}

export interface NfeTotais {
  produtos: number; frete: number; seguro: number; desconto: number; outras_despesas: number; ipi: number; icms: number;
  icms_st: number; total_tributos: number; valor_nota: number;
}

export interface NfeDuplicata { numero: string | null; vencimento: string | null; valor: number }

export interface NfeLida {
  chave: string;
  numero: string | null;
  serie: string | null;
  data_emissao: string | null;
  natureza: string | null;
  emitente_cnpj: string | null;
  emitente_nome: string | null;
  emitente: NfeEmitente;
  destinatario_cnpj: string | null;
  destinatario_nome: string | null;
  valor_total: number;
  totais: NfeTotais;
  itens: NfeItem[];
  duplicatas: NfeDuplicata[];
  info_complementar: string | null;
  validacao: { tp_amb: string | null; autorizada: boolean; protocolo: string | null; cstat: string | null };
}

export class ErroXmlNfe extends Error {}

const semNs = (xml: string) => xml.replace(/<(\/?)(?:[\w-]+:)/g, "<$1");
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Abre a etiqueta exata: <tag> ou <tag atributos…>, nunca <tagOutra>. */
const abre = (tag: string) => `<${esc(tag)}(?:\\s[^>]*)?>`;

function bloco(xml: string, tag: string): string | null {
  const m = new RegExp(`${abre(tag)}([\\s\\S]*?)</${esc(tag)}>`).exec(xml);
  return m ? m[1]! : null;
}
function valor(xml: string, tag: string): string | null {
  const b = bloco(xml, tag);
  if (b === null) return null;
  const t = b.trim();
  if (!t) return null;
  return t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
const num = (v: string | null) => {
  if (!v) return 0;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const digitos = (v: string | null) => {
  const d = (v ?? "").replace(/\D/g, "");
  return d || null;
};
const dataIso = (v: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((v ?? "").trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};
/** EAN "SEM GTIN" e zeros viram nulo. */
const ean = (v: string | null) => {
  const d = digitos(v);
  return d && /^\d{8,14}$/.test(d) && !/^0+$/.test(d) ? d : null;
};

/** Dígito verificador da chave (módulo 11, pesos 2..9 da direita). */
export function dvChave(chave43: string): number {
  let soma = 0, peso = 2;
  for (let i = chave43.length - 1; i >= 0; i -= 1) {
    soma += Number(chave43[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const r = soma % 11;
  return r < 2 ? 0 : 11 - r;
}
export const chaveValida = (c: string) => /^\d{44}$/.test(c) && dvChave(c.slice(0, 43)) === Number(c[43]);

/** Número e série de dentro da chave (para notas que só chegaram como resumo). */
export const numeroSerieDaChave = (c: string) => ({ serie: String(Number(c.slice(22, 25))), numero: String(Number(c.slice(25, 34))) });

export async function sha256Hex(texto: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function lerXmlNfe(bruto: string): NfeLida {
  if (!bruto || !bruto.trim()) throw new ErroXmlNfe("Arquivo XML vazio.");
  const xml = semNs(bruto);
  if (!/<infNFe[\s>]/.test(xml)) throw new ErroXmlNfe("Este arquivo não é o XML de uma NF-e (falta o bloco infNFe). Envie o XML da nota, não o protocolo ou o resumo.");
  const chave = (/<infNFe[^>]*\bId="([^"]+)"/.exec(xml)?.[1] ?? "").replace(/\D/g, "");
  if (!/^\d{44}$/.test(chave)) throw new ErroXmlNfe("Chave de acesso inválida: precisa ter 44 dígitos.");
  if (!chaveValida(chave)) throw new ErroXmlNfe(`O dígito verificador da chave não confere (${chave}): arquivo corrompido ou alterado.`);

  const ide = bloco(xml, "ide") ?? "";
  const emit = bloco(xml, "emit") ?? "";
  const end = bloco(emit, "enderEmit") ?? "";
  const dest = bloco(xml, "dest") ?? "";
  const tot = bloco(xml, "ICMSTot") ?? "";
  const cobr = bloco(xml, "cobr") ?? "";
  const infAdic = bloco(xml, "infAdic") ?? "";

  const emitCnpj = digitos(valor(emit, "CNPJ") ?? valor(emit, "CPF"));
  if (!emitCnpj || emitCnpj.padStart(14, "0") !== chave.slice(6, 20)) {
    throw new ErroXmlNfe(`A chave não pertence ao emitente do XML (chave ${chave.slice(6, 20)}, emitente ${emitCnpj ?? "ausente"}).`);
  }
  const modelo = valor(ide, "mod");
  if (chave.slice(20, 22) !== "55" || (modelo !== null && modelo !== "55")) throw new ErroXmlNfe("Só NF-e modelo 55 é aceita.");

  const prot = bloco(xml, "protNFe");
  let cstat: string | null = null, protocolo: string | null = null;
  if (prot !== null) {
    const ch = digitos(valor(prot, "chNFe"));
    if (ch && ch !== chave) throw new ErroXmlNfe("O protocolo de autorização é de outra nota.");
    cstat = valor(prot, "cStat");
    protocolo = valor(prot, "nProt");
    if (cstat !== "100" && cstat !== "150") throw new ErroXmlNfe(`NF-e não autorizada pela SEFAZ (cStat ${cstat ?? "ausente"}).`);
  }

  const itens: NfeItem[] = [];
  const reDet = /<det(?:\s([^>]*))?>([\s\S]*?)<\/det>/g;
  let m: RegExpExecArray | null;
  while ((m = reDet.exec(xml)) !== null) {
    const attrs = m[1] ?? "";
    const det = m[2]!;
    const prod = bloco(det, "prod") ?? det;
    const q = num(valor(prod, "qCom"));
    const vu = num(valor(prod, "vUnCom"));
    const vt = num(valor(prod, "vProd"));
    const n = Number(/nItem="(\d+)"/.exec(attrs)?.[1] ?? itens.length + 1);
    itens.push({
      numero: n,
      codigo: valor(prod, "cProd"),
      ean: ean(valor(prod, "cEAN")) ?? ean(valor(prod, "cEANTrib")),
      descricao: valor(prod, "xProd") ?? "Item sem descrição",
      ncm: valor(prod, "NCM"),
      cfop: valor(prod, "CFOP"),
      unidade: valor(prod, "uCom"),
      quantidade: q,
      valor_unitario: vu > 0 ? vu : q > 0 ? Number((vt / q).toFixed(6)) : 0,
      valor_total: vt > 0 ? vt : Number((q * vu).toFixed(2)),
      desconto: num(valor(prod, "vDesc")),
      info_adicional: valor(det, "infAdProd"),
    });
  }
  if (!itens.length) throw new ErroXmlNfe("A nota não tem itens (det).");

  const vnf = num(valor(tot, "vNF"));
  return {
    chave,
    numero: valor(ide, "nNF"),
    serie: valor(ide, "serie"),
    data_emissao: dataIso(valor(ide, "dhEmi") ?? valor(ide, "dEmi")),
    natureza: valor(ide, "natOp"),
    emitente_cnpj: emitCnpj,
    emitente_nome: valor(emit, "xNome"),
    emitente: {
      cnpj: emitCnpj, razao_social: valor(emit, "xNome"), nome_fantasia: valor(emit, "xFant"), inscricao_estadual: valor(emit, "IE"),
      telefone: digitos(valor(end, "fone")), cep: digitos(valor(end, "CEP")), logradouro: valor(end, "xLgr"), numero: valor(end, "nro"),
      bairro: valor(end, "xBairro"), cidade: valor(end, "xMun"), uf: valor(end, "UF"),
    },
    destinatario_cnpj: digitos(valor(dest, "CNPJ") ?? valor(dest, "CPF")),
    destinatario_nome: valor(dest, "xNome"),
    valor_total: vnf > 0 ? vnf : Number(itens.reduce((s, i) => s + i.valor_total, 0).toFixed(2)),
    totais: {
      produtos: num(valor(tot, "vProd")), frete: num(valor(tot, "vFrete")), seguro: num(valor(tot, "vSeg")), desconto: num(valor(tot, "vDesc")),
      outras_despesas: num(valor(tot, "vOutro")), ipi: num(valor(tot, "vIPI")), icms: num(valor(tot, "vICMS")), icms_st: num(valor(tot, "vST")),
      total_tributos: num(valor(tot, "vTotTrib")), valor_nota: vnf,
    },
    itens,
    duplicatas: [...cobr.matchAll(/<dup(?:\s[^>]*)?>([\s\S]*?)<\/dup>/g)].map((d) => ({
      numero: valor(d[1]!, "nDup"), vencimento: dataIso(valor(d[1]!, "dVenc")), valor: num(valor(d[1]!, "vDup")),
    })),
    info_complementar: valor(infAdic, "infCpl"),
    validacao: { tp_amb: valor(ide, "tpAmb"), autorizada: prot !== null, protocolo, cstat },
  };
}

/** Carga que o servidor grava em nfe_recebida_gravar (valores em reais; o banco converte para centavos). */
export function cargaDaNota(n: NfeLida, extra: { xml: string; sha: string; origem: "sefaz" | "upload"; nsu?: number | null; manifestacao?: string | null; situacao?: string | null; ator?: string | null }) {
  return {
    chave: n.chave, nsu: extra.nsu ?? null, origem: extra.origem, emitente_cnpj: n.emitente_cnpj, emitente_nome: n.emitente_nome, emitente: n.emitente,
    destinatario_cnpj: n.destinatario_cnpj, numero: n.numero, serie: n.serie, data_emissao: n.data_emissao, valor_total: n.valor_total,
    situacao: extra.situacao ?? "autorizada", manifestacao: extra.manifestacao ?? null, completa: true, xml: extra.xml, xml_sha256: extra.sha,
    itens: n.itens, totais: { ...n.totais, natureza: n.natureza, info_complementar: n.info_complementar, protocolo: n.validacao.protocolo, tp_amb: n.validacao.tp_amb },
    duplicatas: n.duplicatas, ator: extra.ator ?? null,
  };
}
