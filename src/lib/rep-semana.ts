/**
 * 0515 — App do representante por semana (projeto do Daniel, 07/12/2026).
 * Leituras e ações do banco; nada aqui calcula dinheiro no navegador.
 */
import { supabase } from "@/integrations/supabase/client";

async function chamar<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

export type PracaRef = { id: string; nome: string };
export type SemanaChip = { inicio: string; fim: string; atual: boolean; pracas: PracaRef[] };

export type MaletaNova = {
  cycle_id: string; maleta: string; remessa: number | null; status: string; pecas: number; valor_cents: number;
  com_rep: boolean; entregue: boolean; promissoria_assinada: boolean;
};
export type ItemSemana = {
  cycle_id: string | null; fonte: "lardan" | "smalldata"; party_id: string; consultora: string; codigo: string | null;
  maleta: string; remessa: number | null; praca: string | null; acerto: string | null; dias: number | null;
  atrasado: boolean; outra_praca: boolean; pecas: number; valor_cents: number; feito: boolean; feito_dia: string | null;
  vendido_cents: number | null; recebido_cents: number | null;
  endereco: { texto: string | null; cidade: string | null; referencia: string | null } | null; telefone: string | null;
  saldo_devedor_cents: number; info_acerto: string | null; nova: MaletaNova | null;
};
export type Semana = {
  inicio: string; fim: string; hoje: string; atual: boolean; pracas: PracaRef[]; semanas: SemanaChip[];
  meta: { vendido_cents: number | null; acertos: number | null } | null;
  indicadores: { vendido_cents: number; recebido_cents: number; feitos: number; total: number; faltam: number; atrasados: number;
    faltam_valor_cents: number; outras_pracas: number };
  itens: ItemSemana[];
};
export const repSemana = (rep: string, inicio: string | null) => chamar<Semana>("rep_semana", { _rep: rep, _inicio: inicio });
export const repMetaDefinir = (rep: string, vendidoCents: number | null, acertos: number | null) =>
  chamar<unknown>("rep_meta_definir", { _rep: rep, _vendido_cents: vendidoCents, _acertos: acertos });

export type RemessaRep = {
  id: string; numero: number; status: string; data_emissao: string; data_acerto: string | null; praca: string; em_meu_nome: boolean;
  maletas: number; valor_cents: number; feitos: number; concluida: boolean;
};
export const repRemessasTodas = (rep: string, filtro: "todas" | "abertas" | "concluidas") =>
  chamar<RemessaRep[]>("rep_remessas_todas", { _rep: rep, _filtro: filtro });

/** 0525 — remessas agrupadas por praça; em cada remessa, as consultoras com a maleta e a dívida em aberto. */
export type ConsultoraRemessa = {
  party_id: string | null; consultora: string | null; code: string | null; maleta: string; situacao: string;
  valor_cents: number; feito: boolean; divida_cents: number; vencido_cents: number;
};
export type RemessaDaPraca = RemessaRep & { consultoras: ConsultoraRemessa[] };
export type PracaRemessas = { praca_id: string | null; praca: string; remessas: RemessaDaPraca[] };
export const repPracasRemessas = (rep: string) => chamar<PracaRemessas[]>("rep_pracas_remessas", { _rep: rep });

export type ResultadoRemessa = {
  remessa: number; praca: string | null;
  resultado: { bruto_cents: number; liquido_cents: number; recebido_cents: number; pct_recebido: number | null; faixa: string | null;
    taxa: number | null; comissao_cents: number | null; gastos_cents: number; saldo_cents: number | null };
  gastos: { id: string; data: string; valor_cents: number; descricao: string; comprovante: boolean }[];
  acertos: { party_id: string; consultora: string; maleta: string; acerto: string | null; feito: boolean; feito_dia: string | null;
    bruto_cents: number | null; liquido_cents: number | null; recebido_cents: number | null; comissao_cents: number | null }[];
};
export const repRemessaResultado = (rep: string, remessa: string) => chamar<ResultadoRemessa>("rep_remessa_resultado", { _rep: rep, _remessa: remessa });
export const repGastoLancar = (rep: string, remessa: string, data: string, valorCents: number, descricao: string, chave: string) =>
  chamar<{ id: string; repetido: boolean }>("rep_gasto_lancar", { _rep: rep, _remessa: remessa, _data: data, _valor_cents: valorCents, _descricao: descricao, _chave: chave });
export const repGastoExcluir = (id: string, motivo: string) => chamar<boolean>("rep_gasto_excluir", { _id: id, _motivo: motivo });

