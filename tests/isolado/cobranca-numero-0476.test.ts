/**
 * 0476 — Número da cobrança e aba "Cobrança" no financeiro da consultora (banco ISOLADO, dados sintéticos).
 * Pedido do Diego (07/12/2026): quem tem cobrança mostra a aba, com número e atalho; quem não tem, não mostra.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

let cobranca: Conta, consultora: Conta;
let n = 0;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const pessoa = async () => (await um<{ id: string }>(
  `insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO 0476 ${Date.now().toString(36)}-${++n}`])).id;
const contato = (party: string) => adm.unsafe(
  `insert into public.cob_interacoes (party_id, tipo, observacao, autor_id) values ($1,'anotacao','Contato de teste',$2)`, [party, cobranca.uid]);
type Ficha = { tem: boolean; numero: number | null; codigo: string | null; pode_abrir: boolean; interacoes: unknown[]; titulos_cancelados: { numero: string; motivo: string }[] };

beforeAll(async () => {
  cobranca = await criarConta({ nome: "cobranca-0476", papeis: ["cobranca"], comParty: true });
  consultora = await criarConta({ nome: "consultora-0476", papeis: ["consultora"], comParty: true });
});

describe("0476 número da cobrança", () => {
  test("quem nunca passou pela cobrança não tem número nem aba", async () => {
    const r = await rpc<Ficha>(cobranca, "consultora_cobranca_ficha", { _party: await pessoa() });
    expect(r.erro).toBeNull();
    expect(r.dados.tem).toBe(false);
    expect(r.dados.codigo).toBeNull();
  });

  test("o primeiro movimento dá o número; os seguintes mantêm o mesmo; cada pessoa tem o seu", async () => {
    const a = await pessoa(), b = await pessoa();
    await contato(a);
    const r1 = await rpc<Ficha>(cobranca, "consultora_cobranca_ficha", { _party: a });
    expect(r1.dados.tem).toBe(true);
    expect(r1.dados.codigo).toBe(`COB-${String(r1.dados.numero).padStart(5, "0")}`);
    await contato(a);
    await adm.unsafe(`insert into public.cob_casos (party_id, etapa) values ($1,'em_contato')`, [a]);
    const r2 = await rpc<Ficha>(cobranca, "consultora_cobranca_ficha", { _party: a });
    expect(r2.dados.numero).toBe(r1.dados.numero);
    expect(r2.dados.interacoes.length).toBe(2);
    expect(r2.dados.pode_abrir).toBe(true);
    await contato(b);
    const rb = await rpc<Ficha>(cobranca, "consultora_cobranca_ficha", { _party: b });
    expect(rb.dados.numero).not.toBe(r1.dados.numero);
  });

  test("dívida cancelada continua no histórico da cobrança, com o motivo", async () => {
    const a = await pessoa();
    await contato(a);
    const t = (await um<{ id: string }>(
      `insert into public.financial_titles (direction, party_id, descricao, emissao, valor_cents, status)
       values ('receivable',$1,'FATURA TESTE','2026-11-05',29130,'cancelado') returning id`, [a])).id;
    await adm.unsafe(`insert into public.financial_title_events (title_id, evento, motivo) values ($1,'cancelado','Fatura apagada no Asaas e nunca paga')`, [t]);
    const r = await rpc<Ficha>(cobranca, "consultora_cobranca_ficha", { _party: a });
    expect(r.dados.titulos_cancelados.length).toBe(1);
    expect(r.dados.titulos_cancelados[0]!.motivo).toBe("Fatura apagada no Asaas e nunca paga");
  });

  test("consultora não lê a cobrança de ninguém", async () => {
    const a = await pessoa();
    await contato(a);
    const r = await rpc<Ficha>(consultora, "consultora_cobranca_ficha", { _party: a });
    expect(r.erro).not.toBeNull();
  });
});
