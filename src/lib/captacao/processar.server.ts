/**
 * 0395 — Captação: depois do teste, consulta o crédito (Assertiva) e aplica a decisão (aprova sozinho ou manda para o Daniel).
 * Roda logo ao concluir o teste (0407) e pela rotina de 1 minuto (/api/public/captacao/processar), como reserva.
 * A recusa nunca é automática. Falha de consulta fica na fila e tenta de novo (2, 4, 6… até 15 minutos, por até 3 dias; 0430).
 * Pré-aprovada: a mensagem da Lara com o link dos documentos sai na mesma hora (0430), sem esperar a rotina da Lara.
 */
type Admin = { rpc: (f: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as Admin;

/** O gatilho captacao_fila_ao_responder procura este começo de texto: não mudar sem mudar lá. */
export const AGUARDA_WHATSAPP = "Aguardando a candidata responder no WhatsApp para a consulta de crédito sair sozinha. A equipe pode consultar pela ficha.";

export async function processarLead(lead: string): Promise<{ lead: string; decisao?: string; erro?: string }> {
  const sb = await admin();
  try {
    // 0484: com a trava ligada, a consulta paga só sai sozinha para quem já comprovou o contato (resposta no WhatsApp,
    // teste aberto pela equipe/representante). Quem ainda não respondeu espera na fila; a resposta dela reabre na hora.
    const liberada = await sb.rpc("captacao_consulta_liberada", { _lead: lead });
    if (liberada.error) throw new Error(liberada.error.message);
    if (liberada.data === false) throw new Error(AGUARDA_WHATSAPP);
    const { consultarCreditoDaCandidata } = await import("@/lib/credito/credito.functions");
    const r = await consultarCreditoDaCandidata(lead, "automatica", null, false);
    if (!r.reaproveitada && r.situacao === "erro") throw new Error("A consulta de crédito falhou; tenta de novo em alguns minutos.");
    const d = await sb.rpc("captacao_decidir", { _lead: lead });
    if (d.error) throw new Error(d.error.message);
    const decisao = (d.data as { decisao?: string } | null)?.decisao ?? "";
    if (decisao === "aguardando") throw new Error("Aguardando teste ou consulta.");
    await sb.rpc("captacao_fila_concluir", { _lead: lead, _erro: null });
    if (decisao === "aprovada_automatica") {
      try {
        const lara = await import("@/lib/lara/fluxo.server");
        await lara.processarFila(5);
      } catch {
        console.error("[captacao] envio imediato da Lara não rodou; a rotina da Lara manda em seguida.");
      }
    }
    return { lead, decisao };
  } catch (e) {
    const erro = (e as Error).message.slice(0, 300);
    // sem CPF válido não adianta tentar de novo: vai direto para a revisão do Daniel
    if (/sem CPF válido|não encontrada/i.test(erro)) {
      await sb.rpc("captacao_revisar", { _lead: lead, _motivo: erro });
      await sb.rpc("captacao_fila_concluir", { _lead: lead, _erro: null });
      return { lead, decisao: "revisao" };
    }
    await sb.rpc("captacao_fila_concluir", { _lead: lead, _erro: erro });
    return { lead, erro };
  }
}

export async function processarFila(n = 10) {
  const sb = await admin();
  const { data, error } = await sb.rpc("captacao_fila_pegar", { _n: n });
  if (error) throw new Error(error.message);
  const leads = ((data ?? []) as unknown[]).map((x) => (typeof x === "string" ? x : String((x as Record<string, unknown>)["captacao_fila_pegar"] ?? x)));
  const resultados = [];
  for (const lead of leads) resultados.push(await processarLead(lead));
  return { processadas: resultados.length, resultados: resultados.map((r) => ({ decisao: r.decisao ?? null, erro: r.erro ?? null })) };
}

/** Reserva condicional: nunca toma uma candidata já reservada pela rotina. */
export async function processarLeadAoConcluir(lead: string): Promise<void> {
  const { supabaseAdmin: sb } = await import("@/integrations/supabase/client.server");
  const agora = Date.now();
  const { data, error } = await sb.from("captacao_fila" as never)
    .update({ proxima_em: new Date(agora + 180_000).toISOString() } as never)
    .eq("lead_id", lead).is("feito_em", null).eq("tentativas", 0)
    .lte("proxima_em", new Date(agora).toISOString()).select("lead_id");
  if (error) throw new Error("Não foi possível reservar a análise imediata.");
  if (!Array.isArray(data) || data.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      processarLead(lead),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, 20_000); }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
  // Se a requisição terminar antes da consulta, a reserva expira e a rotina retoma.
}

/** 0483 — Limite por endereço estourado: nenhuma consulta paga sai sozinha; a candidata vai para a revisão da equipe. */
export async function segurarConsultaPorLimite(lead: string): Promise<void> {
  const sb = await admin();
  const r = await sb.rpc("captacao_revisar", { _lead: lead, _motivo: "Muitas candidaturas concluídas do mesmo endereço de internet hoje. A consulta de crédito não foi feita sozinha; confira a candidata e consulte pela ficha." });
  if (r.error) throw new Error(r.error.message);
  await sb.rpc("captacao_fila_concluir", { _lead: lead, _erro: null });
}
