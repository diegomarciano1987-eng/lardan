/**
 * 0460 — (a) fatura nova para a mesma parcela tira a anterior do Asaas, sem baixa;
 *        (d) conta inativa aceita baixa só com data passada. Pedido do Daniel (03/12/2026).
 * Banco ISOLADO + simulador do Asaas; nenhuma rede.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, rpcServico, type Conta } from "./base";
import type { BancoAsaas } from "../../src/lib/asaas/banco";
import { SimuladorAsaas } from "../../src/lib/asaas/simulador";
import type { TransporteAsaas } from "../../src/lib/asaas/contrato";
import { executarIntencao, prepararIntencao } from "../../src/lib/asaas/cobranca";
import { sincronizarSaldos } from "../../src/lib/asaas/saldo.server";

const banco = (c: Conta): BancoAsaas => ({
  async rpc<T>(fn: string, a: Record<string, unknown>) {
    const r = await rpc<T>(c, fn, a);
    if (!r.ok) throw new Error(r.erro ?? "falhou");
    return r.dados;
  },
});
const servico: BancoAsaas = {
  async rpc<T>(fn: string, a: Record<string, unknown>) {
    const r = await rpcServico<T>(fn, a);
    if (!r.ok) throw new Error(r.erro ?? "falhou");
    return r.dados;
  },
};

let fin: Conta, master: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const oficial = async (sql: string, p: unknown[] = []) =>
  adm.begin(async (tx) => { await tx.unsafe(`select set_config('lardann.asaas_link','on',true)`); return tx.unsafe(sql, p); });
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function cenario(valor: number) {
  const e = await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`ISO 0460 ${marca()}`]);
  const a = await um<{ id: string }>(
    `insert into public.asaas_accounts (label, environment, state, owner_entity_id, opening_balance_strategy, external_account_id, is_active, billing_default)
     values ($1,'sandbox','simulada',$2,'ignorar_anteriores',$3,true,true) returning id`, [`ISO Conta ${marca()}`, e.id, `acc_${marca()}`]);
  const p = await um<{ id: string }>(`insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO Cliente ${marca()}`]);
  const conta = await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`ISO Banco ${marca()}`]);
  const t = await rpc<string>(master, "fin_title_create", { _payload: {
    direction: "receivable", business_entity_id: e.id, party_id: p.id, descricao: `ISO ${marca()}`,
    valor_cents: valor, emissao: "2026-10-10", origem: "manual", status: "ativo",
    parcelas: [{ vencimento: "2026-11-10", valor_cents: valor }] } });
  if (!t.ok) throw new Error(t.erro ?? "");
  await rpc(master, "fin_title_approve", { _title: t.dados, _motivo: "ISO" });
  const inst = (await um<{ id: string }>(`select id from public.financial_installments where title_id=$1`, [t.dados])).id;
  const sim = new SimuladorAsaas({ conta: a.id, semente: marca() });
  const it = await prepararIntencao(banco(fin), { installmentId: inst, billingType: "BOLETO" });
  const r = await executarIntencao(servico, sim, it.id!, { actor: fin.uid, worker: "w-orig" });
  expect(r.state).toBe("criada");
  return { conta: a.id, party: p.id, banco: conta.id, title: t.dados as unknown as string, inst, sim, chargeId: r.charge_id!, ext: r.external_id! };
}
/** Fatura criada direto no Asaas e ligada à mesma parcela (chega pelo espelho). */
async function faturaNova(c: { conta: string; party: string; title: string; inst: string }, valor: number) {
  const ext = `pay_nova_${marca()}`;
  await oficial(
    `insert into public.asaas_charges (account_id, external_id, value_cents, due_date, billing_type, external_status, party_id, title_id, installment_id, raw)
     values ($1,$2,$3,'2026-12-20','PIX','PENDING',$4,$5,$6,$7::jsonb)`,
    [c.conta, ext, valor, c.party, c.title, c.inst, JSON.stringify({ dateCreated: "2099-01-01" })]);
  return ext;
}
const sync = (sim: TransporteAsaas) =>
  sincronizarSaldos({ servico, transporteCobranca: async () => sim, transporteIntencao: async () => sim, limite: 100 });
