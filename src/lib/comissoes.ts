/**
 * 0455 — Central de Comissões (Comissões · Acertos · Vendas) e Contabilidade.
 * Todo acerto de maleta é uma venda da Lardan: MAL-00738 → VEN-00738. Leitura pelas rpc da 0455.
 */
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { dataBR } from "@/lib/relatorios";

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

export interface FiltroCentral { de: string; ate: string; remessa: number | null; busca: string }

export interface LinhaComissao {
  party_id: string; consultora: string; codigo: string | null; praca: string | null; representante: string | null; vendas: number;
  remessas: string | null; vendido_cents: number; comissao_cents: number; comissao_paga_cents: number; comissao_a_liberar_cents: number;
  pct_medio: number | null; faixa_max: number | null; ultimo_acerto: string; saldo_cents?: number;
  /** 0466: conta a pagar da comissão em aberto (a Lardan deve à consultora) */
  comissao_a_pagar_cents?: number; pendentes?: number; fonte?: "cloud" | "smalldata";
}
export interface Comissoes {
  linhas: LinhaComissao[];
  totais: { consultoras: number; vendido_cents: number; comissao_cents: number; comissao_paga_cents: number; comissao_a_liberar_cents: number; comissao_a_pagar_cents?: number; pendentes?: number; pct_medio: number | null };
  por_mes: { mes: string; vendido_cents: number; comissao_cents: number }[];
  faixas: { min_cents: number; percentual: number }[];
}
export interface LinhaAcerto {
  data: string; consultora: string; codigo: string | null; praca: string | null; representante: string | null; remessa: number | null;
  vendas: string; itens: { venda: string; pre_baixa_id: string }[]; vendido_cents: number; comissao_cents: number; app_asaas_cents: number;
  adiantado_cents: number; a_pagar_cents: number; dinheiro_cents: number; cheque_compensado_cents: number; cheque_custodia_cents: number;
  cheque_devolvido_cents: number; pix_cents: number; cartao_cents: number; boleto_cents: number; outro_cents: number; saldo_cents: number;
  situacao: "quitado" | "em_aberto" | "cheque_a_compensar" | "nada_a_pagar"; origem: string | null; bipado_por: string | null;
  fechado_por: string | null; conferido_por: string | null; recebido_por: string | null;
}
export interface Acertos { linhas: LinhaAcerto[]; totais: Record<string, number> }
export interface LinhaVenda {
  fonte: "cloud" | "smalldata"; venda: string; maleta: string | null; cycle_id: string | null; pre_baixa_id: string | null; data: string;
  situacao: string; consultora: string; codigo: string | null; praca: string | null; representante: string | null; remessa: number | null;
  pecas_vendidas: number; vendido_cents: number; comissao_pct: number | null; comissao_cents: number | null; liquido_cents: number | null;
  app_asaas_cents: number | null; adiantado_cents: number | null; a_pagar_cents: number; saldo_cents: number | null; valor_fiscal_cents: number;
  nf: { numero: string | number | null; serie: string | number | null; status: string; ambiente: string; ref?: string; chave: string | null } | null;
}
export interface Vendas { linhas: LinhaVenda[]; totais: Record<string, number> }
export interface DetalheVenda {
  venda: Record<string, unknown> & { venda: string; maleta: string; consultora: string; cycle_id: string };
  itens: { produto: string; variante: string | null; referencia: string | null; qtd: number; enviada: number; app: number; preco_cents: number; total_cents: number; fiscal_unit_cents: number; fiscal_total_cents: number }[];
  recebimentos: { data: string; valor_cents: number; forma: string; conta: string | null; por: string | null }[];
  cheques: { numero: string; valor_cents: number; bom_para: string; situacao: string; emitente: string }[];
  notas: { operacao: string; numero: number | null; serie: number | null; status: string; ambiente: string; ref: string; chave: string | null; data: string; valor_cents: number }[];
  saldo_cents: number;
}
export interface LinhaNota {
  fonte: "cloud" | "smalldata"; ref: string | null; operacao: string; numero: string | null; serie: string | null; chave: string | null; status: string;
  ambiente: string; data: string; destinatario: string | null; cfop: string | null; maleta: string | null; venda: string | null; remessa: number | null;
  valor_cents: number; pecas: number; tem_xml: boolean; tem_danfe: boolean; anulada: boolean;
}
export interface Notas {
  linhas: LinhaNota[];
  totais: { notas: number; autorizadas: number; canceladas: number; com_problema: number; homologacao: number;
    por_operacao: { operacao: string; notas: number; valor_cents: number; pecas: number }[];
    por_cfop: { cfop: string; notas: number; valor_cents: number }[];
    por_mes: { mes: string; remessa: number | null; devolucao: number | null; venda: number | null; perda: number | null }[] };
}
export interface Movimento {
  data: string; tipo: "recebimento" | "pagamento"; valor_cents: number; estorno: boolean; conta_bancaria: string | null; titulo: string | null;
  documento: string | null; descricao: string; pessoa: string | null; conta_contabil: string | null; conta_contabil_nome: string | null;
  competencia: string | null; referencia: string | null;
}

