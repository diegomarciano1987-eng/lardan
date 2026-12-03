/**
 * 0450 — Central de Relatórios do Financeiro. Leitura via rel_* (migração 0450), que reaproveitam os motores
 * oficiais: base de vendas = SmallData fechado + acertos do Cloud; dinheiro = fin_overview / fin_dre_base /
 * cob_parcelas_abertas. Nenhuma conta é feita de novo no navegador além de formatação e variação %.
 */
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

// ─────────────── período e comparação ───────────────
export type Comparacao = "anterior" | "ano_passado";
export interface Filtros { de: string; ate: string; comparar: Comparacao; praca: string | null; rep: string | null }

const d = (s: string) => new Date(`${s}T12:00:00`);
const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
/** Período de comparação: o anterior de mesmo tamanho, ou o mesmo intervalo um ano antes. */
export function periodoComparacao(de: string, ate: string, modo: Comparacao) {
  if (modo === "ano_passado") {
    const a = d(de); a.setFullYear(a.getFullYear() - 1);
    const b = d(ate); b.setFullYear(b.getFullYear() - 1);
    return { cde: iso(a), cate: iso(b) };
  }
  const dias = Math.round((d(ate).getTime() - d(de).getTime()) / 864e5);
  const b = d(de); b.setDate(b.getDate() - 1);
  const a = new Date(b); a.setDate(a.getDate() - dias);
  return { cde: iso(a), cate: iso(b) };
}
/** Atalhos de período (além dos do Financeiro). */
export function atalho(chave: "30d" | "90d" | "trimestre" | "12m" | "ano_passado" | "mes_passado"): { de: string; ate: string } {
  const hoje = new Date();
  const h = iso(hoje);
  switch (chave) {
    case "30d": { const a = new Date(hoje); a.setDate(a.getDate() - 29); return { de: iso(a), ate: h }; }
    case "90d": { const a = new Date(hoje); a.setDate(a.getDate() - 89); return { de: iso(a), ate: h }; }
    case "trimestre": { const q = Math.floor(hoje.getMonth() / 3) * 3; return { de: iso(new Date(hoje.getFullYear(), q, 1)), ate: h }; }
    case "12m": { const a = new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1); return { de: iso(a), ate: h }; }
    case "mes_passado": return { de: iso(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)), ate: iso(new Date(hoje.getFullYear(), hoje.getMonth(), 0)) };
    case "ano_passado": return { de: `${hoje.getFullYear() - 1}-01-01`, ate: `${hoje.getFullYear() - 1}-12-31` };
  }
}

