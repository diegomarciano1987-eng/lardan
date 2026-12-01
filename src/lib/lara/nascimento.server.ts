/**
 * 0441 — Cadastro do site sem data de nascimento (a regra de crédito depende da idade): a Lara pede a data no WhatsApp,
 * uma única vez por candidata e só depois que a consulta trouxe o score.
 * Conversa aberta (24 h): texto direto. Fora da janela: só o modelo lara_nascimento_confirmar, quando a Meta já aprovou.
 * Sem resposta em 24 h, a conversa passa para uma pessoa (lara_nascimento_prazos). Quem decide se pode pedir é o banco.
 */
import { TEXTO } from "./textos";

type Rpc = (f: string, a?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
async function chamar<T>(f: string, a: Record<string, unknown> = {}): Promise<T> {
  const sb = (await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as { rpc: Rpc };
  const r = await sb.rpc(f, a);
  if (r.error) throw new Error(`${f}: ${r.error.message}`);
  return r.data as T;
}

type Pendente = { lead: string; nome: string | null; wa: string; janela_aberta: boolean };
const MODELO = "lara_nascimento_confirmar";

export async function rodarNascimento(agora = new Date()): Promise<{ pedidos: number; vencidos: number }> {
  const vencidos = (await chamar<number | null>("lara_nascimento_prazos")) ?? 0;
  const lista = (await chamar<Pendente[] | null>("lara_nascimento_pendentes", { _n: 10 })) ?? [];
  let pedidos = 0;
  let modeloOk: boolean | null = null;
  for (const p of lista) {
    try {
      const nome = p.nome ?? "";
      if (p.janela_aberta) {
        const texto = TEXTO.nascimentoPedir(nome);
        if (await chamar<boolean>("lara_nascimento_pedir", { _lead: p.lead, _via: "texto", _conteudo: { texto }, _registro: texto })) pedidos += 1;
        continue;
      }
      // fora da janela: confere o modelo na Meta no máximo uma vez por rodada, e só de 10 em 10 minutos
      if (modeloOk === null) {
        modeloOk = false;
        if (agora.getUTCMinutes() % 10 === 0) {
          const meta = await import("./meta.server");
          modeloOk = (await meta.listarModelos()).some((m) => m.nome === MODELO && m.status === "APPROVED");
        }
      }
      if (!modeloOk) continue;
      const ok = await chamar<boolean>("lara_nascimento_pedir", {
        _lead: p.lead, _via: "template", _conteudo: { template: MODELO, params: [nome || "tudo bem"] },
        _registro: "Pedido da data de nascimento (modelo): o cadastro veio sem a data",
      });
      if (ok) pedidos += 1;
    } catch (e) {
      console.error("[lara] pedido da data de nascimento:", (e as Error).message.slice(0, 200));
    }
  }
  return { pedidos, vencidos };
}
