/**
 * 0520 — e-mail diário das contas a pagar (6h30 de Brasília). Só servidor.
 * O destinatário vem do cadastro no banco (central_emails), nunca do pedido; o envio é reservado uma vez por dia.
 */
import { sendTemplateEmail } from "@/lib/email-templates/send-email";

type Rpc = { rpc: (f: string, a?: object) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
const TIPO = "contas_pagar_hoje";

export function hojeSaoPaulo(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

export async function enviarContasPagarDoDia(): Promise<{ enviado: boolean; motivo?: string; titulos?: number }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as Rpc;
  // O quadro do sino já amanhece conferido, mesmo que ninguém tenha aberto o sistema ainda.
  await db.rpc("central_avisos_gerar", { _so_se_velho: false });

  const dia = hojeSaoPaulo();
  const reserva = await db.rpc("central_email_reservar", { _tipo: TIPO, _dia: dia });
  if (reserva.error) throw new Error(reserva.error.message);
  const destinatario = typeof reserva.data === "string" ? reserva.data : null;
  if (!destinatario) return { enviado: false, motivo: "já enviado hoje ou envio desligado" };

  try {
    const resumo = await db.rpc("contas_pagar_resumo", { _dia: dia });
    if (resumo.error) throw new Error(resumo.error.message);
    const dados = (resumo.data ?? {}) as Record<string, unknown>;
    const r = await sendTemplateEmail("contas-a-pagar-hoje", destinatario, {
      templateData: dados,
      idempotencyKey: `contas-a-pagar-hoje-${dia}`,
    });
    if (!r.sent) {
      await db.rpc("central_email_falhou", { _tipo: TIPO, _dia: dia, _erro: "destinatário bloqueado para receber e-mails" });
      return { enviado: false, motivo: "destinatário bloqueado" };
    }
    return { enviado: true, titulos: Number(dados["hoje_qtd"] ?? 0) };
  } catch (e) {
    await db.rpc("central_email_falhou", { _tipo: TIPO, _dia: dia, _erro: (e as Error).message });
    throw e;
  }
}