const base = (f: FiltroCentral) => ({ _de: f.de, _ate: f.ate, _remessa: f.remessa, _busca: f.busca.trim() || null });
export const comissoesConsultoras = (f: FiltroCentral) => rpc<Comissoes>("comissoes_consultoras", base(f));
export const acertosResultado = (f: FiltroCentral) => rpc<Acertos>("acertos_resultado", base(f));
export const vendasLista = (f: FiltroCentral, fonte: "todas" | "cloud" | "smalldata", situacao: string | null) =>
  rpc<Vendas>("vendas_lista", { ...base(f), _fonte: fonte, _situacao: situacao });
export const vendaDetalhe = (preBaixa: string) => rpc<DetalheVenda>("venda_detalhe", { _pre_baixa: preBaixa });
export const contabNotas = (de: string, ate: string, operacao: string | null, busca: string, fonte: string) =>
  rpc<Notas>("contab_notas", { _de: de, _ate: ate, _operacao: operacao, _busca: busca.trim() || null, _fonte: fonte });
export const contabMovimentos = (de: string, ate: string) => rpc<Movimento[]>("contab_movimentos", { _de: de, _ate: ate });

export const OPERACAO: Record<string, string> = { remessa: "Remessa (5917/6917)", devolucao: "Retorno / devolução (1918/2918)", venda: "Venda (5114/6114)", perda: "Perda (5927/6949)" };
export const SITUACAO_ACERTO: Record<string, string> = { quitado: "Quitado", em_aberto: "Em aberto", cheque_a_compensar: "Cheque a compensar", nada_a_pagar: "Nada a pagar" };
export const SITUACAO_VENDA: Record<string, string> = {
  aguardando_pagamento: "A receber", aguardando_conferencia: "Paga · falta conferir", encerrada: "Encerrada", pendencia: "Pendência", fechada: "Fechada",
};
export const ORIGEM: Record<string, string> = { campo: "Representante (em campo)", balcao: "Lardan (balcão)" };

// ───── Exportação com várias abas (pacote do contador) ─────
export type ColunaPlanilha = { chave: string; titulo: string; tipo?: "brl" | "pct" | "data" };
export function planilhaVarias(nome: string, abas: { nome: string; colunas: ColunaPlanilha[]; linhas: Record<string, unknown>[] }[]) {
  const wb = XLSX.utils.book_new();
  for (const a of abas) {
    const dados = a.linhas.map((l) => Object.fromEntries(a.colunas.map((c) => {
      const v = l[c.chave];
      if (c.tipo === "brl" || c.tipo === "pct") return [c.titulo, v === null || v === undefined ? null : Number(v) / 100];
      if (c.tipo === "data") return [c.titulo, typeof v === "string" ? dataBR(v) : v];
      return [c.titulo, v];
    })));
    const ws = dados.length ? XLSX.utils.json_to_sheet(dados) : XLSX.utils.aoa_to_sheet([a.colunas.map((c) => c.titulo)]);
    const ref = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
    a.colunas.forEach((c, i) => {
      if (c.tipo !== "brl" && c.tipo !== "pct") return;
      for (let r = 1; r <= ref.e.r; r++) {
        const cel = ws[XLSX.utils.encode_cell({ r, c: i })];
        if (cel && typeof cel.v === "number") cel.z = c.tipo === "brl" ? '"R$" #,##0.00' : "0.0%";
      }
    });
    ws["!cols"] = a.colunas.map((c) => ({ wch: Math.max(10, c.titulo.length + 2) }));
    XLSX.utils.book_append_sheet(wb, ws, a.nome.slice(0, 31));
  }
  XLSX.writeFile(wb, `${nome}.xlsx`);
}

// ───── 0466: conferência da comissão no DRE e histórico do SmallData ─────
export interface ConferenciaDre {
  meses: { mes: string; automatica_cents: number; manual_no_dre_cents: number; manual_guardada_cents: number; smalldata_cents: number; venda_cloud_cents: number }[];
  pendentes: { chave: string; situacao: "erro" | "divergente"; erro: string | null; competencia: string | null; comissao_cents: number | null; atualizado_em: string }[];
  pode_reprocessar: boolean;
}
export const comissoesDreConferencia = (de: string, ate: string) => rpc<ConferenciaDre>("comissoes_dre_conferencia", { _de: de, _ate: ate });
export const acertoContabilReprocessar = (chave: string | null) => rpc<{ reprocessados: number; falhas: number }>("acerto_contabil_reprocessar", { _chave: chave });

export interface AcertoSmallData {
  fonte: "smalldata"; data: string; remessa: number; codcli: number; consultora: string; codigo: string | null; party_id: string | null; praca: string | null;
  representante: string | null; vendas: string | null; vendido_cents: number; comissao_cents: number | null; pago_cents: number; dinheiro_cents: number;
  cheque_cents: number; prazo_cents: number; boleto_cents: number; cartao_cents: number; pagamento_registrado: boolean; confiavel: boolean;
}
export interface SmallDataAcertos {
  linhas: AcertoSmallData[];
  totais: Record<string, number>;
  por_consultora: { party_id: string | null; codcli: number; consultora: string; codigo: string | null; praca: string | null; representante: string | null;
    acertos: number; remessas: string | null; vendido_cents: number; comissao_cents: number | null; pct_medio: number | null; sem_registro: number; ultimo_acerto: string }[];
}
export const smalldataAcertos = (f: FiltroCentral) => rpc<SmallDataAcertos>("smalldata_acertos", base(f));
