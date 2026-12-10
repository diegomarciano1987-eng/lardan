import { describe, expect, it } from "vitest";
import { decidirConferencia, nomeConfere, type LeituraDocumentos } from "./documentos-ia";

const cadastro = { nome: "Maria Aparecida da Silva Souza", cpf: "529.982.247-25", cidade: "Londrina", uf: "PR" };
const boa = (): LeituraDocumentos => ({
  documento: { legivel: true, tem_foto: true, nome_lido: "MARIA APARECIDA DA SILVA SOUZA", cpf_lido: "52998224725", parece_original: true },
  comprovante: { legivel: true, eh_comprovante: true, titular_lido: "MARIA APARECIDA DA SILVA SOUZA", cidade_lida: "LONDRINA", uf_lida: "PR" },
  selfie: { tem_rosto: true, segura_documento: true, mesma_pessoa: "sim" },
});

describe("0435 — conferência automática dos documentos", () => {
  it("documento com foto, nome e CPF batendo: confere sozinha, sem avisos", () => {
    const r = decidirConferencia(boa(), cadastro);
    expect(r).toMatchObject({ resultado: "aprovado", motivos: [], avisos: [], nome_confere: true, cpf_confere: true });
  });
  it("CPF diferente nunca confere sozinho: vai para uma pessoa", () => {
    const l = boa(); l.documento.cpf_lido = "111.444.777-35";
    const r = decidirConferencia(l, cadastro);
    expect(r.resultado).toBe("revisao");
    expect(r.cpf_confere).toBe(false);
    expect(r.motivos.join(" ")).not.toMatch(/\d{3}/);
  });
  it("CPF ilegível vai para uma pessoa", () => {
    const l = boa(); l.documento.cpf_lido = "";
    expect(decidirConferencia(l, cadastro).motivos).toContain("Não deu para ler o CPF no documento.");
  });
  it("nome de outra pessoa vai para uma pessoa", () => {
    const l = boa(); l.documento.nome_lido = "Joana Pereira Lima";
    expect(decidirConferencia(l, cadastro)).toMatchObject({ resultado: "revisao", nome_confere: false });
  });
  it("aceita acento, maiúsculas e sobrenome a menos", () => {
    expect(nomeConfere("Cínthia Regina Fiamengo", "CINTHIA R FIAMENGO")).toBe(true);
    expect(nomeConfere("Maria Souza", "Maria de Souza Lima")).toBe(true);
    expect(nomeConfere("Maria Souza", "Mariana Souza")).toBe(false);
  });
  it("selfie em que não dá para ter certeza do rosto não trava sozinha", () => {
    const l = boa(); l.selfie.mesma_pessoa = "incerto";
    expect(decidirConferencia(l, cadastro)).toMatchObject({ resultado: "aprovado", avisos: [] });
  });
});

describe("0511 — só nome e CPF seguram; o resto é aviso", () => {
  it("comprovante em nome de outra pessoa: passa e avisa a equipe (Daniel, 10/12)", () => {
    const l = boa(); l.comprovante.titular_lido = "JOSE CARLOS PEREIRA";
    const r = decidirConferencia(l, cadastro);
    expect(r.resultado).toBe("aprovado");
    expect(r.motivos).toEqual([]);
    expect(r.avisos).toEqual(["O comprovante de residência está no nome de outra pessoa."]);
    expect(r.avisos.join(" ")).not.toMatch(/jose|pereira/i);
  });
  it("comprovante sem nome legível não gera aviso de titular", () => {
    const l = boa(); l.comprovante.titular_lido = "";
    expect(decidirConferencia(l, cadastro)).toMatchObject({ resultado: "aprovado", avisos: [] });
  });
  it("comprovante de outra cidade, ilegível ou que não é conta: passa com aviso", () => {
    for (const mexer of [
      (l: LeituraDocumentos) => { l.comprovante.cidade_lida = "Maringá"; },
      (l: LeituraDocumentos) => { l.comprovante.eh_comprovante = false; },
      (l: LeituraDocumentos) => { l.comprovante.legivel = false; },
    ]) {
      const l = boa(); mexer(l);
      const r = decidirConferencia(l, cadastro);
      expect(r.resultado).toBe("aprovado");
      expect(r.avisos.length).toBe(1);
    }
  });
  it("documento sem foto visível, com cara de cópia, ou selfie sem o documento: passa com aviso", () => {
    for (const mexer of [
      (l: LeituraDocumentos) => { l.documento.tem_foto = false; },
      (l: LeituraDocumentos) => { l.documento.parece_original = false; },
      (l: LeituraDocumentos) => { l.selfie.segura_documento = false; },
      (l: LeituraDocumentos) => { l.selfie.tem_rosto = false; },
    ]) {
      const l = boa(); mexer(l);
      const r = decidirConferencia(l, cadastro);
      expect(r.resultado).toBe("aprovado");
      expect(r.avisos.length).toBe(1);
    }
  });
  it("continua segurando: documento ilegível e selfie claramente de outra pessoa", () => {
    const a = boa(); a.documento.legivel = false;
    expect(decidirConferencia(a, cadastro).resultado).toBe("revisao");
    const b = boa(); b.selfie.mesma_pessoa = "nao";
    expect(decidirConferencia(b, cadastro)).toMatchObject({ resultado: "revisao", motivos: ["A pessoa da selfie parece diferente da foto do documento."] });
  });
  it("a frente da casa não faz mais parte da conferência", () => {
    expect(Object.keys(decidirConferencia(boa(), cadastro).itens).sort()).toEqual(["comprovante", "documento", "selfie"]);
  });
});
