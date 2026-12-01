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

/**
 * 0443 — Contrato assinado: só agora sai o convite do Portal da Consultora (e-mail; e pela Lara se a conversa está aberta)
 * e, se ninguém escolheu o destino, a candidata cai direto no Comercial Interno (feito no banco, auditado).
 */
export async function depoisDaAssinatura(n = 3) {
  type Pos = { lead: string; nome: string; email: string | null; convidar: boolean; motivo: string | null; interno: boolean; wa: string | null; janela: boolean };
  const lista = (await chamar<Pos[] | null>("captacao_pos_assinatura_pegar", { _n: n })) ?? [];
  let convites = 0;
  for (const p of lista) {
    if (!p.convidar) continue;
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const token = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
      const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      const hash = Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
      const c = await chamar<{ ok: boolean; id?: string; email?: string; nome?: string; conflito?: string }>("captacao_convite_criar", { _lead: p.lead, _token_hash: hash });
      if (!c.ok || !c.id || !c.email) continue;
      const link = `https://www.lardan.com.br/convite/${token}`;
      let ok = false;
      let erro = "";
      try {
        const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
        const expira = new Date(Date.now() + 48 * 3600e3).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
        const r = await sendTemplateEmail("convite-acesso", c.email, { templateData: { nome: (c.nome ?? p.nome).split(" ")[0], link, expira }, idempotencyKey: `convite-${c.id}-1` });
        ok = r.sent;
        if (!ok) erro = "E-mail bloqueado pelo destinatário (descadastro ou devolução).";
      } catch (e) { erro = ((e as Error).message ?? "falha no envio").slice(0, 200); }
      await chamar("captacao_convite_envio", { _lead: p.lead, _id: c.id, _ok: ok, _erro: erro });
      if (ok) convites += 1;
      // conversa aberta (ela falou nas últimas 24 h): a Lara também entrega o link, para não depender do e-mail
      if (p.janela && p.wa) {
        const { TEXTO } = await import("@/lib/lara/textos");
        const texto = TEXTO.portal(p.nome, link);
        await chamar("lara_enfileirar", { _lead: p.lead, _wa: p.wa, _tipo: "texto", _conteudo: { texto }, _registro: TEXTO.portal(p.nome, "[link do convite]"), _chave: `portal:${p.lead}` });
      }
    } catch (e) {
      console.error("[captacao] convite depois da assinatura:", (e as Error).message.slice(0, 200));
    }
  }
  return { assinadas: lista.length, internos: lista.filter((p) => p.interno).length, convites };
}

const FASE_PARADA: Record<string, string> = {
  documentos: "sem enviar os documentos", conferencia: "na conferência dos documentos", pessoa: "esperando uma pessoa conferir",
  contrato: "sem assinar o contrato", montagem: "com contrato assinado e sem maleta",
};

/** 0443 — Avisa a equipe (notificação no celular/computador): conferência que precisa de uma pessoa e aprovada parada há mais de 48 h. */
export async function avisarEquipe() {
  type Alertas = { pessoa: { lead: string; nome: string; motivo: string }[]; paradas: { lead: string; nome: string; fase: string; horas: number }[] };
  const a = await chamar<Alertas>("captacao_alertas_pegar");
  const pessoa = a?.pessoa ?? [];
  const paradas = a?.paradas ?? [];
  if (!pessoa.length && !paradas.length) return { pessoa: 0, paradas: 0 };
  const { enviarAvisoPush } = await import("@/lib/push/notificar.server");
  const url = "/admin/candidaturas?vista=aprovadas";
  if (pessoa.length === 1) {
    const p = pessoa[0]!;
    await enviarAvisoPush({ titulo: "Documentos: precisa de uma pessoa", corpo: `${p.nome} — ${p.motivo}`.slice(0, 180), url: `/admin/candidaturas/${p.lead}`, tag: `cap-pessoa-${p.lead}` }).catch(() => undefined);
  } else if (pessoa.length > 1) {
    await enviarAvisoPush({ titulo: `${pessoa.length} candidatas precisam de uma pessoa`, corpo: `A conferência dos documentos não fechou: ${pessoa.slice(0, 3).map((p) => p.nome.split(" ")[0]).join(", ")}${pessoa.length > 3 ? "…" : ""}`, url, tag: "cap-pessoa" }).catch(() => undefined);
  }
  if (paradas.length === 1) {
    const p = paradas[0]!;
    await enviarAvisoPush({ titulo: "Aprovada parada há mais de 48 h", corpo: `${p.nome} está há ${Math.floor(p.horas / 24)} dia(s) ${FASE_PARADA[p.fase] ?? "parada"}.`, url: `/admin/candidaturas/${p.lead}`, tag: `cap-48h-${p.lead}` }).catch(() => undefined);
  } else if (paradas.length > 1) {
    await enviarAvisoPush({ titulo: `${paradas.length} aprovadas paradas há mais de 48 h`, corpo: `${paradas.slice(0, 3).map((p) => p.nome.split(" ")[0]).join(", ")}${paradas.length > 3 ? "…" : ""}. Veja o motivo de cada uma em Aprovadas.`, url, tag: "cap-48h" }).catch(() => undefined);
  }
  return { pessoa: pessoa.length, paradas: paradas.length };
}

export async function processarEsteira(n = 1) {
  const itens = await chamar<Item[]>("captacao_esteira_pegar", { _n: n });
  const resultados = [];
  for (const it of itens ?? []) resultados.push(await processarItem(it));
  const avisos = await avisarContratoPelaLara().catch(() => 0);
  const assinatura = await depoisDaAssinatura().catch((e) => { console.error("[captacao] depois da assinatura:", (e as Error).message.slice(0, 200)); return null; });
  const equipe = await avisarEquipe().catch((e) => { console.error("[captacao] avisos da equipe:", (e as Error).message.slice(0, 200)); return null; });
  return { esteira: resultados, avisos_contrato: avisos, assinatura, equipe };
}
