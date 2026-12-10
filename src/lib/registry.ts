import { supabase } from "@/integrations/supabase/client";
import { onlyDigits } from "@/lib/docs-br";

/**
 * Central de Cadastros — camada de acesso à identidade canônica.
 * Uma pessoa/empresa existe uma única vez em `parties`; os papéis dizem o que
 * ela é (consultora, fornecedor, colaborador…). Nada aqui duplica registros
 * dos módulos especializados: eles apontam para a mesma linha.
 */

export type PartyKind = "pessoa" | "organizacao";

export type PartyStatus =
  "rascunho" | "em_analise" | "aprovado" | "ativo" | "bloqueado" | "inativo" | "desligado";

export const PARTY_STATUS_LABEL: Record<PartyStatus, string> = {
  rascunho: "Rascunho",
  em_analise: "Em análise",
  aprovado: "Aprovado",
  ativo: "Ativo",
  bloqueado: "Bloqueado",
  inativo: "Inativo",
  desligado: "Desligado",
};

export type PartyRoleKind =
  | "candidata"
  | "consultora"
  | "loja"
  | "revendedora"
  | "representante"
  | "colaborador"
  | "cliente"
  | "fornecedor"
  | "entidade_grupo"
  | "transportadora"
  | "prestador"
  | "custodiante"
  | "usuario"
  | "vendedora_interna";

export const PARTY_ROLE_LABEL: Record<PartyRoleKind, string> = {
  candidata: "Candidata",
  consultora: "Consultora",
  loja: "Loja",
  revendedora: "Revendedora (legado)",
  representante: "Representante",
  colaborador: "Colaborador",
  cliente: "Cliente",
  fornecedor: "Fornecedor",
  entidade_grupo: "Entidade do grupo",
  transportadora: "Transportadora",
  prestador: "Prestador",
  custodiante: "Custodiante",
  usuario: "Usuária do sistema",
  vendedora_interna: "Vendedora interna",
};

/**
 * Papéis oferecidos em novas telas e seletores. "Revendedora" virou "Loja":
 * o papel antigo continua existindo no banco como histórico, mas não é mais
 * ofertado em lugar nenhum da interface.
 */
export const PARTY_ROLE_OPTIONS: PartyRoleKind[] = [
  "candidata",
  "consultora",
  "vendedora_interna",
  "representante",
  "colaborador",
  "cliente",
  "loja",
  "fornecedor",
  "entidade_grupo",
  "transportadora",
  "prestador",
  "custodiante",
  "usuario",
];

