/**
 * 0394 — Consulta de crédito da candidata (Assertiva) e data de nascimento.
 * Quem consulta: equipe com candidaturas.edit. O banco decide se pode (CPF, reaproveitamento de 30 dias, limite diário)
 * e aplica a regra por idade. A chave da API nunca sai do servidor.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Admin = { rpc: (f: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as Admin;

export type ResultadoCredito = {
  id: string; situacao: "ok" | "cpf_nao_encontrado" | "sem_score" | "erro"; resultado: "aprovada_regra" | "revisar";
  motivo: string; score: number | null; idade: number | null; score_minimo: number | null;
};

/** Usado pela tela (manual) e, depois, pelo robô de WhatsApp (automática, sem usuário). */
export async function consultarCreditoDaCandidata(lead: string, origem: "manual" | "automatica", usuario: string | null, forcar = false) {
  const sb = await admin();
  const prep = await sb.rpc("candidatura_credito_preparar", { _lead: lead, _forcar: forcar, _usuario: usuario });
  if (prep.error) throw new Error(prep.error.message);
  const p = prep.data as { pode: boolean; motivo?: string; cpf?: string; reaproveitar?: boolean };
  if (!p.pode) {
    if (p.reaproveitar) return { reaproveitada: true as const, motivo: p.motivo ?? "" };
    throw new Error(p.motivo ?? "Não foi possível consultar.");
  }
  const { consultarCreditoPF, ErroAssertiva } = await import("./assertiva.server");
  if (!p.cpf) throw new Error("Candidatura sem CPF válido.");
  let http = 0;
  let corpo: Record<string, unknown> = {};
  try {
    ({ http, corpo } = await consultarCreditoPF(p.cpf));
  } catch (e) {
    // chave ausente/recusada, sem permissão ou consulta repetida (429): nada foi cobrado; avisa a equipe sem gravar
    if (e instanceof ErroAssertiva) throw new Error(e.message);
    http = 0; // rede ou tempo esgotado: grava como "erro" para ficar no histórico
  }
  const reg = await sb.rpc("candidatura_credito_registrar", { _lead: lead, _http: http, _resposta: corpo, _origem: origem, _usuario: usuario });
  if (reg.error) throw new Error(reg.error.message);
  return { reaproveitada: false as const, ...(reg.data as ResultadoCredito) };
}

export const creditoConsultar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ lead: z.string().uuid(), forcar: z.boolean().default(false) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as unknown as { userId: string };
    const r = await consultarCreditoDaCandidata(data.lead, "manual", c.userId, data.forcar);
    if (!r.reaproveitada && r.situacao === "erro") return r;
    // 0412: a consulta feita pela tela também aplica a decisão (antes ficava parada até a rotina)
    try {
      const sb = await admin();
      const d = await sb.rpc("captacao_decidir", { _lead: data.lead });
      if (d.error) throw new Error("Não foi possível aplicar a decisão.");
      if (!d.error && (d.data as { decisao?: string } | null)?.decisao !== "aguardando") {
        await sb.rpc("captacao_fila_concluir", { _lead: data.lead, _erro: null });
      }
    } catch {
      console.error("[credito] decisão depois da consulta manual não rodou; a rotina retoma pela fila.");
    }
    return r;
  });

export const nascimentoDefinir = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ lead: z.string().uuid(), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as unknown as { userId: string };
    const sb = await admin();
    const r = await sb.rpc("candidatura_nascimento_definir", { _lead: data.lead, _data: data.data, _usuario: c.userId });
    if (r.error) throw new Error(r.error.message.includes("permiss") ? "Sem permissão." : r.error.message);
    return { ok: true };
  });

/**
 * 0440 — o representante consulta o CPF da candidata da própria carteira quando quiser (opcional para ele).
 * Reaproveita a consulta dos últimos 30 dias; nunca devolve o relatório, só se consultou.
 */
export const repCreditoConsultar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ rep: z.string().uuid(), lead: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as unknown as { supabase: Admin };
    // a carteira é conferida no banco, no papel de quem chamou
    const dono = await c.supabase.rpc("rep_candidata_situacao", { _rep: data.rep, _lead: data.lead });
    if (dono.error) throw new Error("Esta candidata não está na sua carteira.");
    const sit = dono.data as { liberada?: boolean; situacao?: string } | null;
    if (!sit || sit.liberada || sit.situacao === "reprovada") return { consultou: false, aviso: "Esta candidatura não está mais aberta." };
    try {
      const r = await consultarCreditoDaCandidata(data.lead, "automatica", null, false);
      if (!r.reaproveitada && r.situacao === "erro") return { consultou: false, aviso: "A Assertiva não respondeu agora. Pode seguir sem a consulta." };
    } catch (e) {
      console.error("[credito] consulta pedida pelo representante não rodou:", (e as Error).message.slice(0, 120));
      return { consultou: false, aviso: "Não foi possível consultar agora. Pode seguir sem a consulta." };
    }
    try {
      const sb = await admin();
      const d = await sb.rpc("captacao_decidir", { _lead: data.lead });
      if (!d.error && (d.data as { decisao?: string } | null)?.decisao !== "aguardando") await sb.rpc("captacao_fila_concluir", { _lead: data.lead, _erro: null });
    } catch {
      console.error("[credito] decisão depois da consulta do representante não rodou; a rotina retoma pela fila.");
    }
    return { consultou: true, aviso: null as string | null };
  });
