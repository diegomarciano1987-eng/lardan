/**
 * 0462 — Ações de servidor das notas recebidas (Estoque › Notas fiscais).
 * O usuário só pede; o banco confere a permissão (nfe_sync_abrir / nfe_pode_sincronizar), o servidor fala com a Focus
 * e grava pelo executor interno (service_role), sempre com o usuário como ator. Além do clique, roda sozinha às 8h e às 14h (0467), só a partir da data de corte (0466).
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
type Ctx = { supabase: { rpc: Rpc }; userId: string };

async function rpcUsuario<T>(c: Ctx, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await c.supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
async function rpcServidor<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const m = await import("./sincronizar-notas.server");
  return m.rpcServidor<T>(fn, args);
}

export interface ResultadoSincronizarNotas {
  status: "sucesso" | "parcial" | "erro";
  mensagem: string;
  importados: number;
  resumos: number;
  completadas: number;
  manifestadas: number;
  erros: string[];
}

export const sincronizarNotasSefaz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ResultadoSincronizarNotas> => {
    const c = context as unknown as Ctx;
    const ab = await rpcUsuario<{ log_id: string; nonce: string; ult_versao: number; cnpj: string | null; data_corte: string | null }>(c, "nfe_sync_abrir");
    const { executarSincronizacao } = await import("./sincronizar-notas.server");
    return executarSincronizacao(ab, c.userId);
  });

/** XML enviado à mão (o fornecedor mandou por e-mail, ou a Focus ainda não liberou o completo). */
export const importarXmlNota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { xml: string }) => {
    if (typeof d?.xml !== "string" || !d.xml.trim()) throw new Error("Envie o arquivo XML da nota.");
    if (d.xml.length > 3_000_000) throw new Error("Arquivo grande demais para um XML de NF-e (máx. 3 MB).");
    return d;
  })
  .handler(async ({ data, context }) => {
    const c = context as unknown as Ctx;
    if (!(await rpcUsuario<boolean>(c, "nfe_pode_sincronizar"))) throw new Error("Seu perfil não importa notas de compra.");
    const { lerXmlNfe, cargaDaNota, sha256Hex } = await import("./nfe-xml");
    const nota = lerXmlNfe(data.xml);
    if (!nota.validacao.autorizada) throw new Error("O XML não traz o protocolo de autorização da SEFAZ (procNFe). Peça ao fornecedor o XML autorizado.");
    if (nota.validacao.tp_amb && nota.validacao.tp_amb !== "1") throw new Error("XML de homologação: sem valor fiscal.");
    const r = await rpcServidor<{ id: string; novo: boolean; completada: boolean }>("nfe_recebida_gravar", {
      _p: cargaDaNota(nota, { xml: data.xml, sha: await sha256Hex(data.xml), origem: "upload", ator: c.userId }),
    });
    return { id: r.id, novo: r.novo, completada: r.completada, numero: nota.numero, emitente: nota.emitente_nome, itens: nota.itens.length };
  });

/** Nota com mais de 10 dias (ciência recusada): confirma o recebimento na SEFAZ e busca o XML completo. Só por clique. */
export const confirmarRecebimentoNotaSefaz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => {
    if (typeof d?.id !== "string" || !/^[0-9a-f-]{36}$/i.test(d.id)) throw new Error("Nota inválida.");
    return d;
  })
  .handler(async ({ data, context }) => {
    const c = context as unknown as Ctx;
    if (!(await rpcUsuario<boolean>(c, "nfe_pode_sincronizar"))) throw new Error("Seu perfil não confirma notas de compra.");
    const n = await rpcUsuario<{ chave: string; completa: boolean; situacao: string }>(c, "nfe_recebida_detalhe", { _id: data.id });
    if (n.completa) return { confirmada: true, xml: true, mensagem: "Esta nota já está com o XML completo." };
    if (n.situacao !== "autorizada") throw new Error("Esta nota não está autorizada na SEFAZ: não dá para confirmar o recebimento.");
    const cnpj = (await rpcServidor<string | null>("nfe_cnpj_lardan")) || process.env["FOCUS_CNPJ_EMITENTE"] || "";
    const { transporteFocus } = await import("./focus-recebidas.server");
    const { confirmarRecebimentoNota } = await import("./sincronizar-notas");
    return confirmarRecebimentoNota({
      transporte: transporteFocus("producao"), cnpj, chave: n.chave, ator: c.userId,
      gravar: (carga) => rpcServidor<{ novo: boolean; completada: boolean }>("nfe_recebida_gravar", { _p: carga }),
      registrarManifestacao: (m) => rpcServidor<void>("nfe_manifestacao_registrar", { _p: m }),
    });
  });
