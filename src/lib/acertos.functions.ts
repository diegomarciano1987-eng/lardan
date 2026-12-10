/**
 * 0444 — Pagamento do ACERTO pelo Asaas (Pix à vista ou cartão 1x a 12x; 1x–3x sem juros, 4x–12x com a taxa somada).
 * 0504 — Pix a prazo: boleto com Pix para a data escolhida (até 90 dias); o saldo do acerto passa a vencer nessa data.
 * Serve a equipe da Lardan e o representante da carteira. O banco confere quem pede (acerto_parcela_cobravel, com a
 * sessão da pessoa) e a cobrança sai pelo motor oficial em nome da cobrança Lardan (acerto_asaas_preparar).
 * Nunca duplica: se já existe link vivo na parcela, devolve ele (e avisa quando a forma é outra).
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Forma = "PIX" | "CREDIT_CARD" | "BOLETO";

export type ResultadoCobrancaAcerto = {
  url: string | null; copia: string | null; qr: string | null; reaproveitada: boolean;
  /** já havia link aberto em outra forma (ex.: Pix aberto e pediram cartão) */
  outraForma: { forma: string; parcelas: number | null } | null;
  /** vencimento da cobrança (Pix a prazo) */
  vence: string | null;
};

export const acertoCobrar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { installmentId: string; forma: Forma; parcelas?: number; vencimento?: string }) => {
    if (!d?.installmentId || !/^[0-9a-f-]{36}$/i.test(d.installmentId)) throw new Error("Parcela inválida.");
    if (!["PIX", "CREDIT_CARD", "BOLETO"].includes(d.forma)) throw new Error("Forma inválida.");
    const vencimento = d.forma === "BOLETO" ? String(d.vencimento ?? "") : undefined;
    if (vencimento !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) throw new Error("Fatura: escolha a data do pagamento.");
    const parcelas = d.forma === "CREDIT_CARD" ? Number(d.parcelas ?? 1) : undefined;
    if (parcelas !== undefined && (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 12)) throw new Error("Cartão: de 1 a 12 parcelas.");
    return { installmentId: d.installmentId, forma: d.forma, parcelas, vencimento };
  })
  .handler(async ({ data, context }): Promise<ResultadoCobrancaAcerto> => {
    const { data: ok, error } = await (context.supabase as any).rpc("acerto_parcela_cobravel", { _inst: data.installmentId });
    if (error) throw new Error(error.message);
    if (!ok || typeof ok !== "object" || !("user" in ok) || ok.user !== context.userId) throw new Error("Sem acesso a este acerto.");
    const user = context.userId;
    const { supabaseAdmin: adm } = await import("@/integrations/supabase/client.server");

    const { data: valores, error: erroValores } = await context.supabase.rpc("acerto_pagamento_saldos" as never, { _installment: data.installmentId } as never);
    if (erroValores) throw new Error(erroValores.message);
    const disponivel = Number((valores as unknown as { pix_cents: number }).pix_cents);
    if (disponivel < 500) throw new Error("Não há pelo menos R$ 5,00 disponíveis para o Asaas. Confira os cheques em custódia.");

    const { data: viva, error: erroViva } = await adm.from("asaas_charges")
      .select("id, external_id, billing_type, installment_count, invoice_url, value_cents, acrescimo_cartao_cents, due_date")
      .eq("installment_id", data.installmentId).not("external_status", "in", "(DELETED,REFUNDED,RECEIVED,CONFIRMED,RECEIVED_IN_CASH)")
      .order("imported_at", { ascending: false }).limit(1).maybeSingle();

    if (erroViva) throw new Error(erroViva.message);
    if (viva?.billing_type === "PIX" && Number(viva.value_cents) !== disponivel) throw new Error("O Pix aberto tem outro valor. Peça ao financeiro para conferir e cancelar antes de gerar o Pix da parte restante.");

    let externalId: string | null = viva?.external_id ?? null;
    let url: string | null = viva?.invoice_url ?? null;
    let reaproveitada = !!viva;
    let simulado = false;
    let outraForma: ResultadoCobrancaAcerto["outraForma"] = null;
    if (viva) {
      const parcViva = viva.installment_count ? Number(viva.installment_count) : 1;
      const mesma = viva.billing_type === data.forma && (data.forma !== "CREDIT_CARD" || parcViva === (data.parcelas ?? 1))
        && (data.forma !== "BOLETO" || viva.due_date === data.vencimento);
      if (!mesma) outraForma = { forma: String(viva.billing_type ?? "—"), parcelas: viva.installment_count ? Number(viva.installment_count) : null };
    }

    const { data: cfg } = await adm.from("consultora_cobranca_config").select("ator_user_id").limit(1).maybeSingle();
    const actor = cfg?.ator_user_id as string | undefined;
    if (!viva) {
      if (!actor) throw new Error("Cobrança indisponível: configuração da Lardan ausente.");
      const { data: inst } = await adm.from("financial_installments").select("vencimento").eq("id", data.installmentId).maybeSingle();
      const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
      let venc = inst?.vencimento && inst.vencimento >= hoje ? inst.vencimento : hoje;
      if (data.forma === "BOLETO") {
        // Pix a prazo: o banco confere a carteira, a data (até 90 dias) e grava o novo vencimento do saldo, com a sessão de quem pediu
        const { error: erroPrazo } = await context.supabase.rpc("acerto_prazo_definir" as never, { _installment: data.installmentId, _vencimento: data.vencimento } as never);
        if (erroPrazo) throw new Error(erroPrazo.message);
        venc = data.vencimento as string;
      }
      const { solicitarCobranca } = await import("./asaas/operacoes");
      const { bancoExecutor } = await import("./asaas/servidor.server");
      const { envDoServidor } = await import("./asaas/configuracao.server");
      const usuario = {
        rpc: async <T,>(_f: string, a: Record<string, unknown>) => {
          const { data: d, error: e } = await adm.rpc("acerto_asaas_preparar" as never, { _actor: actor, _user: user, _payload: a["_payload"] } as never);
          if (e) throw new Error(e.message);
          return d as T;
        },
      };
      const pedido = { installmentId: data.installmentId, billingType: data.forma, dueDate: venc,
        ...(data.forma === "CREDIT_CARD" && data.parcelas && data.parcelas > 1 ? { parcelasCartao: data.parcelas } : {}) };
      const r = await solicitarCobranca(usuario as never, await bancoExecutor(), actor, pedido as never, { env: envDoServidor() });
      const rr = r as { state: string; aviso?: string; external_id?: string | null; invoice_url?: string | null; simulado?: boolean; reaproveitada?: boolean; erro?: string | null };
      if (rr.state === "indisponivel") throw new Error(rr.aviso || "Cobrança indisponível no momento.");
      externalId = rr.external_id ?? null; url = rr.invoice_url ?? null; simulado = !!rr.simulado; reaproveitada = !!rr.reaproveitada;
      if (!url && rr.erro) throw new Error(rr.erro);
    }

    let copia: string | null = null; let qr: string | null = null;
    const formaFinal = viva ? String(viva.billing_type) : data.forma;
    const ehPix = formaFinal === "PIX" || formaFinal === "BOLETO"; // boleto do Asaas também traz o QR do Pix
    if (ehPix && externalId && !simulado) {
      try {
        const { resolverPorParcela } = await import("./asaas/servidor.server");
        const { transporteDaResolucao } = await import("./asaas/configuracao.server");
        const tr = (await transporteDaResolucao(await resolverPorParcela(data.installmentId, actor as string))) as unknown as {
          pixQrCode?: (id: string) => Promise<{ payload: string | null; encodedImage: string | null }>;
        };
        const px = await tr.pixQrCode?.(externalId);
        copia = px?.payload ?? null; qr = px?.encodedImage ? `data:image/png;base64,${px.encodedImage}` : null;
      } catch (e) { console.error("pix qrcode acerto", (e as Error).message); }
    }
    return { url, copia, qr, reaproveitada, outraForma, vence: viva ? (viva.due_date ?? null) : data.forma === "BOLETO" ? (data.vencimento ?? null) : null };
  });

/**
 * 0514 — o representante reabre o acerto finalizado da própria carteira, confirmando login e senha.
 * A senha é conferida aqui no servidor; a rotina do banco é só-serviço e confere de novo a carteira.
 */
export const acertoReabrirComSenha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { cycle: string; motivo: string; login: string; senha: string }) => {
    if (!d?.cycle || !/^[0-9a-f-]{36}$/i.test(d.cycle)) throw new Error("Acerto inválido.");
    const motivo = String(d.motivo ?? "").trim().slice(0, 500);
    if (motivo.length < 5) throw new Error("Informe o motivo da reabertura.");
    const login = String(d.login ?? "").trim().slice(0, 200);
    const senha = String(d.senha ?? "").slice(0, 200);
    if (!login || !senha) throw new Error("Digite o seu login e a sua senha.");
    return { cycle: d.cycle, motivo, login, senha };
  })
  .handler(async ({ data, context }): Promise<{ reaberto: true }> => {
    const { conferirSenhaDaSessao, reabrirAcertoRepresentante } = await import("./acertos-reabrir.server");
    await conferirSenhaDaSessao(context.userId, data.login, data.senha);
    await reabrirAcertoRepresentante(context.userId, data.cycle, data.motivo);
    return { reaberto: true };
  });
