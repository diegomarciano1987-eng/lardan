import { describe, expect, test } from "bun:test";
import { respostaDiscCompleta, selecionarDisc } from "@/lib/candidatura-teste/disc-selecao";

describe("seleção DISC", () => {
  test("trocar o Mais preserva o Menos em outra frase", () => {
    expect(selecionarDisc({ mais: "D", menos: "C" }, "mais", "I")).toEqual({ mais: "I", menos: "C" });
  });
  test("trocar o Menos preserva o Mais em outra frase", () => {
    expect(selecionarDisc({ mais: "I", menos: "C" }, "menos", "S")).toEqual({ mais: "I", menos: "S" });
  });
  test("a mesma frase nunca é Mais e Menos", () => {
    expect(selecionarDisc({ mais: "D", menos: "C" }, "menos", "D")).toEqual({ mais: null, menos: "D" });
    expect(selecionarDisc({ mais: "D", menos: "C" }, "mais", "C")).toEqual({ mais: "C", menos: null });
  });
  test("só avança com um Mais e um Menos distintos", () => {
    expect(respostaDiscCompleta({ mais: "I", menos: null })).toBeNull();
    expect(respostaDiscCompleta({ mais: null, menos: "D" })).toBeNull();
    expect(respostaDiscCompleta({ mais: "D", menos: "D" })).toBeNull();
    expect(respostaDiscCompleta({ mais: "I", menos: "D" })).toEqual({ mais: "I", menos: "D" });
  });
});