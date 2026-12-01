/**
 * 0402 — O roteiro da Lara: entende a resposta (regras; a IA só entra quando a regra não entende) e decide o próximo passo.
 * Puro (sem banco e sem rede) para ser testado. Dúvida livre ou qualquer coisa fora do roteiro vai para uma pessoa.
 */
import { BOTAO, TEXTO } from "./textos";

export type Intencao = "sim" | "nao" | "pensar" | null;
export type ComoConheceu = "indicacao" | "instagram" | "google" | "outro" | null;
export type Leitura = {
  intencao: Intencao; duvida: boolean; robo: boolean; sair: boolean; humano: boolean; revisao: boolean; link: boolean;
  comoConheceu: ComoConheceu; entendeu: boolean;
  /** 0443: "Ok", "Obrigada", "Combinado!", emoji ou reação — não é pergunta e não precisa de pessoa. */
  cortesia: boolean;
  /** 0443: resposta automática do WhatsApp dela (ausência, saudação de conta comercial). A Lara ignora. */
  automatica: boolean;
};
export type Estado = "nova" | "msg1" | "msg2" | "teste" | "lembrete" | "teste_feito" | "pensando" | "desistiu" | "expirada" | "aprovada" | "recusada" | "revisao_pedida" | "cpf" | "nascimento";

/** minúsculas, sem acento, espaços simples */
export const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}?!,.\s]/gu, " ").replace(/\s+/g, " ").trim();

const BOTOES: Record<string, Partial<Leitura>> = {
  [normalizar(BOTAO.sim)]: { intencao: "sim" },
  [normalizar(BOTAO.combinado)]: { intencao: "sim", cortesia: true }, // fora da pergunta "Combinado?" é só um aceno
  [normalizar(BOTAO.pensar)]: { intencao: "pensar" },
  [normalizar(BOTAO.nao)]: { intencao: "nao" },
  [normalizar(BOTAO.revisao)]: { revisao: true },
};

const tem = (t: string, r: RegExp) => r.test(t);

const FRASES_CORTESIA = [
  "muito obrigada", "muito obrigado", "fico no aguardo", "estou aguardando", "to aguardando", "vou aguardar", "deus abencoe", "tudo certo", "tudo bem",
  "ta certo", "ta bom", "ta bem", "bom dia", "boa tarde", "boa noite", "ate mais", "ate logo", "de nada", "por nada", "no aguardo",
  "obrigada", "obrigado", "brigada", "brigado", "obgda", "obgdo", "obg", "valeu", "vlw", "combinado", "combinadissimo", "certinho", "certo", "beleza", "blz",
  "perfeito", "otimo", "maravilha", "entendido", "entendi", "aguardo", "gratidao", "imagina", "disponha", "amem", "okay", "okey", "oki", "joia", "show", "top", "ta", "ok", "okk", "okkk", "kk", "kkk", "kkkk", "rs", "rsrs",
];
const CORTESIA = new RegExp(`^(?:(?:${FRASES_CORTESIA.join("|")})(?:\\s+|$))+$`);
const AUTOMATICA = /\b(mensagem automatica|resposta automatica|agradec\w+ (o |pelo )?(seu |teu )?contato|agradec\w+ (a |pela )?(sua |tua )?mensagem|no momento nao (posso|podemos|estou|estamos|consigo|conseguimos)|respond\w+ (assim que|em breve|o mais)|retorn\w+ (assim que|em breve|o mais)|em breve (retorn|respond|entr)\w+|horario de atendimento|fora do (nosso )?horario|estou ausente|estamos ausentes|como (posso|podemos) (te |lhe )?ajudar)\b/;
const POSITIVO = /[\u{1F44D}\u{1F44C}\u{2705}\u{1F91D}]/u;

