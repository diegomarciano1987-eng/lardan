/**
 * LARDAN — recebimento da candidatura do site.
 *
 * O envio passa pelo servidor por um motivo de segurança: IP e user-agent são
 * lidos dos cabeçalhos reais da requisição, nunca de um campo enviado pelo
 * navegador. O restante (UTM, referência, idioma) vem do cliente porque só ele
 * conhece esses dados, e é gravado como dado bruto, sem dedução.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DECLARACAO_MAIORIDADE, conferirMaioridade } from "./maioridade";

const texto = (max: number) => z.string().trim().max(max).optional();

const Entrada = z.object({
  payload: z.object({
    first_name: z.string().trim().min(2).max(80),
    last_name: z.string().trim().min(2).max(120),
    cpf: z
      .string()
      .trim()
      .transform((v) => v.replace(/\D/g, ""))
      .refine((v) => v.length === 11, "cpf_invalido"),
    whatsapp: z.string().trim().min(10).max(32),
    email: z.string().trim().min(5).max(200), // 0395: obrigatório
    city: z.string().trim().min(2).max(120),
    uf: z.string().trim().length(2),
    street: texto(200),
    street_number: texto(20),
    no_number: z.boolean().optional(),
    postal_code: texto(20),
    financial_goal: texto(200),
    availability: texto(200),
    experience: texto(400),
    audience: texto(400),
    motivation: texto(2000),
    dream: z.string().trim().min(2).max(300), // 0395: obrigatório
    dream_value_cents: z.string().regex(/^\d{1,12}$/).optional(),
    source: texto(120),
    privacy_version: z.string().trim().min(1).max(60),
    marketing_consent: z.boolean().optional(),
    // 0159: "Quem te indicou?" — 0428: saiu do formulário (indicação só pelo link do app); fica opcional para páginas em cache.
    quem_indicou: texto(120),
    // 0284: perguntas do teste que ficam no site (R4/R6) e a autorização de contato pelo WhatsApp
    experiencia_venda: z.enum(["vende_hoje", "ja_vendeu", "nunca"]).optional(),
    horas_semana: z.enum(["ate3", "3a6", "7a15", "mais15"]).optional(),
    aceite_contato: z.boolean().optional(),
    // 0394: data de nascimento (regra de crédito por idade). Opcional no servidor para não derrubar páginas antigas em cache.
    data_nascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    // 0447: declaração de maior de 18 anos; sem ela o envio é recusado com aviso próprio.
    declaro_maior_18: z.boolean().optional(),
  }),
  tracking: z
    .object({
      landing_page: texto(500),
      referrer: texto(500),
      first_referrer: texto(500),
      first_landing_page: texto(500),
      first_at: texto(40),
      language: texto(20),
      gclid: texto(200),
      fbclid: texto(200),
      msclkid: texto(200),
      indicacao: z.string().trim().regex(/^[a-z0-9]{4,20}$/).optional(),
      representante: z.string().trim().regex(/^lc-\d{6}$/).optional(),
      utm: z.record(z.string(), z.string().max(300)).default({}),
      // Jornada interna de conteúdo: somente caminhos do próprio site e o
      // identificador do CTA editorial. Nenhum dado pessoal.
      jornada: z
        .object({
          first_content_path: texto(200),
          first_content_at: texto(40),
          last_content_path: texto(200),
          last_content_at: texto(40),
          content_paths: z.array(z.string().max(200)).max(8).optional(),
          cta_origin: texto(60),
          cta_destination: texto(200),
          cta_at: texto(40),
        })
        .optional(),
    })
    .default({ utm: {} }),
});

/** Primeiro cabeçalho confiável de IP conforme a infraestrutura (Cloudflare → proxy). */
function ipDaRequisicao(headers: Headers): string | null {
  const cf = headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const primeiro = fwd.split(",")[0]?.trim();
    if (primeiro) return primeiro;
  }
  return null;
}

