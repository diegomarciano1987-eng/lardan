import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ORIGENS = [/^https:\/\/(www\.)?lardan\.com\.br$/, /^https:\/\/[a-z0-9-]+\.lovable\.app$/, /^http:\/\/localhost:\d+$/];
const origemSegura = (o: string) => (ORIGENS.some((r) => r.test(o)) ? o : "https://www.lardan.com.br");

async function novoToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  return { token, hash: await hashToken(token) };
}
export async function hashToken(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function enviar(email: string, nome: string, link: string, chave: string) {
  try {
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    const expira = new Date(Date.now() + 48 * 3600e3).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
    });
    const r = await sendTemplateEmail("convite-acesso", email, {
      templateData: { nome: nome.split(" ")[0], link, expira },
      idempotencyKey: chave,
    });
    return r.sent ? { ok: true, erro: "" } : { ok: false, erro: "E-mail bloqueado pelo destinatário (descadastro ou devolução)." };
  } catch (e) {
    return { ok: false, erro: (e instanceof Error ? e.message : "falha desconhecida").slice(0, 200) };
  }
}

type Papel = "master" | "diretoria" | "marketing" | "suporte" | "financeiro" | "cobranca" | "estoque" | "montagem" | "qualidade" | "representante" | "consultora" | "juridico";

/** Salva o conjunto completo de acessos de um colaborador em uma única operação auditada. */
export const substituirPapeis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { user_id: string; roles: Papel[] }) => {
    if (!/^[0-9a-f-]{36}$/.test(i.user_id)) throw new Error("Colaborador inválido.");
    if (!Array.isArray(i.roles) || i.roles.length > 11) throw new Error("Acessos inválidos.");
    return { user_id: i.user_id, roles: [...new Set(i.roles)] };
  })
  .handler(async ({ data, context }) => {
    const { data: master } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "master",
    });
    if (!master) throw new Error("Somente o Master pode editar acessos.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles, error } = await supabaseAdmin.rpc("access_roles_replace_admin" as never, {
      _user_id: data.user_id,
      _roles: data.roles,
      _actor_id: context.userId,
    } as never);
    if (error) throw new Error(error.message);
    return (roles ?? []) as Papel[];
  });

export const criarConvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { party_id: string; email: string; roles: Papel[]; origem: string }) => {
    if (!/^[0-9a-f-]{36}$/.test(i.party_id)) throw new Error("Cadastro inválido.");
    if (!Array.isArray(i.roles) || i.roles.length === 0 || i.roles.length > 5) throw new Error("Papéis inválidos.");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { token, hash } = await novoToken();
    const { data: r, error } = await context.supabase.rpc("access_invite_create" as never, {
      _party: data.party_id, _email: data.email, _roles: data.roles, _token_hash: hash,
    } as never);
    if (error) throw new Error(error.message);
    const res = r as unknown as { ok: boolean; id?: string; conflito?: string; email?: string };
    if (!res.ok) return { ok: false as const, conflito: res.conflito ?? "Conflito." };
    if (!res.email || !res.id) throw new Error("O convite não informou um destinatário autorizado.");
    const { data: p } = await context.supabase.from("parties").select("display_name").eq("id", data.party_id).maybeSingle();
    const link = `${origemSegura(data.origem)}/convite/${token}`;
    // 0485: o envio usa o endereço que a rotina autorizada gravou, nunca diretamente o texto da chamada.
    const env = await enviar(res.email, (p as { display_name?: string } | null)?.display_name ?? "", link, `convite-${res.id}-1`);
    await context.supabase.rpc("access_invite_envio" as never, { _id: res.id, _ok: env.ok, _erro: env.erro } as never);
    return { ok: true as const, id: res.id, link, enviado: env.ok, erro: env.erro };
  });

