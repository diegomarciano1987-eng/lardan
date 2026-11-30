import { describe, expect, it } from "vitest";
import { decidirConferencia, nomeConfere, type LeituraDocumentos } from "./documentos-ia";

const cadastro = { nome: "Maria Aparecida da Silva Souza", cpf: "529.982.247-25", cidade: "Londrina", uf: "PR" };
const boa = (): LeituraDocumentos => ({
  documento: { legivel: true, tem_foto: true, nome_lido: "MARIA APARECIDA DA SILVA SOUZA", cpf_lido: "52998224725", parece_original: true },
  comprovante: { legivel: true, eh_comprovante: true, cidade_lida: "LONDRINA", uf_lida: "PR" },
  selfie: { tem_rosto: true, segura_documento: true, mesma_pessoa: "sim" },
  fachada: { eh_frente_de_imovel: true },
});

describe("0435 — conferência automática dos documentos", () => {
  it("documento com foto, nome e CPF batendo: confere sozinha", () => {
    const r = decidirConferencia(boa(), cadastro);
    expect(r).toMatchObject({ resultado: "aprovado", motivos: [], nome_confere: true, cpf_confere: true });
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
  it("documento sem foto, selfie sem documento, fachada errada ou comprovante de outra cidade: pessoa olha", () => {
    for (const mexer of [
      (l: LeituraDocumentos) => { l.documento.tem_foto = false; },
      (l: LeituraDocumentos) => { l.documento.parece_original = false; },
      (l: LeituraDocumentos) => { l.selfie.segura_documento = false; },
      (l: LeituraDocumentos) => { l.selfie.mesma_pessoa = "nao"; },
      (l: LeituraDocumentos) => { l.fachada.eh_frente_de_imovel = false; },
      (l: LeituraDocumentos) => { l.comprovante.cidade_lida = "Maringá"; },
      (l: LeituraDocumentos) => { l.comprovante.eh_comprovante = false; },
    ]) { const l = boa(); mexer(l); expect(decidirConferencia(l, cadastro).resultado).toBe("revisao"); }
  });
  it("selfie em que não dá para ter certeza do rosto não trava sozinha", () => {
    const l = boa(); l.selfie.mesma_pessoa = "incerto";
    expect(decidirConferencia(l, cadastro).resultado).toBe("aprovado");
  });
});
