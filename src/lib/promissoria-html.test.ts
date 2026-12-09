import { describe, expect, it } from "vitest";
import { htmlPromissoria, type DocConsultora } from "./promissoria-html";

const doc: DocConsultora = {
  nome: "Consultora Teste",
  doc: "123.456.789-00",
  rg: null,
  praca: null,
  endereco: "Rua das Flores",
  bairro: "Centro",
  cidade: "Ibiporã - PR",
  cep: "86200-000",
  whatsapp: null,
  vencimento: "2027-01-10",
};

describe("promissória com dados do cadastro", () => {
  it("mantém os dados normais legíveis", () => {
    const html = htmlPromissoria(doc, 12345, "MAL-00001");
    expect(html).toContain("Consultora Teste");
    expect(html).toContain("Rua das Flores");
    expect(html).toContain("MAL-00001");
  });

  it("neutraliza tags e eventos em todos os campos livres", () => {
    const ataque = `<img src=x onerror="window.__invadido=true"><script>window.__invadido=true</script>`;
    const html = htmlPromissoria({
      ...doc,
      nome: ataque,
      endereco: ataque,
      bairro: ataque,
      cidade: ataque,
      cep: ataque,
      doc: ataque,
    }, 12345, ataque);

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain('onerror="');
    expect(html).toContain("&lt;img src=x onerror=&quot;");
    expect(html).toContain("&lt;script&gt;");
  });
});
