/**
 * 0495 — Peças extras da maleta pelos Correios (PAC contrato, Lardan → consultora).
 * Regras, "um envio vivo por lote de extras" e auditoria ficam no banco (extra_correios_*). As peças já estão
 * na maleta da consultora quando o lote é gravado; este envio só controla o pacote e o rastreio.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
type Ctx = { supabase: { rpc: Rpc }; userId: string };
const uuid = (v: unknown) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

async function servidor<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as unknown as { rpc: Rpc }).rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
type Dados = {
  movement_id: string; cycle_id: string; pecas: number; valor_declarado_cents: number; debito_vencido_cents: number; pendencias: string[];
  destinatario: import("./api.server").EnderecoCorreios; remetente: import("./api.server").EnderecoCorreios;
  envio_vivo: { id: string; status: string; codigo_objeto: string | null } | null;
};
/** Lê com a sessão de quem pediu: o banco confere a permissão e a carteira. */
async function dados(c: Ctx, movimento: string) {
  const { data, error } = await c.supabase.rpc("extra_correios_dados", { _movement: movimento });
  if (error) throw new Error(error.message);
  return data as Dados;
}
type Envio = { id: string; movement_id: string; cycle_id: string; prepostagem_id: string | null; rotulo_path: string | null; codigo_objeto: string | null; status: string };
async function envio(id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("extras_correios_envios" as never).select("id,movement_id,cycle_id,prepostagem_id,rotulo_path,codigo_objeto,status").eq("id", id).maybeSingle();
  return data as Envio | null;
}
/** O envio existe e quem pede pode mexer nesse lote (mesma conferência da prévia). */
async function envioPermitido(c: Ctx, id: string) {
  const e = await envio(id);
  if (!e) throw new Error("Envio não encontrado.");
  const { data, error } = await c.supabase.rpc("kit_cycle_in_scope", { _cycle_id: e.cycle_id });
  const { data: cap } = await c.supabase.rpc("has_capability", { _user_id: c.userId, _cap: "kit.manage" });
  if (error || data !== true || cap !== true) throw new Error("Sem permissão para este envio.");
  return e;
}

export const extraCorreiosPrevia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { movimentoId: string }) => { if (!uuid(d?.movimentoId)) throw new Error("Pedido inválido."); return d; })
  .handler(async ({ data, context }) => {
    const d = await dados(context as unknown as Ctx, data.movimentoId);
    const api = await import("./api.server");
    const cfg = api.configCorreios();
    const dest = d.destinatario;
    return {
      pecas: d.pecas, valor_declarado_cents: d.valor_declarado_cents, debito_vencido_cents: d.debito_vencido_cents, pendencias: d.pendencias,
      envio_vivo: d.envio_vivo, configurado: cfg.pronto, ambiente: cfg.ambiente,
      destinatario: { nome: dest?.nome ?? null, cidade: dest?.cidade ?? null, uf: dest?.uf ?? null, cep: dest?.cep ?? null },
    };
  });

export const extraCorreiosEnviar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { movimentoId: string }) => { if (!uuid(d?.movimentoId)) throw new Error("Pedido inválido."); return d; })
  .handler(async ({ data, context }) => {
    const c = context as unknown as Ctx;
    const api = await import("./api.server");
    const cfg = api.configCorreios();
    if (!cfg.pronto) throw new Error(`Correios não configurado: falta ${cfg.faltando.join(", ")}.`);
    const d = await dados(c, data.movimentoId);
    const vd = await import("./valor-declarado");
    const montar = (faixa?: import("./valor-declarado").FaixaValorDeclarado) => {
      const corpo = api.corpoPrePostagem({ direcao: "ida", remetente: d.remetente, destinatario: d.destinatario,
        valorDeclaradoCents: d.valor_declarado_cents, referencia: `Extras ${data.movimentoId.slice(0, 8)}`, faixa });
      corpo.itensDeclaracaoConteudo = [{ conteudo: "Semijoias (bijuterias) em consignação", quantidade: String(Math.max(1, d.pecas)),
        valor: (vd.valorDeclaradoAceito(d.valor_declarado_cents, faixa) / 100).toFixed(2) }];
      return corpo;
    };
    let corpo = montar();
    const envioId = await servidor<string>("extra_correios_abrir", {
      _movement: data.movimentoId, _ambiente: cfg.ambiente, _servico: corpo.codigoServico,
      _valor_cents: vd.valorDeclaradoAceito(d.valor_declarado_cents), _payload: corpo, _ator: c.userId,
    });
    const falhou = (erro: string) => servidor("extra_correios_resultado", { _id: envioId, _ok: false, _resposta: null, _codigo: null, _prepostagem: null, _frete_cents: null, _prazo: null, _erro: erro });
    let r: { http: number; dados: unknown };
    try {
      r = await api.criarPrePostagem(corpo);
      const faixa = r.http >= 300 ? vd.faixaDoErro(String(((r.dados ?? {}) as Record<string, unknown>)["erro"] ?? "")) : null;
      if (faixa) { corpo = montar(faixa); r = await api.criarPrePostagem(corpo); }
    } catch (e) { await falhou((e as Error).message); throw new Error((e as Error).message); }
    const o = (r.dados ?? {}) as Record<string, unknown>;
    const ok = r.http < 300 && typeof o["codigoObjeto"] === "string" && typeof o["id"] === "string";
    const frete = typeof o["precoPrePostagem"] === "number" ? Math.round((o["precoPrePostagem"] as number) * 100) : null;
    await servidor("extra_correios_resultado", {
      _id: envioId, _ok: ok, _resposta: o, _codigo: ok ? o["codigoObjeto"] : null, _prepostagem: ok ? o["id"] : null,
      _frete_cents: frete, _prazo: null, _erro: ok ? null : String(o["erro"] ?? "Os Correios recusaram a pré-postagem."),
    });
    if (!ok) throw new Error(String(o["erro"] ?? "Os Correios recusaram a pré-postagem."));
    let rotulo: string | null = null;
    try { rotulo = await guardarRotulo(envioId, d.cycle_id, String(o["id"])); } catch { rotulo = null; }
    return { envioId, codigoObjeto: String(o["codigoObjeto"]), rotulo, aviso: rotulo ? null : "Etiqueta ainda não ficou pronta: use \"Etiqueta\" em instantes." };
  });