// ─────────────── tipos ───────────────
export interface KpisVenda {
  vendido_cents: number; enviado_cents: number; maletas: number; revendedoras: number; pecas_vendidas: number; pecas_enviadas: number;
  comissao_acertos_cents?: number; vendido_cloud_cents?: number; vendido_smalldata_cents?: number;
}
export interface MesSerie {
  mes: string; vendido_cents: number; enviado_cents: number; maletas: number; revendedoras: number; sell_through: number | null;
  recebido_cents: number; pago_cents: number; receita_cents: number; gastos_cents: number; resultado_cents: number; comissao_cents: number;
}
export interface Painel {
  periodo: { de: string; ate: string; cde: string; cate: string; hoje: string };
  vendas: KpisVenda; vendas_cmp: KpisVenda;
  financeiro: Record<string, number>; financeiro_cmp: Record<string, number>;
  dre: { receita_cents: number; deducoes_cents: number; custos_cents: number; despesas_cents: number; comissao_consultoras_cents: number; comissao_representantes_cents: number };
  dre_cmp: { receita_cents: number; deducoes_cents: number; custos_cents: number; despesas_cents: number };
  serie: MesSerie[];
  carteira: {
    carteira_cents: number; vencido_cents: number; maletas_perdidas_cents: number; vencido_sem_perdidas_cents: number;
    vencido_30_sem_perdidas_cents: number; carteira_sem_perdidas_cents: number; devedoras: number;
    faixas: { faixa: string; ordem: number; cents: number; perdidas_cents: number }[];
    origens: { origem: string; cents: number; vencido_cents: number | null }[] | null;
  };
  top_vendedoras: { nome: string; codigo: string | null; vendido_cents: number; maletas: number; sell_through: number | null }[];
  pracas: { praca: string; vendido_cents: number; maletas: number; sell_through: number | null }[];
  categorias: { categoria: string; qtd: number; valor_cents: number }[];
  top_produtos: { nome: string; referencia: string | null; categoria: string; qtd: number; valor_cents: number }[];
  estoque_rua: { cloud_cents: number; cloud_maletas: number; smalldata_cents: number; smalldata_maletas: number };
}
export type Criterio = "vendido" | "sell_through" | "maletas" | "ticket" | "pecas" | "crescimento";
export interface LinhaRanking {
  posicao: number; party_id: string | null; nome: string; codigo: string | null; praca: string | null; representante: string | null;
  maletas: number; enviado_cents: number; vendido_cents: number; sell_through: number | null; ticket_cents: number | null; pecas: number;
  ultimo_acerto: string; fontes: string; vendido_cmp_cents: number | null; crescimento_pct: number | null; posicao_cmp: number | null;
  participacao_pct: number | null; acumulado_pct: number | null;
}
export interface LinhaProduto {
  posicao: number; nome: string; referencia: string | null; categoria: string; qtd: number; valor_cents: number; vendedoras: number;
  preco_medio_cents: number | null; participacao_pct: number | null;
}
export interface LinhaConta {
  titulo: string | null; descricao: string; pessoa: string | null; conta: string | null; conta_nome: string | null; vencimento: string;
  parcela: number; valor_cents: number; saldo_cents: number; situacao: string; atraso: number; origem: string;
}
export interface Cobranca {
  recebido_por_origem: { origem: string; cents: number }[];
  recuperacao: { recebido_de_vencidos_cents: number; faixas: Record<string, number> };
  promessas: { quantidade: number; prometido_cents: number; por_status: Record<string, number> | null };
  asaas_suspeitas: { party_id: string | null; pessoa: string | null; cobrancas: number; asaas_cents: number; divida_cloud_cents: number; excesso_cents: number; sem_titulo_cents?: number; vencimentos: string }[];
  maiores_devedoras: { pessoa: string; vencido_cents: number; maior_atraso: number; parcelas: number }[];
}
export interface MesDre {
  mes: string; receita_cents: number; deducoes_cents: number; custos_cents: number; despesas_cents: number; resultado_cents: number;
  comissao_consultoras_cents: number; comissao_representantes_cents: number; comissao_pct_receita: number | null;
  comissao_calculada_acertos_cents: number; vendido_cloud_cents: number; alerta_comissao: boolean;
}

// ─────────────── chamadas ───────────────
const cmp = (f: Filtros) => periodoComparacao(f.de, f.ate, f.comparar);
export const relOpcoes = () => rpc<{ pracas: { id: string; nome: string }[]; representantes: { id: string; nome: string }[]; categorias: string[] }>("rel_opcoes", {});
export const relPainel = (f: Filtros) => {
  const c = cmp(f);
  return rpc<Painel>("rel_painel", { _de: f.de, _ate: f.ate, _cde: c.cde, _cate: c.cate, _praca: f.praca, _rep: f.rep });
};
export const relRanking = (f: Filtros, criterio: Criterio, limite: number, minMaletas: number) => {
  const c = cmp(f);
  return rpc<{ linhas: LinhaRanking[]; total: { vendedoras: number; vendido_cents: number } }>("rel_ranking_vendedoras", {
    _de: f.de, _ate: f.ate, _cde: c.cde, _cate: c.cate, _praca: f.praca, _rep: f.rep, _criterio: criterio, _limite: limite, _min_maletas: minMaletas,
  });
};
export const relProdutos = (f: Filtros, categoria: string | null, ordem: "qtd" | "valor", limite: number) =>
  rpc<{ linhas: LinhaProduto[]; categorias: { categoria: string; qtd: number; valor_cents: number; produtos: number }[] }>("rel_produtos", {
    _de: f.de, _ate: f.ate, _praca: f.praca, _rep: f.rep, _categoria: categoria, _ordem: ordem, _limite: limite,
  });
