/**
 * 0466/0467 — Execução da sincronização de notas recebidas, igual para o botão (usuário) e para o horário (8h e 14h).
 * Quem chama já abriu a sessão (nfe_sync_abrir pelo usuário, nfe_sync_abrir_servico pelo horário); aqui o servidor
 * fala com a Focus, grava pelo executor interno e SEMPRE encerra a sessão, mesmo em falha.
 */
export interface SessaoSync { log_id: string; nonce: string; ult_versao: number; cnpj: string | null; data_corte: string | null }
export interface ResultadoSincronizarNotas {
  status: "sucesso" | "parcial" | "erro";
  mensagem: string;
  importados: number;
  resumos: number;
  completadas: number;
  manifestadas: number;
  erros: string[];
}
type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

export async function rpcServidor<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin.rpc as unknown as Rpc)(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function executarSincronizacao(ab: SessaoSync, ator: string | null): Promise<ResultadoSincronizarNotas> {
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
      ator,
      dataCorte: ab.data_corte,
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
}
