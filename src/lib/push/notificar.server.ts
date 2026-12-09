/**
 * LARDAN — disparo do aviso de nova candidatura para os aparelhos da equipe.
 *
 * Aparelho que o navegador já descartou (404/410) é removido na hora, para o
 * registro nunca acumular lixo.
 */
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";
import { endpointPushValido } from "./endpoint";

export interface AvisoPush {
  titulo: string;
  corpo: string;
  url?: string;
  tag?: string;
}

export interface ResultadoEnvio {
  enviados: number;
  removidos: number;
  /** Não devolve endereço, conteúdo ou erro do serviço externo para o navegador. */
  falhas: { status: number; motivo: string }[];
}

interface LinhaInscricao {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function enviarAvisoPush(
  aviso: AvisoPush,
  filtroUsuario?: string,
): Promise<ResultadoEnvio> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let consulta = supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth");
  if (filtroUsuario) consulta = consulta.eq("user_id", filtroUsuario);

  const { data, error } = await consulta;
  if (error) throw new Error(error.message);

  const inscricoes = (data ?? []) as LinhaInscricao[];
  const vapid = {
    subject: "mailto:lardansemijoias@gmail.com",
    publicKey: process.env["VAPID_PUBLIC_KEY"],
    privateKey: process.env["VAPID_PRIVATE_KEY"],
  };

  const resultado: ResultadoEnvio = { enviados: 0, removidos: 0, falhas: [] };
  const expirados: string[] = [];

  const enviar = async (linha: LinhaInscricao) => {
    // Também confere registros antigos: a validação da tela não é a única barreira.
    if (!endpointPushValido(linha.endpoint)) {
      resultado.falhas.push({ status: 0, motivo: "Endereço de aviso não reconhecido." });
      return;
    }
    const assinatura: PushSubscription = {
      endpoint: linha.endpoint,
      expirationTime: null,
      keys: { p256dh: linha.p256dh, auth: linha.auth },
    };
    try {
      const payload = await buildPushPayload(
        {
          data: {
            titulo: aviso.titulo,
            corpo: aviso.corpo,
            url: aviso.url ?? "/admin/candidaturas",
            tag: aviso.tag ?? "lardan-candidatura",
          },
          options: { ttl: 86400, urgency: "high" },
        } as never,
        assinatura,
        vapid,
      );
      const headers = new Headers(payload.headers as HeadersInit);
      headers.set("Urgency", "high");
      if (!headers.has("TTL")) headers.set("TTL", "86400");
      const resposta = await fetch(linha.endpoint, {
        method: payload.method,
        headers,
        body: payload.body as BodyInit,
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
      });
      if (resposta.ok) {
        resultado.enviados += 1;
        return;
      }
      if (resposta.status === 404 || resposta.status === 410) expirados.push(linha.id);
      else resultado.falhas.push({ status: resposta.status, motivo: "O serviço de avisos recusou o envio." });
    } catch {
      resultado.falhas.push({ status: 0, motivo: "Não foi possível alcançar o serviço de avisos." });
    }
  };

  // O ambiente publicado admite até 6 conexões externas simultâneas por execução.
  for (let i = 0; i < inscricoes.length; i += 6) {
    await Promise.all(inscricoes.slice(i, i + 6).map(enviar));
  }

  if (expirados.length > 0) {
    await supabaseAdmin.from("push_subscriptions").delete().in("id", expirados);
    resultado.removidos = expirados.length;
  }

  if (resultado.enviados > 0) {
    await supabaseAdmin
      .from("push_subscriptions")
      .update({ last_used_at: new Date().toISOString() })
      .in(
        "id",
        inscricoes.filter((i) => !expirados.includes(i.id)).map((i) => i.id),
      );
  }

  return resultado;
}
