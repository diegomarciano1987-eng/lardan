/**
 * 0530 — Pagamento conjunto no acerto (somente servidor): acerto + boletos anteriores marcados + multa e juros.
 * Ordem: o banco confere (com a sessão de quem pediu) → os boletos marcados que estão abertos no Asaas são cancelados lá,
 * conferindo antes se não foram pagos → o banco lança o dinheiro recebido e prepara UMA cobrança com o restante →
 * o executor oficial cria a cobrança no Asaas. Nada é lançado se um boleto não puder ser cancelado.
 */
type Rpc = { rpc: (f: string, a: object) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

export interface EntradaJunto { cycle: string; installments: string[]; dinheiroCents: number; forma: "PIX" | "BOLETO" | null; vencimento: string | null; chave: string }
export interface ReciboJunto { numero: number; em: string; valor_cents: number; referente: string | null; consultora: string | null; code: string | null;
  doc_masked: string | null; representante: string | null; saldo_restante_cents: number; observacao: string | null }
export interface ResultadoJunto {
  totalCents: number; dinheiroCents: number; restanteCents: number; forma: "PIX" | "BOLETO" | null; vence: string | null;
  canceladas: number; recibo: ReciboJunto | null;
  url: string | null; copia: string | null; qr: string | null; avisoCobranca: string | null;
}

const limpa = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\$aact_[A-Za-z0-9_]+/g, "[oculto]").slice(0, 300);

export async function pagarJunto(supabase: Rpc, userId: string, d: EntradaJunto): Promise<ResultadoJunto> {
  const args = { _cycle: d.cycle, _installments: d.installments, _dinheiro_cents: d.dinheiroCents, _forma: d.forma, _vencimento: d.vencimento };
  const prep = await supabase.rpc("acerto_junto_preparar", args);
  if (prep.error) throw new Error(prep.error.message);
  const plano = prep.data as { user: string; cobrancas: { id: string; external_id: string | null; valor_cents: number }[] };
  if (plano.user !== userId) throw new Error("Sem acesso a este acerto.");

  const { supabaseAdmin: adm } = await import("@/integrations/supabase/client.server");
  const { data: cfg } = await adm.from("consultora_cobranca_config").select("ator_user_id").limit(1).maybeSingle();
  const actor = cfg?.ator_user_id as string | undefined;
  if (!actor) throw new Error("Cobrança indisponível: configuração da Lardan ausente.");

  const canceladas: { external_id: string | null; resultado: string; valor_cents: number }[] = [];
  if (plano.cobrancas.length) {
    const { cancelarCobrancaComRegistro } = await import("./asaas/cancelar.server");
    for (const c of plano.cobrancas) {
      const x = await cancelarCobrancaComRegistro(c.id, actor, "Boleto juntado ao pagamento do acerto da maleta (fechamento do acerto)");
      if (x.resultado === "paga_no_asaas") throw new Error("Um dos boletos marcados acabou de ser pago no Asaas. Nada foi lançado: atualize a tela, ele sai da lista quando a baixa entrar.");
      if (x.resultado === "falhou") throw new Error(`Não foi possível cancelar o boleto antigo no Asaas${x.erro ? ` (${x.erro})` : ""}. Nada foi lançado: tente de novo.`);
      canceladas.push({ external_id: x.external_id, resultado: x.resultado, valor_cents: Number(c.valor_cents) });
    }
  }

  const ex = await supabase.rpc("acerto_junto_executar", { ...args, _chave: d.chave, _canceladas: canceladas });
  if (ex.error) throw new Error(ex.error.message);
  const r = ex.data as { total_cents: number; dinheiro_cents: number; restante_cents: number; forma: "PIX" | "BOLETO" | null; vencimento: string | null;
    recibo: ReciboJunto | null; intents: string[] };

  let url: string | null = null, copia: string | null = null, qr: string | null = null, avisoCobranca: string | null = null;
  for (const id of r.intents ?? []) {
    try {
      const { executarIntencao } = await import("./asaas/cobranca");
      const { transporteDaIntencao } = await import("./asaas/servidor.server");
      const t = await transporteDaIntencao(id, actor);
      const x = await executarIntencao(t.executor, t.transporte, id, { actor });
      url = x.invoice_url ?? url;
      if (!x.invoice_url && x.state !== "criada") avisoCobranca = "A cobrança do restante ainda está sendo gerada no Asaas. Abra este acerto de novo em instantes para pegar o link.";
      if (x.external_id && !x.simulado) {
        const tr = t.transporte as unknown as { pixQrCode?: (e: string) => Promise<{ payload: string | null; encodedImage: string | null }> };
        const px = await tr.pixQrCode?.(x.external_id).catch(() => null);
        copia = px?.payload ?? null; qr = px?.encodedImage ? `data:image/png;base64,${px.encodedImage}` : null;
      }
    } catch (e) {
      console.error("[acerto-junto] cobrança do restante", limpa(e));
      avisoCobranca = "O que foi recebido está lançado, mas a cobrança do restante não saiu agora. Ela é refeita sozinha em instantes; abra este acerto de novo para pegar o link.";
    }
  }
  return { totalCents: Number(r.total_cents), dinheiroCents: Number(r.dinheiro_cents), restanteCents: Number(r.restante_cents), forma: r.forma, vence: r.vencimento,
    canceladas: canceladas.length, recibo: r.recibo ?? null, url, copia, qr, avisoCobranca };
}