const cobrancas = (inst: string) =>
  adm.unsafe(`select external_id, external_status, value_cents::int value_cents from public.asaas_charges where installment_id=$1`, [inst]) as Promise<
    { external_id: string; external_status: string; value_cents: number }[]>;
const tarefas = (inst: string) =>
  adm.unsafe(`select acao, motivo, estado from public.asaas_saldo_sync where installment_id=$1 order by created_at`, [inst]) as Promise<
    { acao: string; motivo: string; estado: string }[]>;
const baixas = async (inst: string) =>
  Number((await um<{ c: string }>(`select count(*) c from public.financial_allocations where installment_id=$1`, [inst])).c);

beforeAll(async () => {
  master = await criarConta({ nome: `master-0460-${marca()}`, papeis: ["master"], comParty: true });
  fin = await criarConta({ nome: `fin-0460-${marca()}`, papeis: ["financeiro"], comParty: true });
});

describe("0460 (a) fatura nova para a mesma parcela", () => {
  test("a fatura nova cobre o saldo: a anterior é cancelada no Asaas, sem baixa e sem reemitir", async () => {
    const c = await cenario(10000);
    const nova = await faturaNova(c, 10000);
    await sync(c.sim);
    const cs = await cobrancas(c.inst);
    expect(cs.find((x) => x.external_id === c.ext)?.external_status).toBe("DELETED");
    expect(cs.find((x) => x.external_id === nova)?.external_status).toBe("PENDING");
    expect(cs.length).toBe(2); // nenhuma cobrança nova foi criada
    const ts = await tarefas(c.inst);
    expect(ts.length).toBe(1);
    expect(ts[0]).toEqual({ acao: "cancelar", motivo: "fatura_nova", estado: "concluida" });
    expect(await baixas(c.inst)).toBe(0);
    await sync(c.sim); // rodar de novo não mexe em mais nada
    expect((await tarefas(c.inst)).length).toBe(1);
    expect((await cobrancas(c.inst)).find((x) => x.external_id === nova)?.external_status).toBe("PENDING");
  });

  test("fatura nova de outro valor não cancela nada sozinha: fica para uma pessoa decidir", async () => {
    const c = await cenario(10000);
    const nova = await faturaNova(c, 7000);
    await sync(c.sim);
    const cs = await cobrancas(c.inst);
    expect(cs.find((x) => x.external_id === c.ext)?.external_status).toBe("PENDING");
    expect(cs.find((x) => x.external_id === nova)?.external_status).toBe("PENDING");
    const ts = await tarefas(c.inst);
    expect(ts.map((t) => `${t.estado}:${t.motivo}`)).toEqual(["excecao:varias_cobrancas"]);
  });
});

describe("0460 (d) baixa em conta inativa", () => {
  const baixar = (c: { banco: string; inst: string }, data: string, valor: number) =>
    rpc<{ id: string }>(master, "fin_settlement_create_ajustes", { _payload: {
      direction: "receivable", financial_account_id: c.banco, data, valor_cents: valor, idempotency_key: `iso-0460-${marca()}`,
      alocacoes: [{ installment_id: c.inst, valor_cents: valor }] } });

  test("conta inativa aceita baixa de data passada e recusa a de hoje; conta de aplicação somada em outra continua recusada", async () => {
    const c = await cenario(20000);
    await adm.unsafe(`update public.financial_accounts set is_active=false where id=$1`, [c.banco]);
    const hoje = await baixar(c, hojeSP(), 5000);
    expect(hoje.ok).toBe(false);
    expect(hoje.erro).toContain("só aceita baixa com data anterior a hoje");
    const antiga = await baixar(c, "2026-11-12", 5000);
    expect(antiga.erro).toBeNull();
    expect(await baixas(c.inst)).toBe(1);
    const principal = await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`ISO Principal ${marca()}`]);
    await adm.unsafe(`update public.financial_accounts set conta_principal_id=$2 where id=$1`, [c.banco, principal.id]);
    const somada = await baixar(c, "2026-11-13", 5000);
    expect(somada.erro).toContain("conta principal");
  });
});
