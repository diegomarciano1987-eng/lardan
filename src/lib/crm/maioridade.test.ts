import { describe, expect, it } from "vitest";
import { avaliarNascimento, conferirMaioridade, idadeEm } from "./maioridade";

const HOJE = "2026-12-02";

describe("maioridade no Seja Lardan", () => {
  it("recusa a data de quem tem 17 anos", () => {
    expect(avaliarNascimento("03/12/2008", HOJE)).toEqual({ estado: "menor", iso: null });
    expect(conferirMaioridade("2008-12-03", true, HOJE)).toBe("menor_idade");
  });

  it("aceita quem completa 18 anos hoje", () => {
    expect(idadeEm("2008-12-02", HOJE)).toBe(18);
    expect(avaliarNascimento("02/12/2008", HOJE)).toEqual({ estado: "ok", iso: "2008-12-02" });
    expect(conferirMaioridade("2008-12-02", true, HOJE)).toBe("ok");
  });

  it("não envia sem a declaração de maior de 18 anos, mesmo com data aceita", () => {
    expect(conferirMaioridade("1990-03-05", false, HOJE)).toBe("declaracao_maioridade_obrigatoria");
  });

  it("envia com data aceita e declaração marcada", () => {
    expect(conferirMaioridade("1990-03-05", true, HOJE)).toBe("ok");
  });

  it("não aceita data que não existe, futura ou incompleta", () => {
    expect(avaliarNascimento("31/02/1990", HOJE).estado).toBe("invalida");
    expect(avaliarNascimento("01/01/2030", HOJE).estado).toBe("invalida");
    expect(avaliarNascimento("05/03/19", HOJE).estado).toBe("incompleta");
    expect(conferirMaioridade("2030-01-01", true, HOJE)).toBe("nascimento_invalido");
  });
});
