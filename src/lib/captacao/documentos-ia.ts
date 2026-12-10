/**
 * 0435 — Conferência automática dos documentos da candidata já aprovada no crédito.
 * A IA só LÊ as fotos; quem decide é a regra abaixo (testada). Nunca recusa: ou confere, ou pede o olhar de uma pessoa.
 * O que fica guardado são só os "sim/não", os motivos e os avisos em frase; CPF e nome lidos nunca são gravados.
 *
 * 0511 (Diego/Daniel, 10/12/2026): são 3 fotos (documento, comprovante de residência e selfie); a frente da casa saiu.
 * Só SEGURA a candidata o que toca a identidade: documento ilegível, nome ou CPF que não batem com o cadastro,
 * ou selfie de outra pessoa. Todo o resto (comprovante em nome de outra pessoa, de outra cidade ou ilegível,
 * selfie sem o documento, documento com cara de cópia) vira AVISO para a equipe e o contrato sai do mesmo jeito.
 */
export type LeituraDocumentos = {
  documento: { legivel: boolean; tem_foto: boolean; nome_lido: string; cpf_lido: string; parece_original: boolean };
  comprovante: { legivel: boolean; eh_comprovante: boolean; titular_lido: string; cidade_lida: string; uf_lida: string };
  selfie: { tem_rosto: boolean; segura_documento: boolean; mesma_pessoa: "sim" | "nao" | "incerto" };
};
export type Cadastro = { nome: string; cpf: string; cidade: string; uf: string };
export type Conferencia = {
  resultado: "aprovado" | "revisao";
  /** O que segura a candidata até uma pessoa olhar. */
  motivos: string[];
  /** O que a equipe precisa saber, sem segurar a candidata. */
  avisos: string[];
  itens: { documento: boolean; comprovante: boolean; selfie: boolean };
  nome_confere: boolean;
  cpf_confere: boolean;
};

const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
export const limpar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
const partes = (s: string) => limpar(s).split(" ").filter((p) => p.length > 1 && !PARTICULAS.has(p));

/** Mesmo primeiro nome e pelo menos mais um sobrenome em comum (documento antigo pode ter nome de solteira ou abreviado). */
export function nomeConfere(cadastro: string, lido: string) {
  const a = partes(cadastro);
  const b = partes(lido);
  if (a.length < 2 || b.length < 2 || a[0] !== b[0]) return false;
  const resto = new Set(b.slice(1));
  return a.slice(1).some((p) => resto.has(p));
}

export const cpfConfere = (cadastro: string, lido: string) => {
  const a = cadastro.replace(/\D/g, "");
  return a.length === 11 && a === lido.replace(/\D/g, "");
};

export function decidirConferencia(l: LeituraDocumentos, c: Cadastro): Conferencia {
  const motivos: string[] = [];
  const avisos: string[] = [];
  const nome = nomeConfere(c.nome, l.documento.nome_lido);
  const cpf = cpfConfere(c.cpf, l.documento.cpf_lido);

  // Identidade: é o que segura.
  let documento = true;
  if (!l.documento.legivel) { documento = false; motivos.push("Documento com foto ilegível."); }
  else {
    if (!nome) { documento = false; motivos.push("O nome do documento não bate com o do cadastro."); }
    if (!cpf) { documento = false; motivos.push(l.documento.cpf_lido.replace(/\D/g, "").length === 11 ? "O CPF do documento não bate com o do cadastro." : "Não deu para ler o CPF no documento."); }
    if (!l.documento.tem_foto) avisos.push("O documento enviado não mostra a foto da pessoa.");
    if (!l.documento.parece_original) avisos.push("O documento parece cópia de tela ou imagem alterada.");
  }

  // Comprovante de residência: sempre pedido, nunca segura (Daniel, 10/12).
  let comprovante = true;
  if (!l.comprovante.legivel || !l.comprovante.eh_comprovante) { comprovante = false; avisos.push("O comprovante de residência não está legível ou não é uma conta/correspondência."); }
  else {
    if (l.comprovante.titular_lido.trim() && !nomeConfere(c.nome, l.comprovante.titular_lido)) avisos.push("O comprovante de residência está no nome de outra pessoa.");
    if (l.comprovante.cidade_lida && limpar(l.comprovante.cidade_lida) !== limpar(c.cidade)) {
      avisos.push(`O comprovante é de outra cidade (${l.comprovante.cidade_lida.slice(0, 40)}${l.comprovante.uf_lida ? `/${l.comprovante.uf_lida.slice(0, 2)}` : ""}).`);
    }
  }

  let selfie = true;
  if (l.selfie.tem_rosto && l.selfie.mesma_pessoa === "nao") { selfie = false; motivos.push("A pessoa da selfie parece diferente da foto do documento."); }
  else if (!l.selfie.tem_rosto || !l.selfie.segura_documento) { selfie = false; avisos.push("A selfie não mostra o rosto junto com o documento."); }

  return { resultado: motivos.length ? "revisao" : "aprovado", motivos, avisos, itens: { documento, comprovante, selfie }, nome_confere: nome, cpf_confere: cpf };
}
