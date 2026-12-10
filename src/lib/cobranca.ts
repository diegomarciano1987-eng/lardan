import type { DividaRepetida } from "@/lib/divida-repetida";
import { supabase } from "@/integrations/supabase/client";

export type Etapa = "novo_atraso" | "em_contato" | "em_negociacao" | "promessa" | "acompanhamento";
/** Cada etapa tem um tom fixo (topo da coluna e faixa do card). */
export const ETAPAS: { id: Etapa; rotulo: string; tom: string; faixa: string; fundo: string }[] = [
  { id: "novo_atraso", rotulo: "Régua Asaas", tom: "text-danger", faixa: "bg-danger", fundo: "bg-danger/5" },
  { id: "em_contato", rotulo: "Em negociação", tom: "text-info", faixa: "bg-info", fundo: "bg-info/5" },
  { id: "em_negociacao", rotulo: "Acordo em andamento", tom: "text-warning", faixa: "bg-warning", fundo: "bg-warning/5" },
  { id: "promessa", rotulo: "Promessa (antiga)", tom: "text-success", faixa: "bg-success", fundo: "bg-success/5" },
  { id: "acompanhamento", rotulo: "Judicial", tom: "text-bronze", faixa: "bg-bronze", fundo: "bg-bronze/5" },
];
export const rotuloEtapa = (e: string) => ETAPAS.find((x) => x.id === e)?.rotulo ?? e;

export interface Lembrete { id: string; party_id: string; nome: string; titulo: string; vence_em: string; origem: string }
export const lembretes = () => call<Lembrete[]>("cob_lembretes");
export interface CobConfig { multa_pct: number; juros_mes_pct: number; carencia_dias: number }
export async function cobConfig(): Promise<CobConfig> {
  const { data, error } = await (supabase.from as unknown as (t: string) => { select: (c: string) => { maybeSingle: () => Promise<{ data: CobConfig | null; error: { message: string } | null }> } })("cob_config").select("multa_pct,juros_mes_pct,carencia_dias").maybeSingle();
  if (error) throw new Error(error.message);
  const c = data ?? { multa_pct: 2, juros_mes_pct: 1, carencia_dias: 0 };
  return { multa_pct: Number(c.multa_pct), juros_mes_pct: Number(c.juros_mes_pct), carencia_dias: Number(c.carencia_dias) };
}
export const salvarConfig = (c: CobConfig) => call<void>("cob_config_salvar", { _multa: c.multa_pct, _juros: c.juros_mes_pct, _carencia: c.carencia_dias });
export interface Simulacao {
  id: string; installment_ids: string[]; data_base: string; multa_pct: number; juros_mes_pct: number;
  principal_cents: number; encargos_cents: number; desconto_cents: number; total_cents: number;
  entrada_cents: number; entrada_data: string | null; parcelas: number; primeira_data: string | null;
  plano: { numero: number; data: string; valor_cents: number }[]; observacao: string | null; status: string; created_at: string;
  origem?: string | null;
}
export async function simulacoes(party: string): Promise<Simulacao[]> {
  const { data, error } = await (supabase.from as unknown as (t: string) => { select: (c: string) => { eq: (a: string, b: string) => { order: (c: string, o: { ascending: boolean }) => Promise<{ data: Simulacao[] | null; error: { message: string } | null }> } } })("cob_simulacoes").select("*").eq("party_id", party).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}
