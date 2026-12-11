/** 0492 — Estoque comercial (sacolas, embalagens, brindes): só controle, sem cobrança. Tudo por RPC protegida. */
import { supabase } from "@/integrations/supabase/client";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw error;
  return data as T;
}

export const TIPOS_COMERCIAL: Record<string, string> = {
  sacola: "Sacola", embalagem: "Embalagem", caixa: "Caixinha", brinde: "Brinde", impresso: "Impresso", outro: "Outro",
};
export const TIPO_MOV_COMERCIAL: Record<string, string> = {
  entrada: "Entrada", consumo: "Enviado em maleta", ajuste: "Ajuste de contagem", estorno: "Estorno",
};

export interface ItemComercial {
  id: string; codigo: string; nome: string; tipo: string; unidade: string; saldo: number; minimo: number; ativo: boolean;
  observacao: string | null; custo_medio_cents: number | null; valor_estoque_cents: number | null; enviado_30d: number; ultima_entrada: string | null;
}
export interface ListaComercial { pode_gerir: boolean; pode_ajustar: boolean; ve_custo: boolean; itens: ItemComercial[] }
export interface MovimentoComercial {
  id: string; created_at: string; tipo: string; quantidade: number; saldo_apos: number; fornecedor: string | null; documento: string | null;
  observacao: string | null; cycle_id: string | null; party_id: string | null; item_codigo: string; item: string; unidade: string;
  custo_unit_cents: number | null; maleta: string | null; remessa: number | null; pessoa: string | null; pessoa_codigo: string | null;
  autor: string | null; estornado: boolean;
}
export interface ComercialDaMaleta {
  pode_adicionar: boolean; ve_custo: boolean;
  enviados: { id: string; created_at: string; item_id: string; item: string; codigo: string; unidade: string; quantidade: number; observacao: string | null; custo_cents: number | null; autor: string | null; estornado: boolean }[];
  disponiveis: { id: string; codigo: string; nome: string; tipo: string; unidade: string; saldo: number }[];
}
export interface ConsumoComercial {
  ve_custo: boolean; total_itens: number; total_custo_cents: number | null;
  por_item: { item: string; codigo: string; unidade: string; quantidade: number; custo_cents: number | null }[];
  linhas: { id: string; created_at: string; item: string; codigo: string; unidade: string; quantidade: number; custo_cents: number | null; cycle_id: string | null; maleta: string | null; remessa: number | null; observacao: string | null; estornado: boolean; autor: string | null }[];
}

export const comercialItens = (busca: string, inativos: boolean) => rpc<ListaComercial>("comercial_itens_lista", { _busca: busca || null, _inativos: inativos });
export const comercialItemSalvar = (id: string | null, dados: { nome: string; tipo: string; unidade: string; minimo: number; observacao: string; ativo?: boolean }) =>
  rpc<{ id: string; codigo: string }>("comercial_item_salvar", { _id: id, _dados: dados });
export const comercialEntrada = (p: { item: string; qtd: number; custoCents: number; fornecedor: string; documento: string; obs: string; chave: string }) =>
  rpc<{ movimento: string; repetida: boolean; saldo: number }>("comercial_entrada", { _item: p.item, _qtd: p.qtd, _custo_unit_cents: p.custoCents, _fornecedor: p.fornecedor, _documento: p.documento, _obs: p.obs, _chave: p.chave });
export const comercialAjuste = (item: string, contado: number, motivo: string) =>
  rpc<{ sem_diferenca?: boolean; saldo: number; diferenca?: number }>("comercial_ajuste", { _item: item, _contado: contado, _motivo: motivo });
export const comercialMovimentos = (item: string | null) => rpc<MovimentoComercial[]>("comercial_movimentos_lista", { _item: item, _limite: 300 });
export const comercialDaMaleta = (cycle: string) => rpc<ComercialDaMaleta>("comercial_maleta_ler", { _cycle: cycle });
export const comercialAdicionarNaMaleta = (cycle: string, itens: { item_id: string; quantidade: number }[], obs: string, chave: string) =>
  rpc<{ repetida: boolean; itens?: number; quantidade?: number }>("comercial_maleta_adicionar", { _cycle: cycle, _itens: itens, _obs: obs, _chave: chave });
export const comercialEstornarDaMaleta = (movimento: string, motivo: string) => rpc<{ estorno: string }>("comercial_maleta_estornar", { _movimento: movimento, _motivo: motivo });
export const consumoComercial = (party: string) => rpc<ConsumoComercial>("consultora_consumo_comercial", { _party: party });

/** "12,50" → 1250 centavos; vazio → 0. */
export function centavos(texto: string): number {
  const limpo = texto.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number(limpo);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

/** 0529 — produto do cadastro marcado como item do Estoque comercial. */
export interface ProdutoComercial {
  ligado: boolean; pode: boolean; saldo_produto: number; a_caminho: number;
  item: { id: string; codigo: string; saldo: number; ativo: boolean; tipo: string } | null;
  trazido?: number; devolvido?: number;
}
export const produtoComercialLer = (product: string) => rpc<ProdutoComercial>("produto_estoque_comercial_ler", { _product: product });
export const produtoComercialDefinir = (product: string, ligado: boolean) =>
  rpc<ProdutoComercial>("produto_estoque_comercial_definir", { _product: product, _ligado: ligado });
export const comercialProdutos = () => rpc<{ product_id: string; item_id: string; codigo: string; saldo: number }[]>("comercial_produtos");
