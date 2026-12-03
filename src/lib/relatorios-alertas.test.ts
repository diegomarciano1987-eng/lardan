import { describe, expect, it } from "vitest";
import { comissaoAbaixoDoMinimo, comissaoPctDaReceita, diasDeCaixa } from "./relatorios-alertas";

describe("alerta de comissão por % da receita (Daniel, 03/12/2026)", () => {
  it("avisa quando a comissão é zero e há receita", () => {
    expect(comissaoAbaixoDoMinimo(10_000_000, 0)).toBe(true);
  });
  it("avisa novembro: R$ 113 de comissão é 0,1% da receita, abaixo de 25%", () => {
    expect(comissaoPctDaReceita(11_300_000, 11_300)).toBeCloseTo(0.1, 1);
    expect(comissaoAbaixoDoMinimo(11_300_000, 11_300)).toBe(true);
  });
  it("não avisa quando a comissão está em 25% ou mais", () => {
    expect(comissaoAbaixoDoMinimo(10_000_000, 2_500_000)).toBe(false);
    expect(comissaoAbaixoDoMinimo(29_000_000, 9_000_000)).toBe(false);
  });
  it("não avisa mês sem receita", () => {
    expect(comissaoAbaixoDoMinimo(0, 0)).toBe(false);
  });
});

describe("cobertura de caixa conta todas as saídas", () => {
  it("o mesmo caixa cobre menos dias quando entram todas as saídas, não só as despesas", () => {
    const saldo = 38_000_00, dias = 30;
    expect(diasDeCaixa(saldo, 30_000_00, dias)).toBe(38);   // só despesas
    expect(diasDeCaixa(saldo, 95_000_00, dias)).toBe(12);   // todas as saídas
  });
  it("sem saídas não inventa número", () => {
    expect(diasDeCaixa(1000, 0, 30)).toBeNull();
  });
});
