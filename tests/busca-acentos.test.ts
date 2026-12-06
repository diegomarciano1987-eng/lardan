import { describe, expect, it } from "vitest";
import { casaBusca, normalizar } from "@/lib/busca-maletas";

// Regra (Diego, 24/11/2026): toda busca ignora acento e maiúsculas e aceita as palavras em qualquer ordem.
describe("busca sem acento e sem diferença de maiúsculas", () => {
  it("'maria de fatima' acha 'Maria de Fátima'", () => {
    expect(casaBusca("maria de fatima", ["Maria de Fátima Souza"])).toBe(true);
  });
  it("tudo maiúsculo acha nome com acento", () => {
    expect(casaBusca("MARIA FÁTIMA", ["maria de fatima"])).toBe(true);
  });
  it("palavras fora de ordem", () => {
    expect(casaBusca("fatima maria", ["Maria de Fátima"])).toBe(true);
  });
  it("nome diferente não casa", () => {
    expect(casaBusca("fatima", ["Ana Paula"])).toBe(false);
  });
  it("normalizar remove acento e baixa a caixa", () => {
    expect(normalizar("JOÃO CONCEIÇÃO")).toBe("joao conceicao");
  });
});

// 0473 — telas que buscam direto no banco mandam as palavras já sem acento para o campo busca_txt.
import { filtroBuscaTxt, partesBusca } from "@/lib/busca-maletas";
describe("termo enviado ao banco (busca_txt)", () => {
  it("'Maria de Fátima FIAM' vira palavras sem acento e minúsculas", () => {
    expect(partesBusca("Maria de Fátima FIAM")).toEqual(["maria", "de", "fatima", "fiam"]);
  });
  it("'CORAÇÃO' e 'coracao' geram o mesmo filtro", () => {
    expect(filtroBuscaTxt("CORAÇÃO vazado")).toBe(filtroBuscaTxt("coracao vazado"));
    expect(filtroBuscaTxt("coracao vazado")).toBe("and(busca_txt.ilike.%coracao%,busca_txt.ilike.%vazado%)");
  });
  it("caracteres que quebram o filtro saem; termo vazio não filtra", () => {
    expect(partesBusca("a,b(c)%_")).toEqual(["a", "b", "c"]);
    expect(filtroBuscaTxt("  ")).toBeNull();
  });
});
