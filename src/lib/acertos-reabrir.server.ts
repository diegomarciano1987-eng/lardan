/**
 * 0514 — Reabrir acerto finalizado pelo representante, com login e senha conferidos no servidor.
 * Só no servidor: confere que o login digitado é o da própria sessão, confere a senha sem trocar a sessão
 * e só então chama a rotina só-serviço acerto_reabrir_representante (que confere a carteira e registra o histórico).
 */
export const ERRO_SENHA_REABRIR =
  "Login ou senha não conferem. Depois de 5 tentativas erradas, espere 15 minutos para tentar de novo.";

export async function conferirSenhaDaSessao(userId: string, login: string, senha: string) {
  const { supabaseAdmin: sb } = await import("@/integrations/supabase/client.server");
  const { exigirLimites } = await import("./seguranca/limite.server");
  await exigirLimites([[`reabrir-acerto:user:${userId}`, 5, 900]], ERRO_SENHA_REABRIR);

  const { data: u } = await sb.auth.admin.getUserById(userId);
  const email = u?.user?.email?.trim().toLowerCase();
  if (!email || email !== login.trim().toLowerCase()) throw new Error(ERRO_SENHA_REABRIR);

  const { createClient } = await import("@supabase/supabase-js");
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const pub = createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
  const { data: s, error } = await pub.auth.signInWithPassword({ email, password: senha });
  if (error || !s.session) throw new Error(ERRO_SENHA_REABRIR);
  // a sessão criada só para conferir a senha é encerrada; a da pessoa na tela continua
  await pub.auth.signOut({ scope: "local" }).catch(() => undefined);
}

export async function reabrirAcertoRepresentante(userId: string, cycle: string, motivo: string) {
  const { supabaseAdmin: sb } = await import("@/integrations/supabase/client.server");
  const { error } = await sb.rpc("acerto_reabrir_representante" as never, { _cycle: cycle, _motivo: motivo, _actor: userId } as never);
  if (error) throw new Error(error.message);
}