export type CobrancaItem = {
  installment_id: string; numero: string | null; vencimento: string; saldo_cents: number; atraso: number;
  party_id: string; display_name: string; code: string | null; praca: string | null; telefone: string | null;
  ultimo_contato: { em: string; tipo: string } | null; link: string | null;
};
export type CobrancaPainel = {
  painel: { vencido_cents: number; vencido_qtd: number; hoje_cents: number; hoje_qtd: number; a_vencer_cents: number; a_vencer_qtd: number; todos_qtd: number };
  total: number; itens: CobrancaItem[];
};
export type FiltroCobranca = "todos" | "vencidos" | "hoje" | "a_vencer";
export const repCobrancaPainel = (rep: string, praca: string | null, filtro: FiltroCobranca, busca: string, pagina: number) =>
  chamar<CobrancaPainel>("rep_cobranca_painel", { _rep: rep, _praca: praca, _filtro: filtro, _busca: busca || null, _pagina: pagina });

export type AcertoSemanaRep = {
  inicio: string; fim: string; pracas: PracaRef[]; acertos: number; bruto_cents: number; liquido_cents: number; recebido_cents: number;
  pct_recebido: number | null; faixa: string | null; taxa: number | null; comissao_cents: number | null; gastos_cents: number;
  total_cents: number | null; situacao: "pago" | "pendente"; pago_em: string | null; pago_cents: number | null;
};
export type PainelSemana = {
  inicio: string; fim: string; atual: boolean; pracas_semana: PracaRef[]; semanas: SemanaChip[];
  resumo: { consultoras: number; acertos_feitos: number; com_maleta: number };
  acerto: AcertoSemanaRep;
  minhas_pracas: { id: string; nome: string; consultoras: number; maletas_campo: number; acertos_semana: number; da_semana: boolean }[];
  consultoras: { party_id: string; nome: string; codigo: string | null; maleta: string | null; acerto: string | null; acerto_feito: boolean | null; vencido_cents: number }[];
  historico: AcertoSemanaRep[];
};
export const repPainelSemana = (rep: string, inicio: string | null) => chamar<PainelSemana>("rep_painel_semana", { _rep: rep, _inicio: inicio });
export const repSemanaPagar = (rep: string, inicio: string, obs: string) => chamar<{ repetido: boolean }>("rep_semana_pagar", { _rep: rep, _inicio: inicio, _obs: obs || null });
export const repSemanaDesfazer = (rep: string, inicio: string, motivo: string) => chamar<boolean>("rep_semana_pagamento_desfazer", { _rep: rep, _inicio: inicio, _motivo: motivo });

export type FaixaRep = { min_pct: number; max_pct: number | null; taxa: number | null; nome: string };
export const repFaixasLer = () => chamar<FaixaRep[]>("rep_app_comissao_faixas_ler", {});
export const repFaixasSalvar = (f: FaixaRep[]) => chamar<FaixaRep[]>("rep_app_comissao_faixas_salvar", { _faixas: f });

// ───── formatação ─────
export const brl = (c: number | null | undefined) => (Number(c ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dm = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "—");
export const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
export const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(Number(v) * 100)}%`);
export const nomesPracas = (p: PracaRef[] | null | undefined) => (p ?? []).map((x) => tituloPraca(x.nome)).join(" · ");
/** "LONDRINA" → "Londrina"; preserva siglas curtas (PR, SP) */
export function tituloPraca(n: string) {
  return n.toLowerCase().split(" ").map((w) => (w.length <= 2 && w !== "de" && w !== "do" && w !== "da" ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}
export function foneBR(v: string | null | undefined) {
  const d = (v ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return v ?? "";
}
export const waLink = (fone: string | null | undefined, texto: string) => {
  const d = (fone ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  return `https://wa.me/${d ? `55${d}` : ""}?text=${encodeURIComponent(texto)}`;
};

/** Mensagem de cobrança do documento; título vencido troca "com vencimento em" por "que venceu em". */
export function mensagemCobranca(nome: string, valorCents: number, vencimento: string, link: string, vencido: boolean) {
  const primeiro = (nome.split(" ")[0] ?? "").toLowerCase();
  const p = primeiro.charAt(0).toUpperCase() + primeiro.slice(1);
  return `Oi, ${p}! Tudo bem? Passando para lembrar do seu pagamento de ${brl(valorCents)}, ${vencido ? "que venceu em" : "com vencimento em"} ${dmy(vencimento)}. Segue o link para pagar: ${link}. Qualquer dúvida é só me chamar.`;
}