export const relContas = (direcao: "receivable" | "payable", de: string, ate: string, situacao: string, busca: string) =>
  rpc<{ linhas: LinhaConta[]; totais: { valor_cents: number; saldo_cents: number; vencido_cents: number; parcelas: number;
        por_conta: { conta: string; saldo_cents: number }[] | null; por_semana: { semana: string; saldo_cents: number }[] | null } }>(
    "rel_contas", { _direcao: direcao, _de: de, _ate: ate, _situacao: situacao, _busca: busca || null });
export const relCobranca = (de: string, ate: string) => rpc<Cobranca>("rel_cobranca", { _de: de, _ate: ate });
export const relDreMensal = (de: string, ate: string) => rpc<MesDre[]>("rel_dre_mensal", { _de: de, _ate: ate });

// ─────────────── formatação e exportação ───────────────
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const rotuloMes = (m: string) => `${MES[Number(m.slice(5, 7)) - 1] ?? m}/${m.slice(2, 4)}`;
export const dataBR = (s?: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");
export const brl = (c: number | null | undefined) => (Number(c ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const compacto = (c: number | null | undefined) => {
  const r = Number(c ?? 0) / 100;
  const a = Math.abs(r);
  if (a >= 1_000_000) return `R$ ${(r / 1_000_000).toFixed(2).replace(".", ",")} mi`;
  if (a >= 10_000) return `R$ ${(r / 1_000).toFixed(0)} mil`;
  if (a >= 1_000) return `R$ ${(r / 1_000).toFixed(1).replace(".", ",")} mil`;
  return `R$ ${r.toFixed(0)}`;
};
export const pct = (v: number | null | undefined, casas = 1) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? "—" : `${Number(v).toFixed(casas).replace(".", ",")}%`);
/** Variação % entre atual e comparação (null quando a base é zero). */
export const variacao = (atual: number, base: number) => (Number(base) ? ((Number(atual) - Number(base)) / Math.abs(Number(base))) * 100 : null);

/** Exporta linhas para Excel (.xlsx) com cabeçalhos legíveis. Valores em centavos viram reais. */
export function exportarExcel(nome: string, colunas: { chave: string; titulo: string; tipo?: "brl" | "pct" | "data" }[], linhas: Record<string, unknown>[]) {
  const dados = linhas.map((l) => Object.fromEntries(colunas.map((c) => {
    const v = l[c.chave];
    if (c.tipo === "brl") return [c.titulo, v === null || v === undefined ? null : Number(v) / 100];
    if (c.tipo === "pct") return [c.titulo, v === null || v === undefined ? null : Number(v) / 100];
    if (c.tipo === "data") return [c.titulo, typeof v === "string" ? dataBR(v) : v];
    return [c.titulo, v];
  })));
  const ws = XLSX.utils.json_to_sheet(dados);
  const ref = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
  colunas.forEach((c, i) => {
    if (c.tipo !== "brl" && c.tipo !== "pct") return;
    for (let r = 1; r <= ref.e.r; r++) {
      const cel = ws[XLSX.utils.encode_cell({ r, c: i })];
      if (cel && typeof cel.v === "number") cel.z = c.tipo === "brl" ? '"R$" #,##0.00' : "0.0%";
    }
  });
  ws["!cols"] = colunas.map((c) => ({ wch: Math.max(10, c.titulo.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, nome.slice(0, 31));
  XLSX.writeFile(wb, `${nome}.xlsx`);
}
