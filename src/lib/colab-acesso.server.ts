/**
 * Conferência do código de acesso da colaboradora + senha (porta da Operação e PDV).
 * Só no servidor: reserva a tentativa no banco (5 erradas travam 15 min), confere a senha e devolve a sessão.
 */
export const ERRO_LOGIN_COLAB =
  "Não foi possível entrar. Confira o código e a senha. Depois de 5 tentativas erradas o acesso fica travado por 15 minutos.";

export async function conferirColab(codigo: string, senha: string) {
  const { supabaseAdmin: sb } = await import("@/integrations/supabase/client.server");
  // 0326: limite por aparelho/rede antes de gastar as 5 tentativas do código (evita travar a equipe toda e chute de senha)
  const { ipCliente, exigirLimites } = await import("./seguranca/limite.server");
  const ip = ipCliente();
  await exigirLimites([[ip ? `login-colab:ip:${ip}` : null, 20, 900]], ERRO_LOGIN_COLAB);
  // 0136: a tentativa é reservada no banco de forma atômica (5 erradas travam 15 min, mesmo em paralelo).
  // Código inexistente, suspenso, travado ou de conta da equipe: mesma resposta, sem dizer qual.
  const { data: reservado, error: re } = await sb.rpc("colab_login_reservar" as never, { _codigo: codigo } as never);
  const userId = re ? null : (reservado as unknown as string | null);
  if (!userId) throw new Error(ERRO_LOGIN_COLAB);

  const { data: u } = await sb.auth.admin.getUserById(userId);
  const email = u?.user?.email;
  if (!email) throw new Error(ERRO_LOGIN_COLAB);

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
  if (error || !s.session) throw new Error(ERRO_LOGIN_COLAB);
  await sb.rpc("colab_login_ok" as never, { _user: userId } as never);
  return { userId, access_token: s.session.access_token, refresh_token: s.session.refresh_token };
}