export const reenviarConvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { id: string; origem: string }) => {
    if (!/^[0-9a-f-]{36}$/.test(i.id)) throw new Error("Convite inválido.");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { token, hash } = await novoToken();
    const { data: r, error } = await context.supabase.rpc("access_invite_resend" as never, { _id: data.id, _token_hash: hash } as never);
    if (error) throw new Error(error.message);
    const res = r as unknown as { email: string };
    const { data: inv } = await context.supabase.from("access_invites" as never).select("envios, parties(display_name)").eq("id", data.id).maybeSingle();
    const x = inv as unknown as { envios: number; parties: { display_name: string } | null } | null;
    const link = `${origemSegura(data.origem)}/convite/${token}`;
    const env = await enviar(res.email, x?.parties?.display_name ?? "", link, `convite-${data.id}-${(x?.envios ?? 0) + 1}`);
    await context.supabase.rpc("access_invite_envio" as never, { _id: data.id, _ok: env.ok, _erro: env.erro } as never);
    return { link, enviado: env.ok, erro: env.erro };
  });

/** Consulta pública pelo link: devolve só situação, primeiro nome e e-mail mascarado. */
export const consultarConvite = createServerFn({ method: "POST" })
  .inputValidator((i: { token: string }) => {
    if (!/^[0-9a-f]{64}$/.test(i.token)) throw new Error("Convite inválido.");
    return i;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("access_invite_preview" as never, { _token_hash: await hashToken(data.token) } as never);
    if (error) throw new Error("Não foi possível consultar o convite.");
    return r as unknown as { situacao: string; nome?: string; email_mascarado?: string; papeis?: string[]; expira?: string };
  });

export const aceitarConvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { token: string }) => {
    if (!/^[0-9a-f]{64}$/.test(i.token)) throw new Error("Convite inválido.");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase.rpc("access_invite_accept" as never, { _token_hash: await hashToken(data.token) } as never);
    if (error) throw new Error(error.message);
    return r as unknown as { ok: boolean; erro?: string; papeis?: string[]; repetido?: boolean };
  });

/** Recuperação auditada: só Master (com segundo fator), com motivo. */
export const removerAutenticador = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { user_id: string; motivo: string }) => {
    if (!/^[0-9a-f-]{36}$/.test(i.user_id) || (i.motivo ?? "").trim().length < 5) throw new Error("Dados inválidos.");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_role" as never, { _user_id: context.userId, _role: "master" } as never);
    if (!ok) throw new Error("Somente o Master.");
    const aal = (context.claims as { aal?: string }).aal;
    if (aal !== "aal2" && data.user_id !== context.userId) throw new Error("Entre com seu autenticador antes de recuperar o de outra pessoa.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: f, error } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: data.user_id });
    if (error) throw new Error(error.message);
    for (const fator of f.factors) {
      const { error: e2 } = await supabaseAdmin.auth.admin.mfa.deleteFactor({ userId: data.user_id, id: fator.id });
      if (e2) throw new Error(e2.message);
    }
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: context.userId, action: "access.mfa.recuperar", entity: "auth.mfa_factors", entity_id: data.user_id,
      payload: { motivo: data.motivo, fatores: f.factors.length },
    } as never);
    return { removidos: f.factors.length };
  });

/**
 * Convite ao Portal da Consultora, a partir da candidatura aprovada (lead_id)
 * ou do cadastro da pessoa (party_id). Ativa a consultora sem duplicar pessoa
 * e cria o convite; se já houver convite pendente, gera link novo (o anterior
 * deixa de valer) e reenvia.
 */
