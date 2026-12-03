/**
 * 0462 — Ações de servidor das notas recebidas (Estoque › Notas fiscais).
 * O usuário só pede; o banco confere a permissão (nfe_sync_abrir / nfe_pode_sincronizar), o servidor fala com a Focus
 * e grava pelo executor interno (service_role), sempre com o usuário como ator. Sincronização só por clique (sem robô).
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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin.rpc as unknown as Rpc)(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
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
    const ab = await rpcUsuario<{ log_id: string; nonce: string; ult_versao: number; cnpj: string | null }>(c, "nfe_sync_abrir");
    const cnpj = (ab.cnpj || process.env["FOCUS_CNPJ_EMITENTE"] || "").replace(/\D/g, "");
    let fim: ResultadoSincronizarNotas = { status: "erro", mensagem: "", importados: 0, resumos: 0, completadas: 0, manifestadas: 0, erros: [] };
    let ultVersao = Number(ab.ult_versao) || 0;
    let encontrados = 0;
    try {
      const { transporteFocus } = await import("./focus-recebidas.server");
      const { sincronizarNotasRecebidas } = await import("./sincronizar-notas");
      const r = await sincronizarNotasRecebidas({
        transporte: transporteFocus("producao"),
        cnpj,
        ultVersao,
        ator: c.userId,
        gravar: (carga) => rpcServidor<{ novo: boolean; completada: boolean }>("nfe_recebida_gravar", { _p: carga }),
        registrarManifestacao: (m) => rpcServidor<void>("nfe_manifestacao_registrar", { _p: m }),
        aguardandoXml: () => rpcServidor<{ chave: string; manifestada: boolean }[]>("nfe_aguardando_xml", { _limite: 80 }),
        chavesCompletas: async (chaves) => new Set(await rpcServidor<string[]>("nfe_chaves_completas", { _chaves: chaves })),
      });
      ultVersao = r.ultVersao;
      encontrados = r.encontrados;
      fim = { status: r.status, mensagem: r.mensagem, importados: r.importados, resumos: r.resumos, completadas: r.completadas, manifestadas: r.manifestadas, erros: r.erros.slice(0, 20) };
    } catch (e) {
      fim = { ...fim, status: "erro", mensagem: e instanceof Error ? e.message : "Falha inesperada na sincronização." };
    }
    await rpcServidor<void>("nfe_sync_encerrar", { _p: {
      nonce: ab.nonce, status: fim.status, mensagem: fim.mensagem, ult_versao: ultVersao, encontrados,
      importados: fim.importados, resumos: fim.resumos, completadas: fim.completadas, manifestadas: fim.manifestadas, erro: fim.erros.join("\n"),
    } });
    return fim;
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
