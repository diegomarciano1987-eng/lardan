/**
 * 0462 — Transporte Focus NFe para notas RECEBIDAS (Distribuição DF-e / MD-e). Somente servidor.
 * Mesmo token de produção da emissão (FOCUS_TOKEN_PRODUCAO) e a mesma trava de rede (FOCUS_EGRESS_ENABLED=true).
 *
 * Contrato oficial de GET /v2/nfes_recebidas (auditado no Pronttomob — não regredir):
 *  1. não existe `offset`: o único cursor é `versao` (devolve documentos com versão MAIOR que a informada);
 *  2. o "NSU" da Focus vem no campo `versao`;
 *  3. no máximo 100 registros por chamada; o cabeçalho X-Max-Version traz o próximo cursor;
 *  4. sem manifestação a nota chega como RESUMO (nfe_completa=false) e o XML é só o resNFe. O XML completo só
 *     existe depois da "ciência da operação" (ato neutro: não aceita nem recusa a mercadoria) e da próxima carga.
 * Pré-requisito no painel da Focus: empresa com certificado A1 vigente e "Manifestação do destinatário" habilitada.
 */

const BASE = { homologacao: "https://homologacao.focusnfe.com.br", producao: "https://api.focusnfe.com.br" } as const;
const CAMINHO = "/v2/nfes_recebidas";
export type AmbienteRecebidas = keyof typeof BASE;

export interface DocFocus {
  chave: string;
  versao: number;
  completa: boolean;
  manifestacao: string | null;
  situacao: string | null;
  emitente_nome: string | null;
  emitente_cnpj: string | null;
  valor_total: number;
  data_emissao: string | null;
}

/** O que o sincronizador precisa da Focus (os testes trocam por um falso). */
export interface TransporteRecebidas {
  listar(cnpj: string, versao: number): Promise<{ docs: DocFocus[]; maxVersao: number }>;
  baixarXml(cnpj: string, chave: string): Promise<string | null>;
  consultar(cnpj: string, chave: string): Promise<{ completa: boolean; manifestacao: string | null; situacao: string | null } | null>;
  manifestarCiencia(cnpj: string, chave: string): Promise<{ ok: boolean; mensagem: string; foraDoPrazo?: boolean }>;
  /** Confirmação da operação (mercadoria recebida): a SEFAZ aceita até 180 dias e também libera o XML completo. */
  confirmarOperacao(cnpj: string, chave: string): Promise<{ ok: boolean; mensagem: string; foraDoPrazo?: boolean }>;
}

export class ErroRecebidas extends Error {}

const sim = (v: unknown) => v === true || v === 1 || (typeof v === "string" && ["true", "1", "sim", "yes"].includes(v.trim().toLowerCase()));
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

export function normalizarDoc(d: Record<string, unknown>): DocFocus | null {
  const chave = String(d["chave_nfe"] ?? d["chave"] ?? d["chave_acesso"] ?? "").replace(/\D/g, "");
  if (chave.length !== 44) return null;
  return {
    chave,
    versao: n(d["versao"] ?? d["nsu"]),
    completa: sim(d["nfe_completa"]),
    manifestacao: (d["manifestacao_destinatario"] as string | null | undefined) ?? null,
    situacao: (d["situacao"] as string | null | undefined) ?? null,
    emitente_nome: (d["nome_emitente"] as string | null | undefined) ?? null,
    emitente_cnpj: String(d["documento_emitente"] ?? d["cnpj_emitente"] ?? "").replace(/\D/g, "") || null,
    valor_total: n(d["valor_total"]),
    data_emissao: typeof d["data_emissao"] === "string" ? (d["data_emissao"] as string).slice(0, 10) : null,
  };
}

function erroHttp(status: number, texto: string): ErroRecebidas {
  if (status === 401) return new ErroRecebidas("A Focus recusou o token (401). Confira o segredo FOCUS_TOKEN_PRODUCAO — token de homologação não serve em produção.");
  if (status === 403) return new ErroRecebidas("O token é válido, mas a Focus não libera notas recebidas para este CNPJ (403). No painel da Focus: certificado A1 vigente e \"Manifestação do destinatário\" habilitada para a empresa.");
  return new ErroRecebidas(`A Focus respondeu HTTP ${status} nas notas recebidas: ${texto.slice(0, 200)}`);
}

/**
 * Lê a resposta da Focus ao evento de ciência. A Focus responde HTTP 200 mesmo quando a SEFAZ REJEITA o evento:
 * o que vale é o `status_sefaz` (135/136 = evento registrado; 573 = ciência já existia; 596 = fora do prazo de 10 dias).
 */