export const convidarConsultora = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { lead_id?: string | undefined; party_id?: string | undefined; email: string; origem: string }) => {
    const uuid = /^[0-9a-f-]{36}$/;
    if (!(i.lead_id && uuid.test(i.lead_id)) && !(i.party_id && uuid.test(i.party_id))) throw new Error("Cadastro inválido.");
    const email = (i.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) throw new Error("Informe um e-mail válido.");
    return { ...i, email };
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    let party = data.party_id ?? "";
    if (data.lead_id) {
      const { data: pid, error } = await sb.rpc("candidata_preparar_acesso" as never, { _lead: data.lead_id } as never);
      if (error) throw new Error(error.message);
      party = pid as unknown as string;
    } else {
      // 0269: convite é movimento — consultora inativa vira ativa no próprio convite (gatilho no banco).
      // A equipe com registry.manage ainda cria o papel para quem nunca foi consultora; o representante
      // não tem essa permissão e não precisa dela (a carteira dele já é conferida no convite).
      const { data: pre } = await sb.rpc("consultora_acesso_situacao" as never, { _party: party } as never);
      if (!(pre as { consultora_ativa?: boolean } | null)?.consultora_ativa) {
        const { error } = await sb.rpc("consultora_ativar" as never, { _party: party } as never);
        if (error && !/Sem permissão/i.test(error.message)) throw new Error(error.message);
      }
    }
    const { data: sit, error: e1 } = await sb.rpc("consultora_acesso_situacao" as never, { _party: party } as never);
    if (e1) throw new Error(e1.message);
    const s = sit as unknown as { nome: string; conta_email: string | null; convite: { id: string; status: string; email: string } | null };
    if (s.conta_email) return { ok: false as const, erro: `Esta consultora já tem acesso (${s.conta_email}).` };

    const pendente = s.convite && ["pendente", "falha_envio", "expirado"].includes(s.convite.status) ? s.convite : null;
    // 0199: com 5 envios o reenvio é recusado; antes a tela travava num erro. Agora revoga e cria um convite novo.
    let reenviar = Boolean(pendente && pendente.email === data.email);
    if (pendente && reenviar) {
      const { token, hash } = await novoToken();
      const { data: reenvio, error } = await sb.rpc("access_invite_resend" as never, { _id: pendente.id, _token_hash: hash } as never);
      if (error && /Aguarde um minuto/i.test(error.message)) {
        return { ok: false as const, erro: "Um link acabou de ser enviado. Aguarde um minuto para gerar outro." };
      }
      if (error && /Limite de reenvios/i.test(error.message)) {
        reenviar = false;
      } else if (error) {
        throw new Error(error.message);
      } else {
        const autorizado = reenvio as unknown as { email?: string; envios?: number } | null;
        if (!autorizado?.email) throw new Error("O convite não informou um destinatário autorizado.");
        const { data: inv } = await sb.from("access_invites" as never).select("envios").eq("id", pendente.id).maybeSingle();
        const link = `${origemSegura(data.origem)}/convite/${token}`;
        const env = await enviar(autorizado.email, s.nome, link, `convite-${pendente.id}-${(autorizado.envios ?? (inv as { envios?: number } | null)?.envios ?? 0) + 1}`);
        await sb.rpc("access_invite_envio" as never, { _id: pendente.id, _ok: env.ok, _erro: env.erro } as never);
        return { ok: true as const, party_id: party, link, enviado: env.ok, erro: env.erro, reenvio: true };
      }
    }
    if (pendente && !reenviar) {
      // e-mail trocado ou limite de reenvios: o convite antigo deixa de valer antes de criar o novo
      const { error } = await sb.rpc("access_invite_revoke" as never, { _id: pendente.id } as never);
      if (error && !/Convite já/i.test(error.message)) throw new Error(error.message);
    }

    const { token, hash } = await novoToken();
    const { data: r, error } = await sb.rpc("access_invite_create" as never, {
      _party: party, _email: data.email, _roles: ["consultora"], _token_hash: hash,
    } as never);
    if (error) throw new Error(error.message);
    const res = r as unknown as { ok: boolean; id?: string; conflito?: string; email?: string };
    if (!res.ok) return { ok: false as const, erro: res.conflito ?? "Conflito." };
    if (!res.email) throw new Error("O convite não informou um destinatário autorizado.");
    const link = `${origemSegura(data.origem)}/convite/${token}`;
    const env = await enviar(res.email, s.nome, link, `convite-${res.id}-1`);
    await sb.rpc("access_invite_envio" as never, { _id: res.id, _ok: env.ok, _erro: env.erro } as never);
    return { ok: true as const, party_id: party, link, enviado: env.ok, erro: env.erro, reenvio: false };
  });