async function guardarRotulo(envioId: string, cycleId: string, idPre: string): Promise<string> {
  const api = await import("./api.server");
  const pdf = await api.rotuloPdf(idPre);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const caminho = `extras/${cycleId}/${envioId}.pdf`;
  const up = await supabaseAdmin.storage.from("correios").upload(caminho, pdf, { contentType: "application/pdf", upsert: true });
  if (up.error) throw new Error(up.error.message);
  await servidor("extra_correios_rotulo", { _id: envioId, _path: caminho });
  const s = await supabaseAdmin.storage.from("correios").createSignedUrl(caminho, 60);
  return s.data?.signedUrl ?? "";
}

export const extraCorreiosEtiqueta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { envioId: string }) => { if (!uuid(d?.envioId)) throw new Error("Pedido inválido."); return d; })
  .handler(async ({ data, context }) => {
    const e = await envioPermitido(context as unknown as Ctx, data.envioId);
    if (!e.prepostagem_id) throw new Error("Envio sem pré-postagem.");
    if (e.rotulo_path) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const s = await supabaseAdmin.storage.from("correios").createSignedUrl(e.rotulo_path, 60);
      if (s.data?.signedUrl) return { url: s.data.signedUrl };
    }
    return { url: await guardarRotulo(e.id, e.cycle_id, e.prepostagem_id) };
  });

/** Rastreio das peças extras (de um ciclo, ou de todas as pendentes pela rotina automática). */
export async function atualizarRastrosExtras(cycleId?: string) {
  const api = await import("./api.server");
  if (!api.configCorreios().pronto) return { consultados: 0, entregues: 0, erros: 0 };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let q = supabaseAdmin.from("extras_correios_envios" as never).select("id,codigo_objeto")
    .not("codigo_objeto", "is", null).in("status", ["pre_postada", "postada", "em_transito"]).limit(60);
  if (cycleId) q = q.eq("cycle_id", cycleId);
  const { data } = await q;
  let entregues = 0, erros = 0;
  const lista = (data ?? []) as { id: string; codigo_objeto: string }[];
  for (const e of lista) {
    try {
      const r = await api.eventosRastro(e.codigo_objeto);
      if (r.http >= 300) { erros++; continue; }
      const s = await servidor<{ status: string }>("extra_correios_rastro", { _id: e.id, _eventos: r.eventos });
      if (s.status === "entregue") entregues++;
    } catch { erros++; }
  }
  return { consultados: lista.length, entregues, erros };
}

export const extraCorreiosRastrear = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { envioId: string }) => { if (!uuid(d?.envioId)) throw new Error("Pedido inválido."); return d; })
  .handler(async ({ data, context }) => {
    const e = await envioPermitido(context as unknown as Ctx, data.envioId);
    return atualizarRastrosExtras(e.cycle_id);
  });

export const extraCorreiosCancelar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { envioId: string; motivo: string }) => {
    if (!uuid(d?.envioId) || (d?.motivo ?? "").trim().length < 3) throw new Error("Informe o motivo.");
    return { envioId: d.envioId, motivo: d.motivo.trim().slice(0, 300) };
  })
  .handler(async ({ data, context }) => {
    const c = context as unknown as Ctx;
    const e = await envioPermitido(c, data.envioId);
    if (e.codigo_objeto && e.status === "pre_postada") {
      const api = await import("./api.server");
      const r = await api.cancelarPrePostagem(e.codigo_objeto);
      if (r.http >= 300) throw new Error(String((r.dados as Record<string, unknown> | null)?.["erro"] ?? "Os Correios não cancelaram."));
    }
    await servidor("extra_correios_cancelar", { _id: e.id, _motivo: data.motivo, _ator: c.userId });
    return { ok: true };
  });
