import { describe, expect, it } from "vitest";
import { etiquetaPedeAro } from "@/lib/anel-aro";

describe("anel sem aro pede o aro antes de imprimir a etiqueta (04/12/2026)", () => {
  it("anel sem aro definido na linha abre a escolha do aro", () => {
    expect(etiquetaPedeAro({ productId: "p1", nome: "AN SOLITARIO ZIRCONIA" })).toBe(true);
    expect(etiquetaPedeAro({ productId: "p1", nome: "Anel Gota", aro: null })).toBe(true);
  });
  it("linha que já é de um aro imprime direto, com o aro dela", () => {
    expect(etiquetaPedeAro({ productId: "p1", nome: "AN SOLITARIO ZIRCONIA", aro: "14" })).toBe(false);
  });
  it("anel ajustável ou aberto não tem aro e imprime direto", () => {
    expect(etiquetaPedeAro({ productId: "p1", nome: "AN AJUSTAVEL CORACAO" })).toBe(false);
    expect(etiquetaPedeAro({ productId: "p1", nome: "ANEL ABERTO FOLHA" })).toBe(false);
  });
  it("peça que não é anel imprime direto, como sempre", () => {
    expect(etiquetaPedeAro({ productId: "p1", nome: "BR ARGOLA 3CM" })).toBe(false);
    expect(etiquetaPedeAro(null)).toBe(false);
  });
});
