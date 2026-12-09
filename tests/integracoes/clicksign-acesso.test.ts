import { describe, expect, test } from "bun:test";
import { exigirMasterClicksign } from "@/lib/clicksign/acesso";

describe("Clicksign: situação da integração", () => {
  test("conta sem papel de Matriz não recebe configuração interna", () => {
    for (const master of [false, null, undefined, "true"]) {
      expect(() => exigirMasterClicksign(master)).toThrow("Sem permissão");
    }
  });

  test("Matriz pode ler a situação da integração", () => {
    expect(() => exigirMasterClicksign(true)).not.toThrow();
  });
});
