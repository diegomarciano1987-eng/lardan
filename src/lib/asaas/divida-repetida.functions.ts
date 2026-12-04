/**
 * 0469 (Diego/Daniel, 04/12/2026) — decisão do aviso "mesma dívida duas vezes" na ficha da consultora.
 * O financeiro escolhe; o servidor só executa pelas rotinas oficiais (mover conciliação e Liquidar dívida).
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DECISOES, motivoDaDecisao, opcoesDividaRepetida, type DecisaoDivida, type DividaRepetida } from "@/lib/divida-repetida";
import type { CtxDivida, ResultadoLiquidar } from "./divida.server";

const UUID = /^[0-9a-f-]{36}$/i;

export type ResultadoDecisao = {
  decisao: DecisaoDivida;
  movido_cents: number;
  fica_devendo_cents: number;
  liquidados: ResultadoLiquidar[];
};

export const decidirDividaRepetida = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { partyId: string; decisao: DecisaoDivida; observacao?: string | null }) => {
    if (!UUID.test(d?.partyId ?? "")) throw new Error("Pessoa inválida.");
    if (!DECISOES.includes(d.decisao)) throw new Error("Escolha uma das opções.");
    return { partyId: d.partyId, decisao: d.decisao, observacao: (d.observacao ?? "").trim().slice(0, 120) };
  })
  .handler(async ({ data, context }): Promise<ResultadoDecisao> => {
    const c = context as unknown as CtxDivida;
    const lido = await c.supabase.rpc("cob_divida_repetida", { _party: data.partyId });
    if (lido.error) throw new Error(lido.error.message);
    const caso = lido.data as DividaRepetida | null;
    if (!caso) throw new Error("Este caso não existe mais: a ficha já foi resolvida ou você não tem acesso para decidir.");
    const opcao = opcoesDividaRepetida(caso).find((o) => o.decisao === data.decisao);
    if (!opcao?.disponivel) throw new Error(opcao?.porque_nao ?? "Esta opção não está disponível para este caso.");
    const motivo = motivoDaDecisao(caso, data.decisao, data.observacao);

    let movido = 0;
    if (data.decisao === "abater_no_novo") {
      // desfaz a conciliação no fiado antigo e refaz na fatura nova, tudo ou nada
      const m = await c.supabase.rpc("cob_divida_repetida_mover_pagamento", { _party: data.partyId, _motivo: motivo });
      if (m.error) throw new Error(m.error.message);
      movido = Number((m.data as { movido_cents?: number } | null)?.movido_cents ?? 0);
    }
    const { liquidarDividaComAsaas } = await import("./divida.server");
    const liquidados: ResultadoLiquidar[] = [];
    if (data.decisao !== "so_repetida") liquidados.push(await liquidarDividaComAsaas(c, caso.antigo.title_id, null, motivo));
    liquidados.push(await liquidarDividaComAsaas(c, caso.repetido.title_id, null, motivo));
    return { decisao: data.decisao, movido_cents: movido, fica_devendo_cents: opcao.fica_devendo_cents, liquidados };
  });
