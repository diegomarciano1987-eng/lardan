/**
 * 0491 — venda no fiado ("Receber depois" / "A prazo") é venda feita. Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const emDias = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

let master: Conta, cons: Conta;
let ciclo = "", cliente = "", vA = "", vB = "", vC = "";

const pedido = async (variante: string, chave: string) => {
  const o = await rpc<{ order_id: string }>(cons, "consultant_order_create", { _client: cliente, _itens: [{ cycle_id: ciclo, variant_id: variante, quantidade: 1 }], _idempotency_key: `fi-${chave}-${marca}` });
  if (o.erro) throw new Error(o.erro);
  return o.dados.order_id;
};
const vendido = async () => (await rpc<{ vendido_cents: number; pecas_vendidas: number }>(cons, "consultora_ganhos")).dados;
const livres = async () => Number((await rpc<{ pecas_disponiveis: number }>(cons, "consultant_home")).dados.pecas_disponiveis);

beforeAll(async () => {
  master = await criarConta({ nome: `fi-master-${marca}`, papeis: ["master"], comParty: true });
  cons = await criarConta({ nome: `fi-cons-${marca}`, papeis: ["consultora"], comParty: true });
  const deposito = await criarDeposito(`fi-${marca}`);
  const praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça FI ${marca}`])).linhas[0]!.id;
  await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora')`, [cons.partyId]);
  await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id) values ($1,$2) on conflict (party_id) do update set praca_id=excluded.praca_id`, [cons.partyId, praca]);
  vA = await criarVariante(`fi-a-${marca}`, 10000);
  vB = await criarVariante(`fi-b-${marca}`, 5000);
  vC = await criarVariante(`fi-c-${marca}`, 3000);
  for (const v of [vA, vB, vC]) await porEstoque(v, deposito, 20);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%'),(20000,25,'25%')`);
  const remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: emDias(7) })).dados.id;
  const m = await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: cons.partyId });
  if (m.erro) throw new Error(m.erro);
  ciclo = m.dados.cycle_id;
  const itens: [string, number][] = [[vA, 2], [vB, 2], [vC, 2]];
  for (const [v, q] of itens) { const r = await rpc(master, "kit_item_upsert", { _cycle: ciclo, _variant: v, _qty: q }); if (r.erro) throw new Error(r.erro); }
  for (const f of ["kit_conferir", "kit_expedir"]) {
    const r = await rpc(master, f, f === "kit_conferir" ? { _cycle: ciclo, _note: null } : { _cycle: ciclo, _payload: { rota: "direta" } });
    if (r.erro) throw new Error(`${f}: ${r.erro}`);
  }
  const t = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 order by seq limit 1`, [ciclo])).id;
  const t1 = await rpc(cons, "kit_transfer_confirm", { _transfer: t, _payload: {} });
  if (t1.erro) throw new Error(t1.erro);
  const a = await rpc(cons, "kit_aceitar", { _cycle: ciclo, _idempotency_key: `fi-${ciclo}`, _itens: itens.map(([v, q]) => ({ variant_id: v, qty_accepted: q, qty_divergent: 0 })) });
  if (a.erro) throw new Error(a.erro);
  cliente = (await ler<{ id: string }>(cons, `insert into public.consultant_clients (consultora_party_id, nome, telefone) values ($1,'Cli Fiado','43911113333') returning id`, [cons.partyId])).linhas[0]!.id;
});

describe("0491 — venda no fiado é venda feita", () => {
  test("pedido sem forma de pagamento ainda não conta como vendido, mas a peça sai das disponíveis", async () => {
    expect(await livres()).toBe(6);
    await pedido(vC, "sem-forma");
    expect((await vendido()).vendido_cents).toBe(0);
    expect(await livres()).toBe(5);
  });

  test("'Receber depois' conta como vendido, fica aguardando pagamento e a peça some das disponíveis", async () => {
    const id = await pedido(vA, "depois");
    expect((await rpc(cons, "consultora_pagamento_lembrete", { _order: id, _venc: emDias(7) })).erro).toBeNull();
    const o = await um<{ status: string; payment_status: string; pay_method: string }>(`select status, payment_status, pay_method from public.sales_orders where id=$1`, [id]);
    expect(o).toMatchObject({ status: "aguardando_pagamento", payment_status: "pendente", pay_method: "depois" });
    expect(await vendido()).toMatchObject({ vendido_cents: 10000, pecas_vendidas: 1 });
    expect(await livres()).toBe(4);
    const pecas = (await ler<{ variant_id: string; disponivel: number }>(cons, `select variant_id, disponivel from public.consultant_pieces()`)).linhas;
    expect(pecas.find((p) => p.variant_id === vA)?.disponivel).toBe(1);
  });

  test("'A prazo' na revisão da venda já vira fiado: aguardando pagamento, com a data combinada, e conta como vendido", async () => {
    const id = await pedido(vB, "prazo");
    const venc = emDias(10);
    const r = await rpc<{ fiado: boolean }>(cons, "consultant_order_combinado_set", { _order: id, _forma: "a_prazo", _parcelas: 1, _vencimento: venc });
    expect(r.erro).toBeNull();
    expect(r.dados.fiado).toBe(true);
    const o = await um<{ status: string; payment_status: string; pay_method: string; venc: string }>(
      `select status, payment_status, pay_method, pay_due_date::text venc from public.sales_orders where id=$1`, [id]);
    expect(o).toMatchObject({ status: "aguardando_pagamento", payment_status: "pendente", pay_method: "depois", venc });
    expect(await vendido()).toMatchObject({ vendido_cents: 15000, pecas_vendidas: 2 });
    const ev = await um<{ n: number }>(`select count(*)::int n from public.sales_order_events where order_id=$1 and kind='pagamento.fiado'`, [id]);
    expect(ev.n).toBe(1);
  });

  test("a tela da maleta na Lardan mostra as vendidas pelo app, sem mexer na venda comprovada", async () => {
    const c = await rpc<{ totais: { vendido: number; vendido_app: number }; vendas_disponiveis: boolean }>(master, "kit_conciliacao", { _cycle: ciclo });
    expect(c.erro).toBeNull();
    expect(c.dados.totais).toMatchObject({ vendido: 0, vendido_app: 2 });
    expect(c.dados.vendas_disponiveis).toBe(true);
  });

  test("o acerto já abre com o fiado marcado como vendido e não deixa marcar menos", async () => {
    expect((await rpc(cons, "pre_baixa_abrir", { _cycle: ciclo })).erro).toBeNull();
    const l = await rpc<{ itens: { variant_id: string; app: number; vendida: number }[] }>(cons, "pre_baixa_ler", { _cycle: ciclo });
    expect(l.dados.itens.find((i) => i.variant_id === vA)).toMatchObject({ app: 1, vendida: 1 });
    expect(l.dados.itens.find((i) => i.variant_id === vB)).toMatchObject({ app: 1, vendida: 1 });
    expect(l.dados.itens.find((i) => i.variant_id === vC)).toMatchObject({ app: 0, vendida: 0 });
    expect((await rpc(cons, "pre_baixa_vender", { _cycle: ciclo, _variant: vA, _qtd: 0 })).erro).toContain("fiado");
  });

  test("fiado novo com o acerto já aberto entra no total na hora", async () => {
    const id = await pedido(vA, "depois-2");
    expect((await rpc(cons, "consultora_pagamento_lembrete", { _order: id, _venc: emDias(5) })).erro).toBeNull();
    expect(await vendido()).toMatchObject({ vendido_cents: 25000, pecas_vendidas: 3 });
  });

  test("venda no fiado cancelada deixa de contar e a peça volta a ficar disponível", async () => {
    const antes = await livres();
    const id = (await um<{ id: string }>(`select id from public.sales_orders where idempotency_key=$1`, [`fi-prazo-${marca}`])).id;
    expect((await rpc(cons, "order_set_status", { _order: id, _status: "cancelado", _note: "cliente desistiu" })).erro).toBeNull();
    expect(await livres()).toBe(antes + 1);
    const c = await rpc<{ totais: { vendido_app: number } }>(master, "kit_conciliacao", { _cycle: ciclo });
    expect(c.dados.totais.vendido_app).toBe(2);
  });
});
