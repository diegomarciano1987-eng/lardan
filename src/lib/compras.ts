/**
 * 0462 — Estoque › Notas fiscais (SEFAZ) e Pedidos de compra. Leitura e escrita pelas rpc da 0462;
 * a conversa com a Focus fica no servidor (src/lib/compras/notas.functions.ts).
 */
import { supabase } from "@/integrations/supabase/client";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

export type StatusNota = "aguardando_xml" | "nova" | "em_pedido" | "concluida" | "ignorada";
export type StatusPedido = "rascunho" | "aguardando" | "parcial" | "concluido" | "cancelado";

export interface NotaLinha {
  id: string; chave: string; numero: string | null; serie: string | null; data_emissao: string | null; emitente_nome: string | null;
  emitente_razao: string | null; emitente_cnpj: string | null; valor_cents: number; situacao: string; manifestacao: string | null; completa: boolean;
  status: StatusNota; itens: number; origem: "sefaz" | "upload"; pedido_id: string | null; pedido: string | null; pedido_status: StatusPedido | null;
  ignorada_motivo: string | null; recebida_em: string;
}
export interface Notas {
  linhas: NotaLinha[];
  totais: Record<string, number>;
  sincronizacao: { ultimo_sync_em: string | null; ultimo_status: string | null; ultima_mensagem: string | null; executando: boolean; pode_sincronizar: boolean; data_corte?: string | null };
}
export interface NotaItem {
  numero: number; codigo: string | null; ean: string | null; descricao: string; ncm: string | null; cfop: string | null; unidade: string | null;
  quantidade: number; valor_unitario: number; valor_total: number; desconto: number; info_adicional: string | null;
  sugestao: { variant_id: string; product_id: string; produto: string; variante: string; como: "memoria" | "referencia_fornecedor" | "codigo_barras"; referencia: string | null } | null;
}
export interface NotaDetalhe {
  id: string; chave: string; numero: string | null; serie: string | null; data_emissao: string | null; emitente_nome: string | null; emitente_cnpj: string | null;
  emitente: Record<string, string | null> | null; valor_cents: number; situacao: string; manifestacao: string | null; completa: boolean; status: StatusNota;
  origem: string; totais: Record<string, number | string | null> | null; duplicatas: { numero: string | null; vencimento: string | null; valor: number }[] | null;
  itens: NotaItem[]; tem_xml: boolean; ignorada_motivo: string | null; fornecedor: { id: string; nome: string } | null;
  pedido: { id: string; codigo: string; status: StatusPedido } | null;
  /** última ciência da operação desta nota: enviada, fora_do_prazo (SEFAZ recusa depois de 10 dias) ou erro */
  ciencia: { status: string; em: string } | null;
}
export interface PedidoItem {
  id: string; posicao: number; descricao: string; quantidade: number; qtd_recebida: number; custo_unit_cents: number | null; variant_id: string | null;
  product_id: string | null; produto: string | null; variante: string | null; referencia: string | null; barcode: string | null; preco_cents: number | null;
  custo_atual_cents: number | null; nfe_item: number | null; nfe_codigo: string | null; nfe_descricao: string | null; nfe_ean: string | null;
  nfe_ncm: string | null; nfe_unidade: string | null; nfe_quantidade: number | null; nfe_valor_unit_cents: number | null; observacao: string | null;
}
export interface Pedido {
  id: string; codigo: string; numero: number; status: StatusPedido; previsao: string | null; observacao: string | null; criado_em: string; criado_por: string | null;
  confirmado_em: string | null; concluido_em: string | null; concluido_com_faltas: boolean; cancelado_em: string | null; cancelado_motivo: string | null;
  ve_custo: boolean; pode_operar: boolean; pode_produto: boolean; pode_receber: boolean;
  fornecedor: { id: string; nome: string; cnpj: string | null } | null; local: { id: string; nome: string } | null;
  nota: { id: string; numero: string | null; serie: string | null; chave: string; data_emissao: string | null; valor_cents: number; emitente_nome: string | null; situacao: string } | null;
  itens: PedidoItem[];
  recebimentos: { id: string; em: string; por: string | null; local: string | null; nota: string | null; pecas: number; valor_cents: number | null }[];
  totais: { itens: number; pecas: number; recebidas: number; sem_produto: number; sem_custo: number; valor_cents: number | null; valor_nota_cents: number | null };
}
export interface PedidoLinha {
  id: string; codigo: string; status: StatusPedido; fornecedor: string | null; nota: string | null; itens: number; pecas: number; recebidas: number;
  valor_cents: number | null; previsao: string | null; criado_em: string; concluido_em: string | null;
}
export interface ProdutoLinha {
  id: string; nome: string; status: string; referencia: string | null; ref_fornecedor: string | null; categoria: string | null; fornecedor: string | null;
  saldo: number; a_caminho: number; preco_cents: number | null; custo_cents: number | null; ultima_compra: string | null; revisar: boolean; variant_id: string | null;
}
export interface ItemSalvar {
  id?: string | undefined; variant_id: string | null; descricao: string; quantidade: number; custo_unit_cents?: number | null | undefined; observacao?: string | null | undefined;
}

