/** 0444 — Módulo ACERTOS: leitura e ações do banco (equipe da Lardan e representante). */
import { supabase } from "@/integrations/supabase/client";

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

export type SituacaoAcerto = "a_fazer" | "lancando" | "conferido" | "a_receber" | "a_conferir" | "pendencia" | "encerrado";
export const SITUACAO_ACERTO: Record<SituacaoAcerto, string> = {
  a_fazer: "A fazer", lancando: "Em lançamento", conferido: "Conferido (falta fechar)", a_receber: "Fechado · a receber",
  a_conferir: "Pago · falta conferir a maleta", pendencia: "Pendência", encerrado: "Encerrado",
};

export interface AcertoLinha {
  cycle_id: string; party_id: string; consultora: string; representante: string | null; remessa: number | null; remessa_id: string | null;
  maletas: string[]; n_maletas: number; pecas: number; valor_cents: number; recebida_em: string | null; acerto_em: string | null;
  dias: number | null; vencido: boolean; situacao: SituacaoAcerto; origem: string | null; pendencia: string | null;
  valor_pagar_cents: number | null; installment_id: string | null; saldo_cents: number | null;
}

export interface PedidoApp {
  pedido: string; criado_em: string; pago_em: string | null; cliente: string; forma: string | null; pecas: number; valor_cents: number;
  /** pago_lardan = a cliente pagou à Lardan pelo Asaas (abate); aguardando = link aberto; com_consultora = ela recebeu */
  tipo: "pago_lardan" | "aguardando" | "com_consultora" | "sem_pagamento"; fora_do_ciclo: boolean;
}
export interface ItemAcerto {
  cycle_id: string; maleta: string; variant_id: string; sku: string | null; barcode: string | null; produto: string; variante: string | null;
  enviada: number; app: number; vendida: number; devolvida: number; preco_cents: number;
}
export interface Conferido {
  cycle_id: string; grupo: boolean; consultora: string; party_id: string;
  situacao: string; status: "aberta" | "fechada"; escaneado: boolean; origem: string | null;
  ciclo: { remessa: number | null; remessa_id: string | null; recebida_em: string | null; acerto_em: string | null; dias_para_acerto: number | null; vencido: boolean };
  maletas: { cycle_id: string; maleta: string; pecas: number; valor_cents: number; status: string }[];
  calculo: { vendido_cents: number; base_faixa_cents: number; comissao_pct: number; comissao_cents: number; recebido_lardan_cents: number;
    aguardando_lardan_cents: number; adiantado_consultora_cents: number; valor_pagar_cents: number };
  faixas: { min_cents: number; percentual: number }[];
  pecas: { enviadas: number; devolvidas: number; vendidas: number };
  vendas_app: { pedidos: PedidoApp[]; total_cents: number; pecas: number; pago_lardan_cents: number; aguardando_cents: number;
    com_consultora_cents: number; sem_pagamento_cents: number; pago_depois_do_fechamento_cents: number };
  adiantamentos: { em: string; valor_cents: number; usado_cents: number; usado_neste_cents: number; disponivel_cents: number }[];
  pagamento: null | {
    installment_id: string; saldo_cents: number; situacao: string; vencimento: string;
    recebimentos: { data: string; valor_cents: number; referencia: string | null; conta: string | null }[];
    cobrancas: { forma: string; parcelas: number | null; valor_cents: number; situacao: string; link: string | null; vence: string | null }[];
    cheques: { numero: string; valor_cents: number; bom_para: string; situacao: string }[];
    /** 0507 — cartão passado na maquininha; fica reservado até o financeiro conciliar com o extrato */
    cartoes?: { id: string; valor_cents: number; parcelas: number; conciliado_cents: number; situacao: "a_conciliar" | "conciliado"; comprovante: string | null; em: string; por: string | null }[];
  };
  final: null | { vendido_final_cents: number; valor_final_cents: number; diferenca_cents: number; motivo: string | null; conferida_em: string | null };
  itens: ItemAcerto[];
  /** 0509 — acerto finalizado: as formas de pagamento não mudam mais por esta tela */
  finalizado_em?: string | null; finalizado_por?: string | null;
  pode: { escrever: boolean; conferir_aqui: boolean; reabrir?: boolean };
}

export const acertosLista = (f: { remessa?: string | null | undefined; consultora?: string | null | undefined; rep?: string | null | undefined; busca?: string | undefined; situacao?: string | undefined; de?: string | null | undefined; ate?: string | null | undefined }) =>
  rpc<AcertoLinha[]>("acertos_lista", {
    _remessa: f.remessa ?? null, _consultora: f.consultora ?? null, _busca: f.busca || null, _situacao: f.situacao || null,
    _de: f.de || null, _ate: f.ate || null, _rep: f.rep ?? null,
  });
