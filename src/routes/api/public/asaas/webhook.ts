/**
 * Webhook do Asaas — único endereço de recebimento de eventos do provedor.
 *
 * POST /api/public/asaas/webhook
 *   Cabeçalho: asaas-access-token: <token configurado no Asaas>
 *   Corpo:     { event, dateCreated?, payment: { id, ... } }
 *
 * Fluxo: autentica pelo token da conta ativa → registra o evento antes de
 * qualquer efeito (dedupe por conteúdo) → processa (espelha situação).
 * Repetido não repete efeito. PAYMENT_RECEIVED de cobrança ligada a parcela
 * gera a baixa automática no banco (asaas_baixa_automatica, idempotente);
 * dinheiro, estornos e disputas continuam em revisão humana.
 */
import { createFileRoute } from "@tanstack/react-router";

const TAMANHO_MAXIMO = 256 * 1024;
/** Avisos que não mudam a cobrança (o Asaas manda quando a cliente só abre o link). */
const EVENTOS_INFORMATIVOS = new Set(["PAYMENT_CHECKOUT_VIEWED", "PAYMENT_BANK_SLIP_VIEWED", "PAYMENT_VIEWED"]);

export const Route = createFileRoute("/api/public/asaas/webhook")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204 }),

      POST: async ({ request }) => {
        const { createHash, timingSafeEqual } = await import("node:crypto");
        const { registrarEvento } = await import("@/lib/asaas/eventos");
        const { bancoExecutor } = await import("@/lib/asaas/servidor.server");
        const { ROTINAS } = await import("@/lib/asaas/banco");
        const { paraCentavos } = await import("@/lib/asaas/transporte-http.server");

        /** Dinheiro do provedor vem em reais; payload interno é em centavos. */
        const cent = (v: unknown): number | undefined => {
          try {
            return paraCentavos(v) ?? undefined;
          } catch {
            return undefined;
          }
        };
        const txt = (v: unknown): string => (typeof v === "string" && v !== "" ? v : "");
        const mesmoToken = (recebido: string, esperado: string | undefined): boolean => {
          if (!esperado || esperado.length === 0) return false;
          const a = Buffer.from(recebido, "utf8");
          const b = Buffer.from(esperado, "utf8");
          return a.length === b.length && timingSafeEqual(a, b);
        };

        const bruto = await request.text();
        if (bruto.length > TAMANHO_MAXIMO) return new Response("Payload grande demais.", { status: 413 });

        let corpo: Record<string, unknown>;
        try {
          corpo = JSON.parse(bruto);
        } catch {
          return new Response("Payload inválido.", { status: 400 });
        }

        // ---- identifica a conta ativa conectada e autentica a entrega ----
        let conta: { id: string; webhook_secret_ref: string | null } | undefined;
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data, error } = await supabaseAdmin
            .from("asaas_accounts")
            .select("id, webhook_secret_ref")
            .eq("is_active", true)
            .eq("modo_execucao", "conectado")
            .not("webhook_secret_ref", "is", null)
            .limit(2);
          if (error) throw new Error(error.message);
          if (data && data.length === 1) conta = data[0];
        } catch {
          return new Response("Indisponível.", { status: 503 });
        }
        if (!conta) return new Response("Conta não identificada.", { status: 202 });
        if (!mesmoToken(request.headers.get("asaas-access-token") ?? "", process.env[conta.webhook_secret_ref!])) {
          return new Response("Entrega não autenticada.", { status: 401 });
        }

        // ---- estrutura mínima ----
        const evento = txt(corpo["event"]);
        const pagamento = (corpo["payment"] ?? null) as Record<string, unknown> | null;
        if (!evento || !pagamento || !txt(pagamento["id"])) {
          return Response.json({ received: true, ignored: "sem_evento_ou_cobranca" });
        }
        // só informativo (a cliente abriu a página ou o boleto): não mexe em cobrança nem entra na fila de revisão
        if (EVENTOS_INFORMATIVOS.has(evento)) {
          return Response.json({ received: true, ignored: "informativo" });
        }

        // tarifa = valor − líquido quando os dois existem (mesma regra do espelho)
        const valorCents = cent(pagamento["value"]);
        const liquidoCents = cent(pagamento["netValue"]);
        const feeCents =
          valorCents !== undefined && liquidoCents !== undefined ? valorCents - liquidoCents : cent(pagamento["fee"]);
        const payload = {
          valuePaidCents: cent(pagamento["valuePaid"] ?? pagamento["value"]),
          feeCents,
          netValueCents: cent(pagamento["netValue"]),
          refundedCents: cent(pagamento["refundedValue"] ?? pagamento["refundAmount"]),
          paymentDate: txt(pagamento["paymentDate"]) || txt(pagamento["clientPaymentDate"]),
          creditDate: txt(pagamento["creditDate"]),
          original: corpo,
        };
        // identidade = ID oficial do evento no Asaas (por conta); hash só como evidência
        const hash = createHash("sha256").update(bruto).digest("hex");
        const idOficial = txt(corpo["id"]);
        const externalId = idOficial || `wh:${evento}:${txt(pagamento["id"])}:${hash.slice(0, 16)}`;

        try {
          const executor = await bancoExecutor();
          const reg = (await registrarEvento(
            executor,
            conta.id,
            {
              id: externalId,
              event: evento,
              chargeExternalId: txt(pagamento["id"]),
              eventAt: txt(corpo["dateCreated"]) || new Date().toISOString(),
              payload: { ...payload, sha256: hash },
            },
            "provedor",
          )) as { id: string; novo?: boolean; pendente?: boolean };
          let processado: unknown = null;
          // novo OU salvo e ainda pendente: termina o trabalho; concluído não repete efeito
          if (reg.novo !== false || reg.pendente === true) {
            processado = await executor.rpc(ROTINAS.eventoProcessar, { _evento: reg.id });
          }
          // sem parcela ligada: tenta reconhecer pela pessoa (CPF) e valor e já baixar
          try {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data: ch } = await supabaseAdmin.from("asaas_charges").select("id, installment_id, party_id, customer_external_id")
              .eq("account_id", conta.id).eq("external_id", txt(pagamento["id"])).maybeSingle();
            // 0498: cobrança lançada direto no Asaas para uma cliente que o espelho ainda não conhece —
            // busca a cliente agora (nome e CPF) para a cobrança cair na ficha da pessoa certa
            if (ch && !ch.party_id && ch.customer_external_id) {
              const { count } = await supabaseAdmin.from("asaas_customers").select("id", { count: "exact", head: true })
                .eq("account_id", conta.id).eq("external_id", ch.customer_external_id);
              if (!count) {
                const { garantirClienteDaCobranca } = await import("@/lib/asaas/espelho.server");
                await garantirClienteDaCobranca(ch.customer_external_id);
              }
            }
            if (ch && !ch.installment_id) {
              const { data: cfg } = await supabaseAdmin.from("consultora_cobranca_config" as never).select("ator_user_id").limit(1).maybeSingle();
              const actor = (cfg as { ator_user_id: string } | null)?.ator_user_id;
              if (actor) {
                await supabaseAdmin.rpc("asaas_clientes_cadastrar" as never, { _actor: actor } as never);
                if (!ch.party_id) await supabaseAdmin.rpc("asaas_espelho_faltas" as never, { _account: conta.id, _limite: 1 } as never);
                const { data: conc } = await supabaseAdmin.rpc("asaas_conciliar_cobranca" as never, { _charge: ch.id, _actor: actor } as never);
                processado = { evento: processado, conciliacao: conc };
              }
            }
          } catch { /* a mesa de conciliação mostra o que não casou */ }
          return Response.json({ received: true, novo: reg.novo !== false, resultado: processado });
        } catch (e) {
          // erro aqui devolve 5xx e o Asaas reenvia; dedupe protege contra efeito duplo
          return new Response(`Falha ao registrar evento: ${e instanceof Error ? e.message : "desconhecida"}`, { status: 500 });
        }
      },
    },
  },
});
