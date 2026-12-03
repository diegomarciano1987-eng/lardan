/** 0455 — conta do custo médio ponderado e do alerta de margem (sem banco). */
import { describe, expect, it } from "vitest";
import { custoMedioPonderado, margemSobreCusto, normalizarRefFornecedor, previaDaCompra, type ComprasResumo } from "@/lib/produto-compras";

const resumo = (r: Partial<ComprasResumo>): ComprasResumo => ({
  entradas: 0, quantidade_total: 0, valor_total_cents: 0, custo_medio_cents: null, ultimo_custo_cents: null, ultima_data: null,
  custo_atual_cents: null, preco_cents: null, margem: null, margem_minima: null, abaixo_da_margem: false, estoque_atual: 0,
  fornecedor_padrao_id: null, ...r,
});

describe("recompra do mesmo fornecedor", () => {
  it("custo médio = (qtd₁ × custo₁ + qtd₂ × custo₂) ÷ (qtd₁ + qtd₂)", () => {
    expect(custoMedioPonderado([{ quantidade: 10, custo_unit_cents: 2000 }, { quantidade: 30, custo_unit_cents: 3000 }])).toBe(2750);
    expect(custoMedioPonderado([])).toBeNull();
  });
  it("prévia soma a entrada nova às anteriores", () => {
    const p = previaDaCompra(resumo({ entradas: 1, quantidade_total: 10, valor_total_cents: 20000, preco_cents: 4990 }), 30, 3000);
    expect(p?.custoMedio).toBe(2750);
    expect(p?.margem).toBe(81.45);
  });
  it("na primeira entrada, o estoque que já existe entra pelo custo antigo", () => {
    const p = previaDaCompra(resumo({ custo_atual_cents: 1000, estoque_atual: 5 }), 5, 2000);
    expect(p?.custoMedio).toBe(1500);
    expect(p?.saldoAnterior).toBe(5);
  });
  it("alerta só quando há mínimo definido e a margem fica abaixo dele", () => {
    const base = { entradas: 1, quantidade_total: 10, valor_total_cents: 20000, preco_cents: 4990 };
    expect(previaDaCompra(resumo(base), 30, 3000)?.abaixo).toBe(false);
    expect(previaDaCompra(resumo({ ...base, margem_minima: 100 }), 30, 3000)?.abaixo).toBe(true);
    expect(previaDaCompra(resumo({ ...base, margem_minima: 80 }), 30, 3000)?.abaixo).toBe(false);
    expect(margemSobreCusto(null, 4990)).toBeNull();
  });
  it("referência do fornecedor é guardada em maiúsculas, sem espaços sobrando", () => {
    expect(normalizarRefFornecedor("  pi  00013 ")).toBe("PI 00013");
  });
});