/** 0531 — histórico de acertos por maleta, na ficha da consultora (sem limite de 120 dias). */
export interface AcertoMaleta {
  cycle_id: string; maleta: string; ciclo: number | null; remessa: number | null; status: string;
  saida: string | null; acerto_em: string | null; pecas: number | null; valor_cents: number | null;
  tem_acerto: boolean; situacao: SituacaoAcerto | "sem_acerto"; fechado_em: string | null;
  vendido_cents: number | null; comissao_cents: number | null; valor_pagar_cents: number | null; saldo_cents: number | null;
}
export const consultoraAcertosHistorico = (party: string) => rpc<AcertoMaleta[]>("consultora_acertos_historico", { _party: party });
export const acertoConferido = (cycle: string) => rpc<Conferido>("acerto_conferido", { _cycle: cycle });
export const acertoDevolucao = (cycle: string, leituras: { variant_id: string; qtd: number }[]) =>
  rpc<Conferido>("acerto_devolucao", { _cycle: cycle, _leituras: leituras });
export const acertoFechar = (cycle: string, conferir: boolean) =>
  rpc<{ installment_id: string | null; valor_pagar_cents: number; repetida?: boolean; conferido: Conferido;
        conferencia: { cycle_id: string; status: string; diferenca_cents: number }[] }>("acerto_fechar", { _cycle: cycle, _conferir: conferir });
/** 0509 — Finalizar trava as formas de pagamento; só o Master reabre, com motivo. */
export const acertoFinalizar = (cycle: string) => rpc<Conferido>("acerto_finalizar", { _cycle: cycle });
/** 0514 — quem está logado é o representante desta carteira: reabre confirmando login e senha */
export const acertoReabrirComSenhaPode = (cycle: string) => rpc<boolean>("acerto_reabrir_com_senha_pode", { _cycle: cycle });
export const acertoReabrir = (cycle: string, motivo: string) => rpc<Conferido>("acerto_reabrir", { _cycle: cycle, _motivo: motivo });
export const acertoDinheiro = (installment: string, valorCents: number, chave: string, obs: string) =>
  rpc<{ quem: "equipe" | "representante"; numero?: number; repetido?: boolean; saldo_restante_cents: number; aviso_asaas?: boolean }>(
    "acerto_dinheiro_receber", { _installment: installment, _valor_cents: valorCents, _chave: chave, _obs: obs || null });
export const acertoCheque = (installment: string, payload: Record<string, unknown>) =>
  rpc<string>("acerto_cheque_registrar", { _installment: installment, _payload: payload });

/** 0507 — Cartão de crédito na maquininha: só registra valor e parcelas; a baixa entra quando o financeiro conciliar o extrato. */
export const acertoCartaoMaquina = (installment: string, valorCents: number, parcelas: number, chave: string, comprovante: string) =>
  rpc<{ id: string; repetido: boolean; falta_cents: number; aviso_asaas?: boolean }>("acerto_cartao_registrar",
    { _installment: installment, _valor_cents: valorCents, _parcelas: parcelas, _chave: chave, _payload: comprovante.trim() ? { comprovante: comprovante.trim() } : {} });
export const acertoCartaoRetirar = (id: string, motivo: string) => rpc<{ falta_cents: number }>("acerto_cartao_cancelar", { _id: id, _motivo: motivo });

export const acertoParteRegistrar = (installment: string, forma: "dinheiro" | "cheque", valorCents: number, chave: string, payload: Record<string, unknown>) =>
  rpc<{ pix_cents?: number; cheque_id?: string; repetido?: boolean; quem?: "equipe" | "representante"; numero?: number }>(
    "acerto_parte_registrar", { _installment: installment, _forma: forma, _valor_cents: valorCents, _chave: chave, _payload: payload });

/** Junta as leituras do bipe por peça. */
export function somarLeituras(lidas: Record<string, number>) {
  return Object.entries(lidas).filter(([, q]) => q > 0).map(([variant_id, qtd]) => ({ variant_id, qtd }));
}

/** 0502 — Remarcar peça: peça que voltou no acerto e fica com a consultora (não é venda, não volta para a Lardan). */
export interface Remarcadas {
  fechado: boolean;
  maleta_nova: { cycle_id: string; maleta: string; status: string } | null;
  disponiveis: { variant_id: string; produto: string; variante: string | null; referencia: string | null; barcode: string | null; sku: string | null; preco_cents: number; disponivel: number }[];
  remarcadas: { id: string; variant_id: string; produto: string; variante: string | null; referencia: string | null; quantidade: number; preco_cents: number;
    status: "aguardando_maleta" | "na_maleta"; maleta_destino: string | null; quando: string; por: string | null }[];
  remarcadas_agora?: number; entraram_na_maleta?: number;
}
export const acertoRemarcadas = (cycle: string) => rpc<Remarcadas>("acerto_remarcadas", { _cycle: cycle });
export const acertoRemarcar = (cycle: string, itens: { variant_id: string; qtd: number }[]) => rpc<Remarcadas>("acerto_remarcar", { _cycle: cycle, _itens: itens, _observacao: null });
export const acertoRemarcacaoCancelar = (id: string, motivo: string) => rpc<Remarcadas>("acerto_remarcacao_cancelar", { _id: id, _motivo: motivo });

