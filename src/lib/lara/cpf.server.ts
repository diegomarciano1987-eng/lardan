/**
 * 0439 — CPF não localizado na consulta: a Lara pede os 11 números no WhatsApp, uma única vez por candidata.
 * Conversa aberta (24 h): texto direto. Fora da janela: só o modelo lara_cpf_confirmar, quando a Meta já aprovou.
 * Sem resposta em 24 h, a conversa passa para uma pessoa (lara_cpf_prazos). Quem decide se pode pedir é o banco.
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
const MODELO = "lara_cpf_confirmar";

export async function rodarCpf(agora = new Date()): Promise<{ pedidos: number; vencidos: number }> {
  const vencidos = (await chamar<number | null>("lara_cpf_prazos")) ?? 0;
  const lista = (await chamar<Pendente[] | null>("lara_cpf_pendentes", { _n: 10 })) ?? [];
  let pedidos = 0;
  let modeloOk: boolean | null = null;
  for (const p of lista) {
    try {
      const nome = p.nome ?? "";
      if (p.janela_aberta) {
        const texto = TEXTO.cpfPedir(nome);
        if (await chamar<boolean>("lara_cpf_pedir", { _lead: p.lead, _via: "texto", _conteudo: { texto }, _registro: texto })) pedidos += 1;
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
      const ok = await chamar<boolean>("lara_cpf_pedir", {
        _lead: p.lead, _via: "template", _conteudo: { template: MODELO, params: [nome || "tudo bem"] },
        _registro: "Pedido de CPF (modelo): a consulta não localizou o CPF do cadastro",
      });
      if (ok) pedidos += 1;
    } catch (e) {
      console.error("[lara] pedido de CPF:", (e as Error).message.slice(0, 200));
    }
  }
  return { pedidos, vencidos };
}
