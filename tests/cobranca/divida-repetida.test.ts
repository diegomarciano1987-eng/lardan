import { describe, expect, it } from "vitest";
import { motivoDaDecisao, opcoesDividaRepetida, type DividaRepetida } from "@/lib/divida-repetida";

// Caso real relatado pelo Daniel (04/12/2026): fiado de R$ 828,64 com R$ 194,00 pagos (saldo R$ 634,64),
// a mesma cobrança repetida de R$ 728,64 e a fatura nova de R$ 813,20.
const t = (numero: string, venc: string, valor: number, saldo = valor) =>
  ({ title_id: numero, numero, descricao: null, installment_id: `i-${numero}`, vencimento: venc, valor_cents: valor, saldo_cents: saldo });
const caso: DividaRepetida = {
  antigo: { ...t("2026-024750", "2026-10-26", 82864, 63464), pago_cents: 19400 },
  repetido: t("2026-027108", "2026-10-26", 72864),
  novo: t("2026-027109", "2026-12-05", 81320),
  outros_abertos_cents: 0, pode_abater_no_novo: true, porque_nao: null,
};
const fica = (c: DividaRepetida, d: string) => opcoesDividaRepetida(c).find((o) => o.decisao === d)!;

describe("aviso de dívida repetida: quanto ela fica devendo em cada escolha", () => {
  it("pagamento fica no fiado antigo: deve só a fatura nova, R$ 813,20", () => {
    expect(fica(caso, "manter_no_antigo").fica_devendo_cents).toBe(81320);
  });
  it("pagamento abatido da fatura nova: deve R$ 619,20", () => {
    expect(fica(caso, "abater_no_novo").fica_devendo_cents).toBe(61920);
  });
  it("dívidas diferentes: sai só a repetida e ficam R$ 634,64 + R$ 813,20", () => {
    expect(fica(caso, "so_repetida").fica_devendo_cents).toBe(63464 + 81320);
  });
  it("sem fatura nova única, só dá para tirar a cobrança repetida", () => {
    const semNova = { ...caso, novo: null, pode_abater_no_novo: false };
    expect(fica(semNova, "manter_no_antigo").disponivel).toBe(false);
    expect(fica(semNova, "abater_no_novo").disponivel).toBe(false);
    expect(fica(semNova, "so_repetida").disponivel).toBe(true);
    expect(fica(semNova, "so_repetida").fica_devendo_cents).toBe(63464);
  });
  it("pagamento que não veio de conciliação simples não é movido, e o motivo aparece", () => {
    const travado = { ...caso, pode_abater_no_novo: false, porque_nao: "O pagamento não veio de uma conciliação simples do extrato: mova pela ficha do título." };
    const o = fica(travado, "abater_no_novo");
    expect(o.disponivel).toBe(false);
    expect(o.porque_nao).toContain("conciliação simples");
  });
  it("o motivo registrado cita os títulos, os valores e cabe no limite da rotina oficial", () => {
    const m = motivoDaDecisao(caso, "manter_no_antigo", "confirmado com a consultora");
    expect(m).toContain("2026-024750");
    expect(m).toContain("2026-027109");
    expect(m).toContain("813,20");
    expect(m).toContain("194,00");
    expect(m).toContain("confirmado com a consultora");
    expect(m.length).toBeLessThanOrEqual(280);
  });
});
