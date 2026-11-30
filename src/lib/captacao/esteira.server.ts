/**
 * 0435 — Captação depois dos documentos, sem ninguém clicar:
 *   conferir (IA lê as 4 fotos) → cadastro de consultora → contrato na ZapSign → a Lara avisa no WhatsApp.
 * Roda na rotina de 1 minuto (/api/public/captacao/processar), uma candidata por vez.
 * Nunca recusa: o que a conferência não fecha fica em "revisão" para uma pessoa; falha de serviço tenta de novo.
 */
import { GatewayError } from "@lovable.dev/ai-gateway";

type Admin = { rpc: (f: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as Admin;
async function chamar<T>(f: string, a: Record<string, unknown> = {}): Promise<T> {
  const r = await (await admin()).rpc(f, a);
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

type Item = { lead: string; etapa: "conferir" | "contrato"; nome: string; cpf: string | null; cidade: string | null; uf: string | null;
  docs: import("./documentos-ia.server").ArquivoDoc[] };

/** Falta de dado no cadastro ou CPF repetido não se resolve tentando de novo: para e mostra o motivo para a equipe. */
const PRECISA_DE_PESSOA = /Complete o cadastro|mais de um cadastro|sem CPF válido|FORMATO:|Documento inválido/i;

async function conferir(it: Item): Promise<string> {
  const ia = await import("./documentos-ia.server");
  const c = await ia.conferirDocumentos(it.docs, { nome: it.nome, cpf: it.cpf ?? "", cidade: it.cidade ?? "", uf: it.uf ?? "" });
  return chamar<string>("captacao_esteira_ia_registrar", { _lead: it.lead, _resultado: c.resultado, _ia: c, _modelo: ia.MODELO_CONFERENCIA });
}

async function contrato(lead: string): Promise<string> {
  const conv = await chamar<{ aguardar?: boolean; party_id?: string; contrato_assinado?: string | null }>("captacao_esteira_converter", { _lead: lead });
  if (conv.aguardar) return "aguardando_aprovacao";
  if (conv.contrato_assinado) {
    await chamar("captacao_esteira_contrato_registrar", { _lead: lead, _assinatura: conv.contrato_assinado, _ja_existia: true });
    return "assinado";
  }
  const { enviarContratoCaptacao } = await import("@/lib/zapsign/enviar.server");
  const r = await enviarContratoCaptacao(lead);
  await chamar("captacao_esteira_contrato_registrar", { _lead: lead, _assinatura: r.id, _ja_existia: r.jaExistia });
  return "aguardando_assinatura";
}

export async function processarItem(it: Item): Promise<{ etapa: string; erro: string | null }> {
  try {
    let etapa: string = it.etapa;
    if (etapa === "conferir") etapa = await conferir(it);
    if (etapa === "contrato") etapa = await contrato(it.lead);
    return { etapa, erro: null };
  } catch (e) {
    const bruto = (e as Error).message ?? "";
    // erro do serviço de IA: guarda só o tipo (nunca o conteúdo), e tenta de novo depois
    const erro = e instanceof GatewayError ? `Conferência automática indisponível (${e.code ?? "erro"}).` : bruto.replace(/^FORMATO:\s*/, "").slice(0, 300);
    await chamar("captacao_esteira_falha", { _lead: it.lead, _erro: erro, _parar: PRECISA_DE_PESSOA.test(bruto) }).catch(() => undefined);
    return { etapa: it.etapa, erro };
  }
}

/** A Lara manda o link do contrato: texto se a conversa está aberta (24 h), senão o modelo aprovado pela Meta. */
export async function avisarContratoPelaLara(n = 5) {
  type Pend = { lead: string; assinatura: string; wa: string; nome: string; link: string; janela: boolean };
  const lista = await chamar<Pend[]>("captacao_esteira_lara_pendentes", { _n: n });
  if (!lista?.length) return 0;
  const { TEXTO } = await import("@/lib/lara/textos");
  let modeloOk: boolean | null = null;
  let enviadas = 0;
  for (const p of lista) {
    try {
      const chave = `contrato:${p.assinatura}`;
      if (p.janela) {
        const texto = TEXTO.contrato(p.nome, p.link);
        await chamar("lara_enfileirar", { _lead: p.lead, _wa: p.wa, _tipo: "texto", _conteudo: { texto }, _registro: texto, _chave: chave });
      } else {
        const codigo = /^https:\/\/app\.zapsign\.com\.br\/verificar\/([A-Za-z0-9-]{8,80})$/.exec(p.link)?.[1];
        if (modeloOk === null) {
          const meta = await import("@/lib/lara/meta.server");
          modeloOk = (await meta.listarModelos()).some((m) => m.nome === "lara_contrato_assinatura" && m.status === "APPROVED");
        }
        if (!codigo || !modeloOk) { await chamar("captacao_esteira_lara_marcar", { _lead: p.lead, _enviada: false }); continue; }
        await chamar("lara_enfileirar", { _lead: p.lead, _wa: p.wa, _tipo: "template",
          _conteudo: { template: "lara_contrato_assinatura", params: [p.nome], url: codigo },
          _registro: `${TEXTO.contrato(p.nome, "")}\n[Assinar o contrato]`, _chave: chave });
      }
      await chamar("captacao_esteira_lara_marcar", { _lead: p.lead, _enviada: true });
      enviadas += 1;
    } catch (e) {
      console.error("[captacao] aviso do contrato pela Lara:", (e as Error).message.slice(0, 200));
      await chamar("captacao_esteira_lara_marcar", { _lead: p.lead, _enviada: false }).catch(() => undefined);
    }
  }
  return enviadas;
}

export async function processarEsteira(n = 1) {
  const itens = await chamar<Item[]>("captacao_esteira_pegar", { _n: n });
  const resultados = [];
  for (const it of itens ?? []) resultados.push(await processarItem(it));
  const avisos = await avisarContratoPelaLara().catch(() => 0);
  return { esteira: resultados, avisos_contrato: avisos };
}