/** 0504 — Bipagem guardada antes de conferir (continuar depois), resetar acerto e Pix a prazo. */
export interface RascunhoAcerto { leituras: { variant_id: string; qtd: number }[]; pecas: number; salvo_em: string; salvo_por: string | null }
export const acertoRascunhoLer = (cycle: string) => rpc<RascunhoAcerto | null>("acerto_rascunho_ler", { _cycle: cycle });
export const acertoRascunhoSalvar = (cycle: string, leituras: { variant_id: string; qtd: number }[]) =>
  rpc<{ salvo_em: string; pecas: number }>("acerto_rascunho_salvar", { _cycle: cycle, _leituras: leituras });
export const acertoResetar = (cycle: string) => rpc<Conferido>("acerto_resetar", { _cycle: cycle });
/** Limite do Pix a prazo, em dias à frente (o banco confere o mesmo limite). */
export const PIX_PRAZO_MAX_DIAS = 90;

/** Bipagem guardada neste aparelho, para não depender da internet no momento do bip. */
const chaveLocal = (cycle: string) => `lardan:acerto-bip:${cycle}`;
export function bipLocalLer(cycle: string): { em: string; lidas: Record<string, number> } | null {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(chaveLocal(cycle)) ?? "null");
    if (!v || typeof v !== "object" || !("em" in v) || !("lidas" in v) || typeof v.em !== "string" || !v.lidas || typeof v.lidas !== "object") return null;
    const lidas: Record<string, number> = {};
    for (const [k, q] of Object.entries(v.lidas)) if (typeof q === "number" && q > 0) lidas[k] = q;
    return { em: v.em, lidas };
  } catch { return null; }
}
export function bipLocalGravar(cycle: string, lidas: Record<string, number>) {
  try { window.localStorage.setItem(chaveLocal(cycle), JSON.stringify({ em: new Date().toISOString(), lidas })); } catch { /* aparelho sem espaço: segue só no servidor */ }
}
export function bipLocalApagar(cycle: string) { try { window.localStorage.removeItem(chaveLocal(cycle)); } catch { /* nada a apagar */ } }

/** 0530 — Fechamento com a resposta obrigatória da remarcação; com "teve", as peças são remarcadas na mesma operação. */
export const acertoFecharRemarcacao = (cycle: string, conferir: boolean, remarcacao: "teve" | "nao_teve", itens: { variant_id: string; qtd: number }[]) =>
  rpc<{ installment_id: string | null; valor_pagar_cents: number; repetida?: boolean; conferido: Conferido; remarcacao: string; remarcadas: number;
        conferencia: { cycle_id: string; status: string; diferenca_cents: number }[] }>(
    "acerto_fechar_remarcacao", { _cycle: cycle, _conferir: conferir, _remarcacao: remarcacao, _itens: itens });

/** 0530 — Boletos em aberto da cliente no acerto, com multa e juros até hoje (percentuais da configuração da Cobrança). */
export interface BoletoAberto {
  installment_id: string; numero: string | null; descricao: string | null; vencimento: string; saldo_cents: number; dias_atraso: number;
  multa_cents: number; juros_cents: number; total_cents: number; boleto_asaas: boolean; bloqueio: string | null;
}
export interface JuntoAcerto {
  id: string; em: string; por: string | null; acerto_cents: number; principal_cents: number; encargos_cents: number; total_cents: number;
  dinheiro_cents: number; recibo_numero: number | null; restante_cents: number; forma: "PIX" | "BOLETO" | null; vencimento: string | null;
  canceladas: number; aberto: boolean; cobranca: { link: string | null; situacao: string | null; valor_cents: number; vence: string | null } | null;
}
export interface BoletosAcerto {
  hoje: string; fechado: boolean; finalizado: boolean; pode_escrever: boolean; junto_aberto: boolean;
  config: { multa_pct: number; juros_mes_pct: number; carencia_dias: number };
  acerto: { installment_id: string | null; saldo_cents: number; reservado_cents: number; disponivel_cents: number };
  boletos: BoletoAberto[]; juntos: JuntoAcerto[];
}
export const acertoBoletosLer = (cycle: string) => rpc<BoletosAcerto>("acerto_boletos_ler", { _cycle: cycle });
