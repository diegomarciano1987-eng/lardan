import { describe, expect, it } from "vitest";
import { partePixAcerto, validarDivisaoAcerto } from "../../src/lib/acerto-misto";
describe("divisão do acerto entre Pix e outra forma", () => {
  it("170 = 70 em dinheiro + 100 no Pix", () => { expect(partePixAcerto(17000,0,7000)).toBe(10000);expect(validarDivisaoAcerto(17000,0,7000)).toBeNull(); });
  it("cheque em custódia reserva 70 sem se tornar pagamento", () => { expect(partePixAcerto(17000,7000)).toBe(10000); });
  it("recusa parte maior que o saldo ou sem centavos inteiros", () => { expect(validarDivisaoAcerto(17000,0,17001)).not.toBeNull();expect(validarDivisaoAcerto(17000,0,70.1)).not.toBeNull(); });
  it("Pix respeita mínimo R$5", () => { expect(validarDivisaoAcerto(17000,0,16500)).toBeNull();expect(validarDivisaoAcerto(17000,0,16501)).not.toBeNull(); });
});