export function lerRespostaCiencia(httpOk: boolean, texto: string): { ok: boolean; mensagem: string; foraDoPrazo?: boolean } {
  let st = "";
  let msg = "";
  try {
    const j = JSON.parse(texto) as Record<string, unknown>;
    st = String(j["status_sefaz"] ?? "");
    msg = String(j["mensagem_sefaz"] ?? j["mensagem"] ?? "");
  } catch { /* resposta que não é JSON: decide pelo HTTP */ }
  if (st === "573" || /duplicidade de evento/i.test(texto)) return { ok: true, mensagem: "ciência já registrada" };
  if (st === "596" || /ap[oó]s o prazo permitido/i.test(texto)) return { ok: false, foraDoPrazo: true, mensagem: msg || "Evento apresentado após o prazo permitido (10 dias)." };
  if (st && st !== "135" && st !== "136") return { ok: false, mensagem: `SEFAZ ${st}: ${msg}`.slice(0, 300) };
  return { ok: httpOk, mensagem: texto.slice(0, 300) };
}

export function transporteFocus(ambiente: AmbienteRecebidas = "producao"): TransporteRecebidas {
  const tokenEnv = ambiente === "producao" ? "FOCUS_TOKEN_PRODUCAO" : "FOCUS_TOKEN_HOMOLOGACAO";
  const token = process.env[tokenEnv];
  if (!token) throw new ErroRecebidas(`Falta o segredo ${tokenEnv} (Lovable > Secrets).`);
  if (process.env["FOCUS_EGRESS_ENABLED"] !== "true") throw new ErroRecebidas("Saída para a Focus desligada (FOCUS_EGRESS_ENABLED).");
  const auth = `Basic ${Buffer.from(`${token}:`).toString("base64")}`;
  const base = BASE[ambiente];
  const ir = (url: string, init: RequestInit = {}, aceita = "application/json") =>
    fetch(url, { ...init, signal: AbortSignal.timeout(30_000), headers: { Authorization: auth, Accept: aceita, ...(init.headers ?? {}) } });

  const manifestar = async (cnpj: string, chave: string, tipo: "ciencia" | "confirmacao") => {
    try {
      const r = await ir(`${base}${CAMINHO}/${chave}/manifesto?cnpj=${cnpj}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo }) });
      // 573 = duplicidade de evento: o evento já existe — não é erro
      return lerRespostaCiencia(r.ok, await r.text());
    } catch (e) { return { ok: false, mensagem: e instanceof Error ? e.message : "falha de rede" }; }
  };

  return {
    async listar(cnpj, versao) {
      let r: Response;
      try { r = await ir(`${base}${CAMINHO}?cnpj=${cnpj}&versao=${Math.max(0, versao)}`); }
      catch (e) { throw new ErroRecebidas(`Falha de rede ao consultar a Focus: ${e instanceof Error ? e.message : "erro"}`); }
      const texto = await r.text();
      if (r.status === 404) return { docs: [], maxVersao: versao };
      if (!r.ok) throw erroHttp(r.status, texto);
      let lista: Record<string, unknown>[];
      try {
        const j = JSON.parse(texto) as unknown;
        lista = Array.isArray(j) ? (j as Record<string, unknown>[]) : ((j as { documentos?: Record<string, unknown>[] }).documentos ?? []);
      } catch { throw new ErroRecebidas("A Focus devolveu uma resposta que não é JSON."); }
      const docs = lista.map(normalizarDoc).filter((d): d is DocFocus => d !== null);
      const maxVersao = Math.max(versao, n(r.headers.get("x-max-version")), ...docs.map((d) => d.versao));
      return { docs, maxVersao };
    },
    async baixarXml(cnpj, chave) {
      try {
        const r = await ir(`${base}${CAMINHO}/${chave}.xml?cnpj=${cnpj}`, {}, "application/xml");
        if (!r.ok) return null;
        const t = (await r.text()).trim();
        // resNFe é só o resumo da SEFAZ: não serve para conferir itens
        return t.startsWith("<") && /<(\w+:)?(nfeProc|NFe)\b/.test(t) ? t : null;
      } catch { return null; }
    },
    async consultar(cnpj, chave) {
      try {
        const r = await ir(`${base}${CAMINHO}/${chave}?cnpj=${cnpj}&completa=1`);
        if (!r.ok) return null;
        const d = (await r.json()) as Record<string, unknown>;
        return { completa: sim(d["nfe_completa"]), manifestacao: (d["manifestacao_destinatario"] as string | null) ?? null, situacao: (d["situacao"] as string | null) ?? null };
      } catch { return null; }
    },
    manifestarCiencia: (cnpj, chave) => manifestar(cnpj, chave, "ciencia"),
    confirmarOperacao: (cnpj, chave) => manifestar(cnpj, chave, "confirmacao"),
  };
}