export const salvarSimulacao = (party: string, dados: Record<string, unknown>) => call<string>("cob_simulacao_salvar", { _party: party, _dados: dados });
export const statusSimulacao = (id: string, status: "efetivada" | "cancelada", motivo: string) => call<void>("cob_simulacao_status", { _id: id, _status: status, _motivo: motivo });
export async function suspensao(party: string): Promise<{ suspensa: boolean; suspensa_motivo: string | null } | null> {
  const { data, error } = await (supabase.from as unknown as (t: string) => { select: (c: string) => { eq: (a: string, b: string) => { maybeSingle: () => Promise<{ data: { suspensa: boolean; suspensa_motivo: string | null } | null; error: { message: string } | null }> } } })("cob_casos").select("suspensa,suspensa_motivo").eq("party_id", party).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
export const suspender = (party: string, suspensa: boolean, motivo: string) => call<void>("cob_suspender", { _party: party, _suspensa: suspensa, _motivo: motivo });
export const ROTULO_SIMULACAO: Record<string, string> = { simulada: "Simulada", aguardando_entrada: "Aguardando entrada", efetivada: "Efetivada", cancelada: "Cancelada", excluida: "Excluída" };
export const excluirSimulacao = (id: string, motivo: string) => call<void>("cob_simulacao_excluir", { _id: id, _motivo: motivo });
export interface Cadastro { nome: string | null; cpf: string | null; tem_cpf: boolean; whatsapp: string | null; telefone: string | null; email: string | null;
  endereco: { cep: string | null; rua: string | null; numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null } | null }
export const lerCadastro = (party: string) => call<Cadastro>("cob_cadastro_ler", { _party: party });
export const salvarCadastro = (party: string, d: Record<string, unknown>) => call<void>("cob_cadastro_salvar", { _party: party, _d: d });
export interface Comprovante { id: string; simulacao_id: string | null; referente: string; valor_cents: number; data_pagamento: string; banco: string | null; file_name: string; status: string; created_at: string }
export async function comprovantes(party: string): Promise<Comprovante[]> {
  const { data, error } = await (supabase.from as unknown as (t: string) => { select: (c: string) => { eq: (a: string, b: string) => { order: (c: string, o: { ascending: boolean }) => Promise<{ data: Comprovante[] | null; error: { message: string } | null }> } } })("cob_comprovantes").select("id,simulacao_id,referente,valor_cents,data_pagamento,banco,file_name,status,created_at").eq("party_id", party).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface Devedor {
  party_id: string; nome: string; documento: string | null; etapa: Etapa;
  responsavel_id: string | null; responsavel_nome: string | null;
  vencido_cents: number; a_vencer_cents: number; parcelas_vencidas: number; maior_atraso: number;
  proxima_acao: string | null; proxima_acao_titulo: string | null;
  promessa_status: string | null; promessa_data: string | null;
  cidade: string | null; uf: string | null; pausa_ate: string | null;
  parcelas_abertas: number; praca_id: string | null; praca_codigo: number | null; praca_nome: string | null;
  representante_id: string | null; representante_nome: string | null; codigo_legado: string | null; tem_fiado: boolean;
}

// RPCs novas ainda podem não constar nos tipos gerados em todos os ambientes
const rpc = (fn: string, args?: Record<string, unknown>) =>
  (supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(fn, args);

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function carteira(): Promise<Devedor[]> {
  // A API devolve no máximo 1000 linhas por vez: busca a carteira inteira em páginas
  const todas: Devedor[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await (supabase.rpc as unknown as (f: string) => { range: (a: number, b: number) => Promise<{ data: unknown; error: { message: string } | null }> })("cob_carteira2").range(de, de + 999);
    if (error) throw new Error(error.message);
    const pg = (data ?? []) as Devedor[];
    todas.push(...pg);
    if (pg.length < 1000) return todas;
  }
}
export const devedor = (party: string) => call<DevedorFicha>("cob_devedor", { _party: party });
export const registrar = (a: { party: string; tipo: string; resultado?: string | null; obs?: string; parcelas?: string[] }) =>
  call<string>("cob_registrar", { _party: a.party, _tipo: a.tipo, _resultado: a.resultado ?? null, _obs: a.obs ?? null, _parcelas: a.parcelas ?? [] });
export const moverEtapa = (party: string, etapa: Etapa) => call<void>("cob_mover_etapa", { _party: party, _etapa: etapa });
export const criarPromessa = (a: { party: string; valor: number; data: string; parcelas: string[]; obs?: string }) =>
  call<string>("cob_promessa_criar", { _party: a.party, _valor: a.valor, _data: a.data, _parcelas: a.parcelas, _obs: a.obs ?? null });
export const cancelarPromessa = (id: string, motivo: string) => call<void>("cob_promessa_cancelar", { _id: id, _motivo: motivo });
export const criarTarefa = (party: string, titulo: string, vence: string) => call<string>("cob_tarefa_criar", { _party: party, _titulo: titulo, _vence: vence });
export const concluirTarefa = (id: string) => call<void>("cob_tarefa_concluir", { _id: id });

export interface Parcela { installment_id: string; title_id: string; numero: string | null; vencimento: string; saldo_cents: number; valor_cents: number; atraso: number }
export interface Interacao { id: string; tipo: string; resultado: string | null; observacao: string | null; installment_ids: string[]; autor: string | null; created_at: string }
export interface Promessa { id: string; valor_cents: number; data_prometida: string; status: string; installment_ids: string[]; observacao: string | null; cancel_motivo: string | null; created_at: string }
export interface Tarefa { id: string; titulo: string; vence_em: string; status: string; origem: string; motivo_fim: string | null }
export interface DevedorFicha {
  pessoa: { id: string; nome: string; documento: string | null } | null;
  endereco: { cidade: string | null; uf: string | null } | null;
  caso: { etapa: Etapa; responsavel_nome: string | null; pausa_ate: string | null; pausa_motivo: string | null } | null;
  contatos: { tipo: string; valor: string }[];
  parcelas: Parcela[]; interacoes: Interacao[]; promessas: Promessa[]; tarefas: Tarefa[];
  recebimentos: { data: string; valor_cents: number; installment_id: string; estorno: boolean }[];
}

export const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
export const dataBR = (s: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");

export const ROTULO_TIPO: Record<string, string> = {
  ligacao: "Ligação", whatsapp_aberto: "WhatsApp aberto (não confirma envio)", negociacao: "Negociação", anotacao: "Anotação",
  desconto_solicitado: "Desconto solicitado (proposta, sem efeito financeiro)", etapa: "Mudança de etapa",
  negativacao_encaminhada: "Negativação encaminhada (manual)", correcao: "Correção",
};
export const ROTULO_PROMESSA: Record<string, string> = {
  vigente: "Vigente", cumprida: "Cumprida", parcial: "Parcialmente cumprida", descumprida: "Descumprida", cancelada: "Cancelada",
};

export interface CockpitFinanceiro {
  resumo: { vencido_cents: number; a_vencer_cents: number; parcelas_abertas: number; maior_atraso: number; recebido_cents: number; comissao_cents: number;
    praca: { codigo: number; nome: string } | null; representante: string | null; codigo_legado: string | null; etapa_cobranca: string | null };
  parcelas: (Parcela & { origem: string | null; descricao: string })[];
  fiado: { linha: number; lote: string; data_cobranca: string | null; vencimento: string; parcela: number; valor_cents: number; situacao_titulo: string | null; title_id: string; titulo?: string | null; importado_em: string }[];
  recebimentos: { data: string; valor_cents: number; estorno: boolean; referencia: string | null; titulo: string | null; title_id?: string | null; settlement_id?: string | null }[];
  comissoes: { id: string; data: string; indicada: string | null; indicada_id?: string | null; venda_cents: number; percentual: number; comissao_cents: number; status: string }[];
  maletas: { id: string; ciclo: number; codigo?: string | null; status: string; valor_cents: number | null; pecas: number | null; recebida: string | null; fechada: string | null }[];
  promessas: { valor_cents: number; data: string; status: string }[];
}
export const cockpitFinanceiro = (party: string) => call<CockpitFinanceiro>("consultora_cockpit_financeiro", { _party: party });

/** 0469: fiado antigo que também nasceu como título do Asaas (mesma dívida duas vezes). Null quando não há caso ou sem acesso para decidir. */
export const dividaRepetida = (party: string) => call<DividaRepetida | null>("cob_divida_repetida", { _party: party });

/** 0459: cobranças da pessoa no Asaas (com ou sem título no Lardan). Somente leitura. */
export interface CobrancaAsaasPessoa {
  id: string; external_id: string; valor_cents: number; vencimento: string | null; pago_em: string | null;
  status: string | null; forma: string | null; invoice_url: string | null;
  title_id: string | null; titulo: string | null; titulo_status: string | null; installment_id: string | null;
  aberta: boolean; acordo: boolean;
}
export const cobrancasAsaasDaPessoa = (party: string) => call<CobrancaAsaasPessoa[]>("consultora_cobrancas_asaas", { _party: party });

/** 0476: cobrança da pessoa (número, etapa e tudo o que a equipe já fez). Somente leitura. */
export interface CobrancaPessoa {
  tem: boolean; numero: number | null; codigo: string | null; pode_abrir: boolean; judicial: boolean;
  caso: { etapa: string; responsavel: string | null; pausa_ate: string | null; pausa_motivo: string | null; suspensa: boolean; suspensa_motivo: string | null; desde: string; atualizado_em: string } | null;
  interacoes: { id: string; tipo: string; resultado: string | null; observacao: string | null; autor: string | null; created_at: string }[];
  tarefas: { id: string; titulo: string; vence_em: string; status: string; origem: string; motivo_fim: string | null }[];
  promessas: { id: string; valor_cents: number; data_prometida: string; status: string; observacao: string | null; cancel_motivo: string | null; created_at: string }[];
  acordos: { id: string; status: string; origem: string; total_cents: number; parcelas: number; entrada_cents: number; created_at: string; motivo: string | null }[];
  titulos_cancelados: { title_id: string; numero: string | null; descricao: string | null; valor_cents: number; origem: string | null; vencimento: string | null; cancelado_em: string | null; motivo: string | null }[];
  asaas_apagadas: { id: string; external_id: string; valor_cents: number; vencimento: string | null; apagada_em: string; title_id: string | null; titulo: string | null }[];
}
export const cobrancaDaPessoa = (party: string) => call<CobrancaPessoa>("consultora_cobranca_ficha", { _party: party });

/** 0149: histórico financeiro do SmallData da consultora (acertos, fiados, pagamentos). Somente leitura. */
export interface FinanceiroSmallData {
  codigos: number[];
  resumo: {
    acertos: number; primeiro_acerto: string | null; ultimo_acerto: string | null;
    venda_bruta_cents: number; venda_liquida_cents: number; total_pago_cents: number;
    dinheiro_cents: number; cheque_cents: number; cartao_cents: number; deposito_cents: number; boleto_cents: number; desconto_cents: number;
    fiado_gerado_cents: number; fiado_quitado_cents: number; fiado_aberto_cents: number; fiado_aberto_parcelas: number;
    fiado_vencido_cents: number; fiado_aberto_no_lardan_cents: number; fiado_aberto_sem_lardan_cents: number;
  };
  acertos: { chave: string; data: string | null; tipo: number; rotulo: string; remessa: number | null; venda_bruta_cents: number;
    venda_liquida_cents: number; fiado_pago_cents: number; total_pago_cents: number; dinheiro_cents: number; cheque_cents: number;
    cartao_cents: number; deposito_cents: number; boleto_cents: number; desconto_cents: number; fiado_novo_cents: number; juros_cents: number }[];
  fiados: { id: number; parcela: number | null; data_cob: string | null; vencimento: string | null; forma: string | null;
    situacao: "aberto" | "quitado"; atraso: number | null; valor_cents: number; juros_cents: number; desconto_cents: number;
    data_pgto: string | null; no_lardan: boolean; title_id: string | null }[];
  pagamentos: { origem: "boleto" | "deposito" | "cartao" | "cheque"; data: string | null; vencimento: string | null; data_pgto: string | null;
    data_devolucao: string | null; valor_cents: number; valor_pago_cents: number; taxa_cents: number; parcela: number | null;
    parcelas: number | null; situacao: string | null; detalhe: string | null }[];
}
export const financeiroSmallData = (party: string) => call<FinanceiroSmallData>("consultora_financeiro_smalldata", { _party: party });

export interface KpisCobranca { devedoras: number; vencido_cents: number; hoje: number; atrasadas: number; vencendo: number; descumpridas: number }
export const kpisCobranca = () => call<KpisCobranca>("cob_kpis");

// ---------- Judicial (Asaas e alvará) ----------
export interface AlvaraRecebido { numero: number; data: string; valor_cents: number; conta: string; settlement_id: string; estornado: boolean }
export const alvarasJudiciais = (acordo: string) => call<AlvaraRecebido[]>("cob_judicial_alvaras", { _acordo: acordo });
export const liberarAlvaraJudicial = (acordo: string, numero: number, conta: string, data: string, referencia: string) => call<{ settlement_id: string; repetido: boolean }>("cob_judicial_alvara_liberar", { _acordo: acordo, _numero: numero, _conta: conta, _data: data, _referencia: referencia });
export interface Judicial { party_id: string; processo: string | null; vara: string | null; comarca: string | null; advogado: string | null; data_ajuizamento: string | null; observacao: string | null; encaminhado_em: string }
export interface JudicialDoc { id: string; tipo: string; titulo: string; file_name: string; content_type: string; created_at: string }
export interface AcordoJudicial { id: string; data_acordo: string; principal_cents: number; honorarios_cents: number; cartorio_cents: number; custas_cents: number; outros_cents: number; outros_descricao: string | null; desconto_cents: number; total_cents: number; plano: { numero: number; data: string; valor_cents: number; asaas?: boolean; alvara?: boolean }[]; observacao: string | null; status: string; status_motivo: string | null; simulacao_id: string | null; created_at: string }
type Sel<T> = { select: (c: string) => { eq: (a: string, b: string) => { maybeSingle: () => Promise<{ data: T | null; error: { message: string } | null }>; order: (c: string, o: { ascending: boolean }) => Promise<{ data: T[] | null; error: { message: string } | null }> } } };
const tab = <T,>(t: string) => (supabase.from as unknown as (t: string) => Sel<T>)(t);
export async function judicial(party: string) { const r = await tab<Judicial>("cob_judicial").select("*").eq("party_id", party).maybeSingle(); if (r.error) throw new Error(r.error.message); return r.data; }
export async function judicialDocs(party: string) { const r = await tab<JudicialDoc>("cob_judicial_docs").select("id,tipo,titulo,file_name,content_type,created_at").eq("party_id", party).order("created_at", { ascending: false }); if (r.error) throw new Error(r.error.message); return r.data ?? []; }
export async function acordosJudiciais(party: string) { const r = await tab<AcordoJudicial>("cob_judicial_acordos").select("*").eq("party_id", party).order("created_at", { ascending: false }); if (r.error) throw new Error(r.error.message); return r.data ?? []; }
export const encaminharJudicial = (party: string, d: Record<string, string>) => call<void>("cob_judicial_encaminhar", { _party: party, _d: d });
export const salvarAcordoJudicial = (party: string, d: Record<string, unknown>) => call<string>("cob_judicial_acordo_salvar", { _party: party, _d: d });
export interface AssinaturaJudicial { id: string; acordo_id: string; status: "pendente" | "assinado" | "recusado" | "cancelado" | "erro"; titulo: string; ambiente: string; sign_url: string | null; criado_em: string; assinado_em: string | null; tem_copia: boolean; whatsapp: boolean; assinantes: { papel: string; nome: string; whatsapp?: boolean; email?: boolean; sign_url?: string | null }[] | null; doc_titulo: string | null; invalidada_motivo: string | null }
export const contatoJudicial = (party: string) => call<{ whatsapp: string | null; email: string | null }>("cob_judicial_contato", { _party: party });
export const assinaturasJudiciais = (party: string) => call<AssinaturaJudicial[]>("cob_judicial_assinaturas", { _party: party });
export const statusAcordoJudicial = (id: string, status: "cumprido" | "descumprido" | "cancelado", motivo: string) => call<void>("cob_judicial_acordo_status", { _id: id, _status: status, _motivo: motivo });
export const TIPOS_DOC_JUDICIAL: [string, string][] = [["minuta_acordo", "Minuta do acordo (para assinar)"], ["termo_assinado", "Termo/acordo assinado"], ["peticao", "Petição"], ["certidao", "Certidão / protocolo"], ["sentenca", "Sentença / homologação"], ["comprovante", "Comprovante"], ["outro", "Outro"]];

/** 0161: toda NF lançada contra a consultora e todo fechamento de maleta (SmallData + Lardan). Somente leitura. */
export interface NotaConsultora {
  origem: "smalldata" | "lardan"; id: string; data: string | null; numero: string | null; serie: string | null;
  tipo: string; natureza: string | null; cfop: string | null; operacao: string | null; situacao: string | null;
  valor_cents: number; pecas: number | null; remessa: number | null; maleta: string | null; chave: string | null; simulada: boolean;
}
export interface FechamentoConsultora {
  origem: "smalldata" | "lardan"; id: string; remessa: number | null; maleta: string; tipo: string; enviada: string | null; fechamento: string | null;
  situacao: string; pecas_enviadas: number | null; pecas_devolvidas: number | null; pecas_vendidas: number | null; pecas_defeito: number | null;
  valor_enviado_cents: number | null; valor_devolvido_cents: number | null; vendido_cents: number | null; acerto_divergente: boolean | null; sem_cobranca: boolean | null;
  cobranca: { data: string | null; venda_bruta_cents: number | null; venda_liquida_cents: number | null; comissao_cents?: number | null; pago_cents?: number | null; fiado_novo_cents?: number | null; origem?: string } | null;
  notas: Record<string, string>;
  /** 0455: código da venda (MAL-00738 → VEN-00738) quando o acerto já foi fechado. */
  venda?: string | null;
}
export const notasEFechamentos = (party: string) =>
  call<{ notas: NotaConsultora[]; fechamentos: FechamentoConsultora[] }>("consultora_notas_e_fechamentos", { _party: party });

/** 0501: situação do processo judicial da pessoa — a trava só vale com acordo vigente ou dívida que já existia no encaminhamento. */
export interface SituacaoJudicial {
  tem_processo: boolean; encerrado: boolean; acordo_vigente: boolean; divida_judicial_cents: number; trava: boolean; processos: string[];
  encerrado_em?: string | null; encerrado_tipo?: "quitado" | "encerrado" | null; encerrado_motivo?: string | null; encerrado_por?: string | null;
}
export const situacaoJudicial = (party: string) => call<SituacaoJudicial>("cob_judicial_situacao", { _party: party });
export const encerrarProcessoJudicial = (party: string, tipo: "quitado" | "encerrado", motivo: string) =>
  call<SituacaoJudicial>("cob_judicial_encerrar", { _party: party, _tipo: tipo, _motivo: motivo });
export const reabrirProcessoJudicial = (party: string, motivo: string) =>
  call<SituacaoJudicial>("cob_judicial_reabrir", { _party: party, _motivo: motivo });