export const notasLista = (f: { de?: string | null; ate?: string | null; status?: string | null; busca?: string }) =>
  rpc<Notas>("nfe_recebidas_lista", { _de: f.de ?? null, _ate: f.ate ?? null, _status: f.status ?? null, _busca: f.busca?.trim() || null });
export const notaDetalhe = (id: string) => rpc<NotaDetalhe>("nfe_recebida_detalhe", { _id: id });
export const notaXml = (id: string) => rpc<string>("nfe_recebida_xml", { _id: id });
export const notaIgnorar = (id: string, motivo: string) => rpc<void>("nfe_recebida_ignorar", { _id: id, _motivo: motivo });
export const notaReativar = (id: string) => rpc<void>("nfe_recebida_reativar", { _id: id });

export const pedidosLista = (status: string | null, busca: string) =>
  rpc<{ linhas: PedidoLinha[]; totais: Record<string, number | null>; ve_custo: boolean }>("pedidos_compra_lista", { _status: status, _busca: busca.trim() || null });
export const pedidoDetalhe = (id: string) => rpc<Pedido>("pedido_compra_detalhe", { _id: id });
export const pedidoSalvar = (p: { id?: string; supplier_id?: string | null; local_id?: string | null; previsao?: string | null; observacao?: string | null; itens?: ItemSalvar[] }) =>
  rpc<Pedido>("pedido_compra_salvar", { _p: p });
export const pedidoDaNota = (nfe: string) => rpc<Pedido>("pedido_compra_da_nota", { _nfe: nfe });
export const pedidoLigarNota = (pedido: string, nfe: string) => rpc<Pedido>("pedido_compra_ligar_nota", { _pedido: pedido, _nfe: nfe });
export const pedidoConfirmar = (id: string) => rpc<Pedido>("pedido_compra_confirmar", { _id: id });
export const pedidoCancelar = (id: string, motivo: string) => rpc<Pedido>("pedido_compra_cancelar", { _id: id, _motivo: motivo });
export const pedidoItemNovoProduto = (item: string, p: { nome: string; categoria_id?: string | null; preco_cents?: number | null; referencia_fornecedor?: string | null }) =>
  rpc<Pedido>("pedido_compra_item_novo_produto", { _item: item, _p: p });
export const pedidoReceber = (a: { pedido: string; local: string | null; itens: { item_id: string; quantidade: number; custo_unit_cents?: number | null }[]; chave: string; nota?: string | null; concluir: boolean }) =>
  rpc<Pedido>("pedido_compra_receber", { _pedido: a.pedido, _local: a.local, _itens: a.itens, _chave: a.chave, _nota: a.nota ?? null, _concluir: a.concluir });

export const produtosEstoque = (busca: string, filtro: string, categoria: string | null) =>
  rpc<{ linhas: ProdutoLinha[]; totais: Record<string, number | null>; ve_custo: boolean }>("estoque_produtos_lista", { _busca: busca.trim() || null, _categoria: categoria, _filtro: filtro, _limite: 500 });

/** Fornecedores ativos para o campo do pedido. Por rotina protegida (stock.view): a tabela não tem leitura direta. */
export const fornecedoresOpcoes = () => rpc<{ id: string; name: string; tax_id: string | null }[]>("compras_fornecedores");

export const STATUS_NOTA: Record<StatusNota, { rotulo: string; tom: "success" | "warning" | "danger" | "info" | "neutral" }> = {
  aguardando_xml: { rotulo: "Aguardando XML", tom: "warning" },
  nova: { rotulo: "Nova · conferir", tom: "info" },
  em_pedido: { rotulo: "Em pedido", tom: "info" },
  concluida: { rotulo: "Concluída", tom: "success" },
  ignorada: { rotulo: "Ignorada", tom: "neutral" },
};
export const STATUS_PEDIDO: Record<StatusPedido, { rotulo: string; tom: "success" | "warning" | "danger" | "info" | "neutral" }> = {
  rascunho: { rotulo: "Rascunho", tom: "neutral" },
  aguardando: { rotulo: "Aguardando chegada", tom: "info" },
  parcial: { rotulo: "Chegou parte", tom: "warning" },
  concluido: { rotulo: "Concluído", tom: "success" },
  cancelado: { rotulo: "Cancelado", tom: "danger" },
};
export const COMO_SUGESTAO: Record<string, string> = {
  memoria: "vinculado antes neste fornecedor", referencia_fornecedor: "pela referência do fornecedor", codigo_barras: "pelo código de barras",
};
export const formatarCnpj = (c: string | null | undefined) => {
  const d = (c ?? "").replace(/\D/g, "");
  return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : c ?? "";
};
export const dataBR = (s?: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");