export interface Party {
  id: string;
  kind: PartyKind;
  code: string;
  display_name: string | null;
  legal_name: string | null;
  social_name: string | null;
  doc: string | null;
  doc_digits: string | null;
  rg: string | null;
  rg_issuer: string | null;
  birth_date: string | null;
  profession: string | null;
  marital_status: string | null;
  notes: string | null;
  status: PartyStatus;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ContactPoint {
  id: string;
  party_id: string;
  kind: "whatsapp" | "telefone" | "email";
  label: string | null;
  value: string;
  is_primary: boolean;
}

export interface PartyAddress {
  id: string;
  party_id: string;
  label: string | null;
  postal_code: string | null;
  street: string | null;
  street_number: string | null;
  no_number: boolean;
  complement: string | null;
  district: string | null;
  city: string | null;
  uf: string | null;
  ibge_city_code?: string | null;
  reference: string | null;
  is_primary: boolean;
}

export interface PartyRoleRow {
  id: string;
  party_id: string;
  role: PartyRoleKind;
  status: PartyStatus;
  started_at: string | null;
  ended_at: string | null;
  notes: string | null;
}

export interface ConsultantProfile {
  party_id: string;
  origin: string | null;
  joined_at: string | null;
  region: string | null;
  wallet: string | null;
  level: string | null;
  goal_cents: number | null;
  cycle: string | null;
  sale_profile: string | null;
  experience: string | null;
  audience: string | null;
  availability: string | null;
  block_reason: string | null;
  pix_key_type: string | null;
  pix_key: string | null;
  pix_holder: string | null;
  pix_holder_doc: string | null;
  bank_info: string | null;
  credit_limit_cents: number | null;
  financial_status: string | null;
  restricted_notes: string | null;
}

export interface SearchHit {
  grupo: string;
  tipo: string;
  entity_id: string;
  titulo: string;
  subtitulo: string | null;
  selo: string | null;
  rota: string;
}

/** Busca unificada — sempre no servidor, respeitando RLS e permissões. */
export async function searchRegistry(term: string, signal?: AbortSignal) {
  const query = supabase.rpc("search_registry", { _term: term, _limit: 8 });
  if (signal) query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as SearchHit[];
}

export type RegistryCounts = Record<string, number>;

export async function registryCounts(): Promise<RegistryCounts> {
  const { data, error } = await supabase.rpc("registry_counts");
  if (error) throw error;
  return (data ?? {}) as RegistryCounts;
}

export interface DuplicateRow {
  motivo: string;
  chave: string | null;
  quantidade: number;
  ids: string[];
}

export async function registryDuplicates(limit = 50) {
  const { data, error } = await supabase.rpc("registry_duplicates", { _limit: limit });
  if (error) throw error;
  return (data ?? []) as DuplicateRow[];
}

export interface ListPartiesParams {
  search: string;
  page: number;
  pageSize: number;
  kind?: PartyKind | "todos";
  role?: PartyRoleKind | "todos";
  status?: PartyStatus | "todos";
}

/**
 * Listagem paginada e ordenada no servidor. O documento chega mascarado para
 * quem não tem `registry.doc.view` — o banco decide, não a tela.
 */
export async function listParties(params: ListPartiesParams) {
  const { search, page, pageSize, kind, role, status } = params;
  const args: Record<string, unknown> = { _limit: pageSize, _offset: page * pageSize };
  const termo = search.trim();
  if (termo) args["_search"] = termo;
  if (kind && kind !== "todos") args["_kind"] = kind;
  if (role && role !== "todos") args["_role"] = role;
  if (status && status !== "todos") args["_status"] = status;
  const { data, error } = await supabase.rpc(
    "list_parties",
    args as { _limit: number; _offset: number },
  );
  if (error) throw error;
  const linhas = (data ?? []) as unknown as (Party & { total: number })[];
  return {
    rows: linhas.map(({ total: _total, ...p }) => p as Party),
    total: linhas.length > 0 ? Number(linhas[0]!.total) : 0,
  };
}

export interface PartyFull {
  party: Party & { doc_masked: string | null; doc_visivel: boolean };
  contatos: ContactPoint[];
  enderecos: PartyAddress[];
  papeis: PartyRoleRow[];
  consultora: ConsultantProfile | null;
  vinculos: { entity_type: string; entity_id: string }[];
  financeiroVisivel: boolean;
}

/**
 * Ficha completa. Documento, PIX e dados bancários só saem do servidor para
 * quem tem a permissão específica; a leitura sensível é auditada no banco.
 */
export async function getParty(id: string): Promise<PartyFull> {
  const { data, error } = await supabase.rpc("get_party_full", { _id: id });
  if (error) throw error;
  const d = data as unknown as {
    party: PartyFull["party"];
    contatos: ContactPoint[];
    enderecos: PartyAddress[];
    papeis: PartyRoleRow[];
    consultora: ConsultantProfile | null;
    vinculos: { entity_type: string; entity_id: string }[];
    financeiro_visivel: boolean;
  } | null;
  if (!d) throw new Error("Cadastro não encontrado.");
  return {
    party: d.party,
    contatos: d.contatos ?? [],
    enderecos: d.enderecos ?? [],
    papeis: d.papeis ?? [],
    consultora: d.consultora ?? null,
    vinculos: d.vinculos ?? [],
    financeiroVisivel: Boolean(d.financeiro_visivel),
  };
}

export type PartyDraft = Partial<
  Omit<Party, "id" | "code" | "created_at" | "updated_at" | "doc_digits">
>;

/** Cria ou atualiza a identidade canônica. Rascunho salva sem exigir nada. */
export async function saveParty(draft: PartyDraft, id?: string) {
  if (id) {
    const { data, error } = await supabase
      .from("parties")
      .update(draft)
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
    return data.id as string;
  }
  const { data, error } = await supabase
    .from("parties")
    .insert({ kind: draft.kind ?? "pessoa", ...draft })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function addRole(partyId: string, role: PartyRoleKind) {
  const { error } = await supabase.from("party_roles").insert({ party_id: partyId, role });
  if (error && !error.message.includes("duplicate")) throw error;
  if (role === "consultora") {
    await supabase
      .from("consultant_profiles")
      .upsert({ party_id: partyId }, { onConflict: "party_id" });
  }
}

export async function removeRole(roleId: string) {
  const { error } = await supabase.from("party_roles").delete().eq("id", roleId);
  if (error) throw error;
}

export async function saveContact(
  partyId: string,
  c: Partial<ContactPoint> & { kind: ContactPoint["kind"]; value: string },
) {
  const { error } = c.id
    ? await supabase
        .from("contact_points")
        .update({ kind: c.kind, value: c.value, label: c.label ?? null })
        .eq("id", c.id)
    : await supabase
        .from("contact_points")
        .insert({ party_id: partyId, kind: c.kind, value: c.value, label: c.label ?? null });
  if (error) throw error;
}

export async function removeContact(id: string) {
  const { error } = await supabase.from("contact_points").delete().eq("id", id);
  if (error) throw error;
}

export async function saveAddress(partyId: string, a: Partial<PartyAddress>) {
  const payload = {
    label: a.label ?? "Principal",
    postal_code: a.postal_code ?? null,
    street: a.street ?? null,
    street_number: a.street_number ?? null,
    no_number: a.no_number ?? false,
    complement: a.complement ?? null,
    district: a.district ?? null,
    city: a.city ?? null,
    uf: a.uf ?? null,
    ibge_city_code: a.ibge_city_code ?? null,
    reference: a.reference ?? null,
  };
  const { error } = a.id
    ? await supabase.from("party_addresses").update(payload).eq("id", a.id)
    : await supabase
        .from("party_addresses")
        .insert({ party_id: partyId, is_primary: true, ...payload });
  if (error) throw error;
}

export async function saveConsultant(partyId: string, p: Partial<ConsultantProfile>) {
  // 0523: os dados de repasse não são legíveis direto na tabela; a gravação passa pela rotina protegida.
  const { error } = await supabase.rpc("consultant_profile_salvar" as never, { _party: partyId, _dados: p } as never);
  if (error) throw error;
}

/** Converte candidatura em consultora. Transacional e idempotente no banco. */
export async function convertLeadToConsultant(leadId: string, partyId?: string) {
  const { data, error } = await supabase.rpc("convert_lead_to_consultant", {
    _lead_id: leadId,
    ...(partyId ? { _party_id: partyId } : {}),
  });
  if (error) throw error;
  return data as string;
}

/**
 * Possíveis pessoas iguais, por documento ou contato. Nunca funde sozinho e
 * nunca devolve o documento completo para quem não tem permissão.
 */
export async function findPossibleDuplicates(input: {
  doc?: string | null;
  contact?: string | null;
  ignoreId?: string;
}) {
  const d = onlyDigits(input.doc);
  const c = input.contact?.trim() ?? "";
  if (d.length < 11 && c.length < 5) return [];

  const args: Record<string, unknown> = {};
  if (d.length >= 11) args["_doc"] = d;
  if (c.length >= 5) args["_contact"] = c;
  if (input.ignoreId) args["_ignore"] = input.ignoreId;

  const { data, error } = await supabase.rpc("find_party_duplicates", args);
  if (error) throw error;
  return (data ?? []) as unknown as Party[];
}

/** Percentual de completude honesto: só conta o que realmente existe. */
export function completude(p: {
  party: Party;
  contatos: ContactPoint[];
  enderecos: PartyAddress[];
}): { pct: number; faltando: string[] } {
  const checks: [string, boolean][] = [
    ["Nome", Boolean(p.party.display_name?.trim())],
    ["Documento (CPF/CNPJ)", Boolean(p.party.doc_digits)],
    ["Contato", p.contatos.length > 0],
    ["Endereço", p.enderecos.length > 0],
    ["Situação definida", p.party.status !== "rascunho"],
  ];
  const ok = checks.filter(([, v]) => v).length;
  return {
    pct: Math.round((ok / checks.length) * 100),
    faltando: checks.filter(([, v]) => !v).map(([k]) => k),
  };
}