export const LEITURA_VAZIA: Leitura = { intencao: null, duvida: false, robo: false, sair: false, humano: false, revisao: false, link: false, comoConheceu: null, entendeu: false, cortesia: false, automatica: false };
/** Reação, figurinha ou só emoji: vale como um "ok" (nunca vira pergunta para uma pessoa). */
export const leituraCortesia = (positivo = false): Leitura => ({ ...LEITURA_VAZIA, intencao: positivo ? "sim" : null, cortesia: true, entendeu: true });

export function ler(textoBruto: string | null | undefined): Leitura {
  const t = normalizar(textoBruto ?? "");
  const vazio: Leitura = LEITURA_VAZIA;
  const bruto = (textoBruto ?? "").trim();
  // só emoji ou pontuação: é um "ok" (joinha conta como sim)
  if (!t.replace(/[?!,.\s]/g, "")) return bruto && !bruto.includes("?") ? leituraCortesia(POSITIVO.test(bruto)) : vazio;
  const botao = BOTOES[t];
  if (botao) return { ...vazio, ...botao, entendeu: true };

  const r: Leitura = { ...vazio };
  r.sair = tem(t, /\b(sair|parar|pare|stop|descadastr\w*|nao (quero|desejo) (mais )?receber|para de (me )?mandar|nao me mande|remover meu numero)\b/);
  r.robo = tem(t, /\b(robo|robozinho|bot|chatbot|inteligencia artificial|maquina|automatic[oa])\b|\b(e|eh|vc e|voce e|tu e) (uma? )?ia\b|\b(pessoa|humana?) de verdade\b|\b(voce|vc) e (de verdade|real|humana?)\b/);
  r.humano = tem(t, /\b(falar|conversar) com (uma |um |o |a )?(pessoa|atendente|humano|alguem|daniel|gerente|responsavel)\b|\batendente\b|\bquero (uma )?pessoa\b/);
  r.revisao = tem(t, /\b(revis\w*|rever|reconsider\w*|recorr\w*|reavali\w*)\b/);
  r.link = tem(t, /\b(link|teste|nao (consigo|consegui) abrir|nao abre|nao abriu)\b/);
  r.duvida = t.includes("?") || tem(t, /^(como|quanto|quantos|quantas|qual|quais|quando|onde|por que|porque|pq|o que|oque|precisa|preciso pagar|tem que|tenho que|posso|pode|e se|da pra|e o|e a)\b/);

  if (tem(t, /\b(nao tenho interesse|nao quero|nao vou|desist\w*|nao posso|nao da (pra mim)?|sem interesse|nao me interessa|nao,? obrigad\w*)\b/) || /^(nao|n|nop|nem)\b[.!]*$/.test(t)) r.intencao = "nao";
  else if (tem(t, /\b(pensar|vou ver|vou pensar|depois (eu )?(te )?(falo|respondo|vejo|chamo)|agora nao|mais tarde|talvez|nao sei( ainda)?|ainda nao sei|deixa eu ver)\b/)) r.intencao = "pensar";
  else if (tem(t, /^(sim|s|ss|si+m+|claro|com certeza|certeza|combinado|combinadissimo|ok|okay|okk+|beleza|blz|pode ser|isso|certo|certissimo|perfeito|bora|vamos|positivo|uhum|aham|tenho sim|quero sim|sim sim)\b/) ||
           /^(quero|tenho|quero muito|tenho muito)[!. ]*$/.test(t) ||
           tem(t, /\b(tenho interesse|quero sim|tenho sim|quero revender|quero participar|quero comecar|combinado|com certeza|sim,? tenho)\b/)) r.intencao = "sim";

  if (tem(t, /\b(indica\w*|indicou|amig[ao]s?|prima|primo|irma|irmao|tia|vizinh[ao]|conhecid[ao]|consultora|revendedora|me falou|me falaram|colega|cunhad[ao]|mae|filha)\b/)) r.comoConheceu = "indicacao";
  else if (tem(t, /\b(insta|instagram|instagran|ig|reels|story|stories)\b/)) r.comoConheceu = "instagram";
  else if (tem(t, /\b(google|pesquis\w*|site)\b/)) r.comoConheceu = "google";
  else if (tem(t, /\b(facebook|face|tiktok|tik tok|anuncio|propaganda|youtube|whatsapp de|grupo)\b/)) r.comoConheceu = "outro";

  // 0443: resposta automática do WhatsApp dela não é pergunta; "ok/obrigada/combinado" é só um aceno
  r.automatica = tem(t, AUTOMATICA);
  if (r.automatica) return { ...vazio, automatica: true, entendeu: true };
  r.cortesia = !t.includes("?") && CORTESIA.test(t.replace(/[!,.]/g, " ").replace(/\s+/g, " ").trim());

  r.entendeu = Boolean(r.intencao || r.sair || r.robo || r.humano || r.revisao || r.comoConheceu || r.duvida || r.cortesia);
  return r;
}

