/**
 * 0455 — Recompra do mesmo fornecedor: referência do fornecedor, entradas de compra,
 * custo médio ponderado, margem mínima e cadastros ligados. Leitura e escrita só pelas
 * rotinas protegidas do banco; entrada de compra não mexe no estoque.
 */
import { supabase } from "@/integrations/supabase/client";

export interface CompraLinha {
  id: string;
  tipo: "compra" | "saldo_anterior";
  data: string;
  fornecedor_id: string | null;
  fornecedor: string | null;
  quantidade: number;
  custo_unit_cents: number;
  nota: string | null;
  observacao: string | null;
  custo_antes_cents: number | null;
  custo_depois_cents: number | null;
  margem_depois: number | null;
  margem_minima: number | null;
  abaixo_da_margem: boolean;
  lancado_por: string | null;
  lancado_em: string;
  estornada_em: string | null;
  estorno_motivo: string | null;
}

export interface ComprasResumo {
  entradas: number;
  quantidade_total: number;
  valor_total_cents: number;
  custo_medio_cents: number | null;
  ultimo_custo_cents: number | null;
  ultima_data: string | null;
  custo_atual_cents: number | null;
  preco_cents: number | null;
  margem: number | null;
  margem_minima: number | null;
  abaixo_da_margem: boolean;
  estoque_atual: number;
  fornecedor_padrao_id: string | null;
}

export interface ComprasProduto {
  resumo: ComprasResumo;
  linhas: CompraLinha[];
}

export interface CadastroLigado {
  id: string;
  nome: string;
  referencia: string | null;
  codigo_legado: string | null;
  status: string;
  preco_cents: number | null;
  criado_em: string;
  sem_estoque: boolean;
  estoque: number | null;
  custo_cents: number | null;
  entradas: number | null;
}

const chamar = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw error;
  return data as unknown as T;
};

export const lerCompras = (produtoId: string) => chamar<ComprasProduto>("produto_compras_ler", { _product: produtoId });

export const registrarCompra = (c: {
  produtoId: string;
  fornecedorId: string;
  data: string;
  quantidade: number;
  custoUnitCents: number;
  nota: string;
  observacao: string;
  chave: string;
}) =>
  chamar<ComprasProduto>("produto_compra_registrar", {
    _product: c.produtoId,
    _supplier: c.fornecedorId,
    _data: c.data,
    _quantidade: c.quantidade,
    _custo_unit_cents: c.custoUnitCents,
    _nota: c.nota,
    _observacao: c.observacao,
    _chave: c.chave,
  });

export const desfazerCompra = (compraId: string, motivo: string) =>
  chamar<ComprasProduto>("produto_compra_estornar", { _compra: compraId, _motivo: motivo });

export const salvarMargemMinima = (percent: number | null) =>
  chamar<number | null>("catalog_margem_minima_set", { _percent: percent });

export const buscarRefFornecedor = (ref: string, exceto: string | null) =>
  chamar<CadastroLigado[]>("produto_ref_fornecedor_buscar", { _ref: ref, ...(exceto ? { _exceto: exceto } : {}) });

export const definirRefFornecedor = (produtoId: string, ref: string) =>
  chamar<{ referencia_fornecedor: string | null; vinculados: CadastroLigado[] }>("produto_ref_fornecedor_definir", {
    _product: produtoId,
    _ref: ref,
  });

/** Como a referência do fornecedor é guardada: sem espaços nas pontas e em maiúsculas. */
export const normalizarRefFornecedor = (v: string) => v.replace(/\s+/g, " ").trim().toUpperCase();

/** Média ponderada: (qtd₁ × custo₁ + qtd₂ × custo₂) ÷ (qtd₁ + qtd₂). Mesma conta do banco. */
export function custoMedioPonderado(entradas: { quantidade: number; custo_unit_cents: number }[]): number | null {
  let qtd = 0;
  let valor = 0;
  for (const e of entradas) {
    if (!(e.quantidade > 0) || !(e.custo_unit_cents > 0)) continue;
    qtd += e.quantidade;
    valor += e.quantidade * e.custo_unit_cents;
  }
  return qtd > 0 ? Math.round(valor / qtd) : null;
}

/** Margem sobre o custo, como na ficha: (venda − custo) ÷ custo. */
export function margemSobreCusto(custoCents: number | null, vendaCents: number | null): number | null {
  if (!custoCents || custoCents <= 0 || !vendaCents || vendaCents <= 0) return null;
  return Math.round(((vendaCents - custoCents) / custoCents) * 10000) / 100;
}

/**
 * Prévia de uma entrada antes de gravar: custo médio que o produto passa a ter e se a
 * margem cai abaixo do mínimo. Na primeira entrada, as peças que já estão no estoque
 * entram na média pelo custo que o produto tinha.
 */
export function previaDaCompra(r: ComprasResumo, quantidade: number, custoUnitCents: number) {
  if (!(quantidade > 0) || !(custoUnitCents > 0)) return null;
  const base: { quantidade: number; custo_unit_cents: number }[] = [];
  let saldoAnterior = 0;
  if (r.entradas > 0) {
    base.push({ quantidade: r.quantidade_total, custo_unit_cents: r.valor_total_cents / r.quantidade_total });
  } else if ((r.custo_atual_cents ?? 0) > 0 && r.estoque_atual > 0) {
    saldoAnterior = r.estoque_atual;
    base.push({ quantidade: r.estoque_atual, custo_unit_cents: r.custo_atual_cents ?? 0 });
  }
  const custoMedio = custoMedioPonderado([...base, { quantidade, custo_unit_cents: custoUnitCents }]);
  const margem = margemSobreCusto(custoMedio, r.preco_cents);
  return {
    custoMedio,
    margem,
    saldoAnterior,
    abaixo: r.margem_minima != null && margem != null && margem < r.margem_minima,
  };
}