export const enviarCandidatura = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => Entrada.parse(data))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");

    const req = getRequest();
    const headers = req.headers;
    const ip = ipDaRequisicao(headers);
    const userAgent = (headers.get("user-agent") ?? "").slice(0, 500);

    // 0326: a rotina do banco só aceita o servidor; o IP gravado é o da requisição real.
    const { supabaseAdmin: cliente } = await import("@/integrations/supabase/client.server");

    const { experiencia_venda, horas_semana, aceite_contato, data_nascimento, declaro_maior_18, ...payloadCadastro } = data.payload;
    {
      // 0447: menor de 18 anos ou sem a declaração marcada não gera candidatura.
      const maioridade = conferirMaioridade(data_nascimento, declaro_maior_18 === true);
      if (maioridade !== "ok") return { status: "erro" as const, codigo: maioridade };
    }
    const { data: resultado, error } = await (cliente as unknown as { rpc: (f: string, a: object) => PromiseLike<{ data: unknown; error: { message: string } | null }> }).rpc("submit_candidatura", {
      _payload: payloadCadastro,
      _tracking: { ...data.tracking, ip, user_agent: userAgent },
    });

    if (error) {
      const codigo = error.message.includes("limite_envios")
        ? "limite_envios"
        : error.message.includes("email_invalido")
          ? "email_invalido"
          : error.message.includes("cpf_invalido")
            ? "cpf_invalido"
            : "falha";
      return { status: "erro" as const, codigo };
    }
    const r = resultado as { protocol: string; duplicate: boolean; pode_atualizar?: boolean };
    // 0483: mesmo CPF com outro contato numa candidatura em andamento não grava nada na candidatura de quem veio antes.
    const podeGravar = !r.duplicate || r.pode_atualizar === true;

    // 0394: grava a data de nascimento (nunca derruba o envio se falhar)
    if (data_nascimento && podeGravar) {
      try {
        const { data: lead } = await (cliente as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => PromiseLike<{ data: { id: string } | null }> } } } })
          .from("leads").select("id").eq("protocol", r.protocol).maybeSingle();
        if (lead?.id) {
          await (cliente as unknown as { rpc: (f: string, a: object) => PromiseLike<unknown> }).rpc("candidatura_nascimento_definir", {
            _lead: lead.id, _data: data_nascimento, _usuario: null,
          });
          // 0447: a declaração fica registrada na candidatura, com a data e o texto exibido.
          const reg = await (cliente as unknown as { rpc: (f: string, a: object) => PromiseLike<{ error: { message: string } | null }> })
            .rpc("candidatura_maioridade_registrar", { _lead: lead.id, _texto: DECLARACAO_MAIORIDADE });
          if (reg.error) console.error("[candidatura] declaração de maioridade não gravada:", reg.error.message);
        }
      } catch (falha) {
        console.error("[candidatura] data de nascimento não gravada:", falha);
      }
    }

    // Avisos internos: nunca derrubam o envio da candidata se falharem.
    // 0490: duplicidade com outro contato não gera aviso nem trabalho para a equipe.
    if (podeGravar) {
      try {
        const { avisarNovaCandidatura } = await import("./avisos.server");
        const avisos = avisarNovaCandidatura({
          protocolo: r.protocol,
          nome: `${data.payload.first_name} ${data.payload.last_name}`.trim(),
          cidade: data.payload.city,
          uf: data.payload.uf,
          whatsapp: data.payload.whatsapp,
          email: data.payload.email ?? null,
          reenvio: r.duplicate,
        }).catch((falha) => console.error("[candidatura] aviso interno falhou:", falha));
        // A candidata não espera os avisos além de 2,5 s.
        await Promise.race([avisos, new Promise((ok) => setTimeout(ok, 2500))]);
      } catch (falha) {
        console.error("[candidatura] aviso interno falhou:", falha);
      }
    }

    // 0428: reenvio (mesmo CPF). Quem não foi aprovada volta para a fila: lead reaberto, nome e contato novos,
    // testes antigos arquivados. Lead em andamento só é atualizado quando WhatsApp ou e-mail batem (mesma pessoa).
    let segueFluxo = !r.duplicate;
    if (r.duplicate && podeGravar) {
      try {
        const reenvio = await (cliente as unknown as { rpc: (f: string, a: object) => PromiseLike<{ data: { aberta?: boolean; mesmo_contato?: boolean; teste_concluido?: boolean } | null; error: { message: string } | null }> })
          .rpc("captacao_reenvio", { _protocolo: r.protocol, _payload: payloadCadastro });
        if (reenvio.error) throw new Error(reenvio.error.message);
        segueFluxo = Boolean(reenvio.data?.aberta && reenvio.data?.mesmo_contato);
      } catch (falha) {
        console.error("[candidatura] reenvio não tratado:", (falha as Error).message);
      }
    }

    // 0284: link do teste para responder ali mesmo no site (com a autorização marcada).
    // 0428: também no reenvio da própria candidata (teste dela em aberto ou novo, nunca o de outra pessoa).
    let testeToken: string | null = null;
    if (segueFluxo && aceite_contato) {
      try {
        const { criarTesteDoSite } = await import("@/lib/candidatura-teste/site.server");
        const { ACEITE_TEXTO } = await import("@/lib/candidatura-teste/perguntas");
        testeToken = await criarTesteDoSite(r.protocol, { experiencia_venda, horas_semana }, ACEITE_TEXTO);
      } catch (falha) {
        console.error("[candidatura] teste do site falhou:", falha);
      }
    }

    // 0402: a Lara abre a conversa no WhatsApp (com o aceite; só se a Lara estiver ligada).
    // 0428: também no reenvio que reabriu a candidatura; quando não começa, o motivo fica na ficha.
    if (segueFluxo && aceite_contato) {
      try {
        const ini = await (cliente as unknown as { rpc: (f: string, a: object) => PromiseLike<{ data: { iniciada?: boolean } | null; error: unknown }> })
          .rpc("lara_iniciar_protocolo", { _protocolo: r.protocol });
        if (ini.data?.iniciada) {
          const { processarFila } = await import("@/lib/lara/fluxo.server");
          await Promise.race([processarFila(3), new Promise((ok) => setTimeout(ok, 3000))]);
        }
      } catch (falha) {
        console.error("[candidatura] Lara não iniciou:", (falha as Error).message);
      }
    }

    return { status: "ok" as const, protocolo: r.protocol, reenvio: r.duplicate, testeToken, primeiroNome: data.payload.first_name };
  });