/** Junta a leitura da regra com a da IA: a regra manda; a IA só preenche o que a regra não entendeu. */
export function juntar(regra: Leitura, ia: Partial<Leitura> | null): Leitura {
  if (!ia || regra.entendeu) return regra;
  return {
    ...regra,
    intencao: regra.intencao ?? ia.intencao ?? null,
    duvida: regra.duvida || Boolean(ia.duvida),
    robo: regra.robo || Boolean(ia.robo),
    sair: regra.sair || Boolean(ia.sair),
    humano: regra.humano || Boolean(ia.humano),
    revisao: regra.revisao || Boolean(ia.revisao),
    cortesia: regra.cortesia || Boolean(ia.cortesia),
    automatica: regra.automatica || Boolean(ia.automatica),
    comoConheceu: regra.comoConheceu ?? ia.comoConheceu ?? null,
    entendeu: true,
  };
}

/**
 * 0439 — Números que a candidata mandou quando a Lara pediu o CPF: os 11 dígitos (soltos ou com pontos e traço),
 * ou o que ela digitou quando parece uma tentativa (8 números ou mais). Quem diz se o CPF vale é o banco.
 */
export function lerCpf(textoBruto: string | null | undefined): string | null {
  const t = textoBruto ?? "";
  const so = t.replace(/\D/g, "");
  if (so.length === 11) return so;
  const formato = t.match(/(?<!\d)\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d{2}(?!\d)/);
  if (formato) return formato[0].replace(/\D/g, "");
  return so.length >= 8 ? so.slice(0, 20) : null;
}

const MESES: Record<string, number> = {
  janeiro: 1, jan: 1, fevereiro: 2, fev: 2, marco: 3, mar: 3, abril: 4, abr: 4, maio: 5, mai: 5, junho: 6, jun: 6,
  julho: 7, jul: 7, agosto: 8, ago: 8, setembro: 9, set: 9, outubro: 10, out: 10, novembro: 11, nov: 11, dezembro: 12, dez: 12,
};

/**
 * 0441 — Data de nascimento que a candidata mandou quando a Lara pediu: 05/03/1990, 5-3-90, 05031990, "5 de março de 1990".
 * Devolve a data em AAAA-MM-DD; "invalida" quando ela mandou números que não fecham uma data; null quando não é uma data.
 * Quem diz se a data vale (idade) é o banco.
 */