/**
 * 0245 — Convite só com senha: a consultora abre o link, digita a senha duas vezes e pronto.
 * O servidor lê o e-mail do convite e cria a conta já com o e-mail confirmado (o link chegou
 * no e-mail dela, então o e-mail está provado). Conta que já foi usada não tem a senha trocada
 * aqui: a pessoa entra com a senha que já usa (ou "Esqueci minha senha").
 */
export const criarSenhaConvite = createServerFn({ method: "POST" })
  .inputValidator((i: { token: string; senha: string }) => {
    if (!/^[0-9a-f]{64}$/.test(i?.token ?? "")) throw new Error("Convite inválido.");
    if (typeof i.senha !== "string" || i.senha.length < 8 || i.senha.length > 72) throw new Error("A senha precisa ter de 8 a 72 caracteres.");
    return { token: i.token, senha: i.senha };
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { traduzirErroSenha } = await import("@/lib/senha-forte");
    const hash = await hashToken(data.token);
    const { data: c, error } = await supabaseAdmin.rpc("access_invite_conta" as never, { _token_hash: hash } as never);
    if (error) throw new Error("Não foi possível consultar o convite.");
    const conta = c as unknown as { situacao: string; email?: string; user_id?: string | null; ja_entrou?: boolean; papeis_conta?: string[] };
    if (conta.situacao !== "valido" || !conta.email) return { ok: false as const, situacao: conta.situacao };
    if (conta.user_id) {
      // conta antiga já usada, ou que também é da equipe: entra com a senha que já tem
      const soConsultora = (conta.papeis_conta ?? []).every((p) => p === "consultora");
      if (conta.ja_entrou || !soConsultora) return { ok: false as const, situacao: "conta_existente", email: conta.email };
      const { error: e2 } = await supabaseAdmin.auth.admin.updateUserById(conta.user_id, { password: data.senha, email_confirm: true });
      if (e2) throw new Error(traduzirErroSenha(e2.message));
    } else {
      const { error: e3 } = await supabaseAdmin.auth.admin.createUser({ email: conta.email, password: data.senha, email_confirm: true });
      if (e3) throw new Error(traduzirErroSenha(e3.message));
    }
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: null, action: "access.invite.senha_criada", entity: "access_invites", entity_id: hash.slice(0, 16),
      payload: { conta_nova: !conta.user_id },
    } as never);
    return { ok: true as const, situacao: "valido", email: conta.email };
  });

/** 0245 — O Daniel (diretoria) ou o Master define uma senha nova para uma consultora (a atual não é legível). */
export const consultoraDefinirSenha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { partyId: string; senha: string }) => {
    if (!/^[0-9a-f-]{36}$/.test(i?.partyId ?? "")) throw new Error("Cadastro inválido.");
    if (typeof i.senha !== "string" || i.senha.length < 8 || i.senha.length > 72) throw new Error("A senha precisa ter de 8 a 72 caracteres.");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { traduzirErroSenha } = await import("@/lib/senha-forte");
    const { data: ok, error } = await supabaseAdmin.rpc("consultora_acesso_pode_definir" as never, { _ator: context.userId, _party: data.partyId } as never);
    if (error) throw new Error(error.message);
    const userId = (ok as unknown as { user_id: string }).user_id;
    const { error: e2 } = await supabaseAdmin.auth.admin.updateUserById(userId, { password: data.senha, email_confirm: true });
    if (e2) throw new Error(traduzirErroSenha(e2.message));
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: context.userId, action: "consultora.senha.definir", entity: "parties", entity_id: data.partyId, payload: { user_id: userId },
    } as never);
    return { ok: true };
  });
