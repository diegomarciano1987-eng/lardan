import { describe, expect, test } from "vitest";
import { foneBR, mensagemCobranca, tituloPraca, waLink } from "./rep-semana";

describe("0513 — app do representante (formatação)", () => {
  test("mensagem de cobrança do documento; vencido troca para 'que venceu em'", () => {
    expect(mensagemCobranca("KARINA ALVES", 12800, "2026-07-26", "https://asaas/x", false))
      .toBe("Oi, Karina! Tudo bem? Passando para lembrar do seu pagamento de R$ 128,00, com vencimento em 26/07/2026. Segue o link para pagar: https://asaas/x. Qualquer dúvida é só me chamar.");
    expect(mensagemCobranca("Karina", 100, "2026-07-26", "L", true)).toContain("que venceu em 26/07/2026");
  });
  test("telefone, praça e link do WhatsApp", () => {
    expect(foneBR("5543998031829")).toBe("(43) 9 9803-1829");
    expect(tituloPraca("CAMBÉ - IBIPORÃ")).toBe("Cambé - Ibiporã");
    expect(waLink("(43) 99803-1829", "oi")).toBe("https://wa.me/5543998031829?text=oi");
  });
});