export function lerNascimento(textoBruto: string | null | undefined, hoje = new Date()): string | "invalida" | null {
  const t = (textoBruto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const digitos = t.replace(/\D/g, "");
  let d = 0, m = 0, a = "";
  const comMes = t.match(/(?<!\d)(\d{1,2})\s*(?:de\s+)?([a-z]{3,9})\.?\s*(?:de\s+)?(\d{4}|\d{2})(?!\d)/);
  const separada = t.match(/(?<!\d)(\d{1,2})\s*[/.\-\s]\s*(\d{1,2})\s*[/.\-\s]\s*(\d{4}|\d{2})(?!\d)/);
  if (comMes && MESES[comMes[2]!]) { d = Number(comMes[1]); m = MESES[comMes[2]!]!; a = comMes[3]!; }
  else if (separada) { d = Number(separada[1]); m = Number(separada[2]); a = separada[3]!; }
  else if (digitos.length === 8 || digitos.length === 6) { d = Number(digitos.slice(0, 2)); m = Number(digitos.slice(2, 4)); a = digitos.slice(4); }
  else return digitos.length >= 4 ? "invalida" : null;
  // ano com 2 números: quem teria menos de 16 anos nasceu no século passado (90 → 1990, 05 → 2005)
  const ano = a.length === 4 ? Number(a) : (2000 + Number(a) <= hoje.getUTCFullYear() - 16 ? 2000 + Number(a) : 1900 + Number(a));
  const data = new Date(Date.UTC(ano, m - 1, d));
  if (m < 1 || m > 12 || d < 1 || data.getUTCFullYear() !== ano || data.getUTCMonth() !== m - 1 || data.getUTCDate() !== d) return "invalida";
  return `${String(ano).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export type Envio = { tipo: "texto"; texto: string } | { tipo: "botoes"; texto: string; botoes: string[] } | { tipo: "link_teste"; modelo: "msg3" | "link_de_novo" };
export type Passo = {
  enviar: Envio[];
  estado?: Estado;
  proximaEmHoras?: number;
  limparProxima?: boolean;
  humano?: string;
  comoConheceu?: ComoConheceu;
  optOut?: boolean;
  revisao?: boolean;
  /** 0439: números que ela mandou como CPF; o servidor confere e responde. */
  cpf?: string;
  /** 0441: data de nascimento que ela mandou (AAAA-MM-DD ou "invalida"); o servidor confere e responde. */
  nascimento?: string;
};

export type Contexto = { estado: Estado; humano: boolean; optOut: boolean; nome: string; testeConcluido: boolean; soMidia: boolean; cpf?: string | null; nascimento?: string | null };

const paraPessoa = (motivo: string): Passo => ({ enviar: [{ tipo: "texto", texto: TEXTO.humano() }], humano: motivo });

export function decidir(c: Contexto, l: Leitura): Passo {
  if (c.optOut) return { enviar: [] };
  if (l.sair) return { enviar: [{ tipo: "texto", texto: TEXTO.sair() }], optOut: true, limparProxima: true };
  if (c.humano) return { enviar: [], comoConheceu: l.comoConheceu }; // a equipe está conversando: a Lara só observa
  if (l.automatica) return { enviar: [] }; // 0443: resposta automática do WhatsApp dela: ninguém responde, ninguém é chamado
  if (c.soMidia) return { enviar: [{ tipo: "texto", texto: TEXTO.midia() }] };
  if (l.robo) return { enviar: [{ tipo: "texto", texto: TEXTO.robo() }], comoConheceu: l.comoConheceu };
  if (l.humano) return paraPessoa("Pediu para falar com uma pessoa");

  const como = l.comoConheceu;
  const calada: Passo = { enviar: [], comoConheceu: como };
  const naoQuer: Passo = { enviar: [{ tipo: "texto", texto: TEXTO.nao(c.nome) }], estado: "desistiu", limparProxima: true, comoConheceu: como };
  const pensa: Passo = { enviar: [{ tipo: "texto", texto: TEXTO.pensar(c.nome) }], estado: "pensando", limparProxima: true, comoConheceu: como };
  const msg2: Passo = { enviar: [{ tipo: "botoes", texto: TEXTO.msg2(), botoes: [BOTAO.combinado, BOTAO.pensar] }], estado: "msg2", comoConheceu: como };
  const msg3: Passo = c.testeConcluido
    ? { enviar: [{ tipo: "texto", texto: TEXTO.testeJaFeito(c.nome) }], estado: "teste_feito", limparProxima: true, comoConheceu: como }
    : { enviar: [{ tipo: "link_teste", modelo: "msg3" }], estado: "teste", proximaEmHoras: 48, comoConheceu: como };

  switch (c.estado) {
    case "nova":
    case "msg1":
      if (l.intencao === "sim") return msg2; // a mensagem 2 já explica o consignado, inclusive para quem perguntou junto
      if (l.intencao === "nao") return naoQuer;
      if (l.intencao === "pensar") return pensa;
      if (como && !l.duvida) return { enviar: [{ tipo: "botoes", texto: TEXTO.confirmaInteresse(c.nome), botoes: [BOTAO.sim, BOTAO.pensar, BOTAO.nao] }], comoConheceu: como };
      if (l.cortesia) return calada;
      return { ...paraPessoa(l.duvida ? "Dúvida antes de começar" : "Resposta que a Lara não entendeu"), comoConheceu: como };
    case "msg2":
      if (l.intencao === "sim" && !l.duvida) return msg3;
      if (l.intencao === "nao") return naoQuer;
      if (l.intencao === "pensar") return pensa;
      if (l.cortesia) return calada;
      return { ...paraPessoa(l.duvida ? "Dúvida sobre o consignado" : "Resposta que a Lara não entendeu"), comoConheceu: como };
    case "pensando":
    case "desistiu":
      if (l.cortesia) return calada; // "ok" depois de "vou pensar" é só um aceno
      if (l.intencao === "sim" && !l.duvida) return msg2;
      if (l.intencao === "nao" || l.intencao === "pensar") return { enviar: [], comoConheceu: como };
      return paraPessoa("Voltou a falar depois de dizer que ia pensar");
    case "teste":
    case "lembrete":
      if (c.testeConcluido) return { enviar: [{ tipo: "texto", texto: TEXTO.analisando(c.nome) }], estado: "teste_feito", limparProxima: true };
      if (l.cortesia) return calada; // "ok" depois de receber o link não reenvia o link
      if (l.intencao === "nao") return naoQuer;
      if (l.intencao === "pensar") return { enviar: [{ tipo: "texto", texto: TEXTO.pensar(c.nome) }] };
      // Pedir o link de novo ("pode me mandar o link?") é atendido na hora, mesmo escrito como pergunta.
      if (l.link) return { enviar: [{ tipo: "link_teste", modelo: "link_de_novo" }] };
      if (l.duvida) return paraPessoa("Dúvida sobre o teste");
      if (l.intencao === "sim") return { enviar: [{ tipo: "link_teste", modelo: "link_de_novo" }] };
      return paraPessoa("Mensagem durante o teste");
    case "teste_feito":
      // 0443: "Recebemos o seu teste" sai uma vez só (na passagem para este passo); aceno não repete nem chama pessoa
      if (l.cortesia) return calada;
      if (l.duvida || !l.entendeu) return paraPessoa("Mensagem depois do teste");
      return calada;
    case "cpf":
      if (c.cpf) return { enviar: [], cpf: c.cpf };
      if (l.cortesia) return calada;
      if (l.intencao === "nao") return naoQuer;
      return paraPessoa(l.duvida ? "Dúvida na confirmação do CPF" : "Mensagem na confirmação do CPF");
    case "nascimento":
      if (c.nascimento) return { enviar: [], nascimento: c.nascimento };
      if (l.cortesia) return calada;
      if (l.intencao === "nao") return naoQuer;
      return paraPessoa(l.duvida ? "Dúvida na confirmação da data de nascimento" : "Mensagem na confirmação da data de nascimento");
    case "recusada":
      if (l.cortesia && !l.revisao) return calada; // "ok" depois da recusa não é pedido de revisão
      if (l.revisao || l.intencao === "sim") return { enviar: [{ tipo: "texto", texto: TEXTO.revisaoRecebida(c.nome) }], revisao: true };
      return paraPessoa("Mensagem depois da recusa");
    case "aprovada":
      if (l.cortesia) return calada;
      return paraPessoa("Aprovada mandou mensagem");
    default:
      if (l.cortesia) return calada;
      return paraPessoa("Mensagem fora do roteiro");
  }
}
