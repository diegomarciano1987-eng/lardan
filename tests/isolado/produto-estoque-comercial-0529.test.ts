/**
 * 0529 (Diego, 11/12/2026) — produto do cadastro (vindo da nota de compra) marcado como "Estoque comercial":
 * o saldo passa para o Estoque comercial, novas entradas seguem para lá e as meninas incluem na maleta.
 * Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, saldo, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let master: Conta, montadora: Conta, cons: Conta;
let deposito = "", vSaco = "", pSaco = "", vJoia = "", pJoia = "", ciclo = "";

type Ler = { ligado: boolean; pode: boolean; item: { id: string; codigo: string; saldo: number; ativo: boolean; tipo: string } | null; saldo_produto: number; trazido?: number; devolvido?: number };
type Maleta = { disponiveis: { id: string; nome: string; saldo: number }[] };

beforeAll(async () => {
  master = await criarConta({ nome: `pc29-master-${marca}`, papeis: ["master"], comParty: true });
  montadora = await criarConta({ nome: `pc29-mont-${marca}`, papeis: ["montagem"], comParty: true });
  cons = await criarConta({ nome: `pc29-cons-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`pc29-${marca}`);
  vSaco = await criarVariante(`pc29-saco-${marca}`, 0);
  pSaco = (await um<{ product_id: string }>(`select product_id from public.product_variants where id=$1`, [vSaco])).product_id;
  await adm.unsafe(`update public.products set name=$2, cost_price_cents=5 where id=$1`, [pSaco, `Saquinho plástico adesivado ${marca}`]);
  await porEstoque(vSaco, deposito, 1600);
  vJoia = await criarVariante(`pc29-joia-${marca}`, 9990);
  pJoia = (await um<{ product_id: string }>(`select product_id from public.product_variants where id=$1`, [vJoia])).product_id;
  await porEstoque(vJoia, deposito, 10);
  const praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça PC29 ${marca}`])).linhas[0]!.id;
  await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id) values ($1,$2) on conflict (party_id) do update set praca_id=excluded.praca_id`, [cons.partyId, praca]);
  const remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) })).dados.id;
  const m = await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: cons.partyId });
  if (m.erro) throw new Error(m.erro);
  ciclo = m.dados.cycle_id;
  expect((await rpc(master, "kit_item_upsert", { _cycle: ciclo, _variant: vJoia, _qty: 2 })).erro).toBeNull();
});

describe("0529 — produto do cadastro no Estoque comercial", () => {
  test("só quem edita produto liga a chave; consultora não lê", async () => {
    expect((await rpc(montadora, "produto_estoque_comercial_definir", { _product: pSaco, _ligado: true })).erro ?? "").toMatch(/Somente quem edita/);
    expect((await rpc(cons, "produto_estoque_comercial_ler", { _product: pSaco })).erro ?? "").toMatch(/permissão/);
    const antes = await rpc<Ler>(master, "produto_estoque_comercial_ler", { _product: pSaco });
    expect(antes.dados).toMatchObject({ ligado: false, pode: true, item: null, saldo_produto: 1600 });
  });

  test("ligar cria o item, traz as 1.600 unidades com o custo e zera o saldo do cadastro de produtos", async () => {
    const r = await rpc<Ler>(master, "produto_estoque_comercial_definir", { _product: pSaco, _ligado: true });
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ ligado: true, trazido: 1600, saldo_produto: 0 });
    expect(r.dados.item).toMatchObject({ saldo: 1600, ativo: true, tipo: "embalagem" });
    expect(r.dados.item!.codigo).toMatch(/^EC-\d{5}$/);
    expect(await saldo(vSaco, deposito)).toBe(0);
    const it = await um<{ custo_medio_cents: string; nome: string }>(`select custo_medio_cents, nome from public.comercial_itens where product_id=$1`, [pSaco]);
    expect(Number(it.custo_medio_cents)).toBe(5);
    const mov = await um<{ n: number }>(`select count(*)::int n from public.stock_movements where variant_id=$1 and reason_code='estoque_comercial' and quantity=1600`, [vSaco]);
    expect(mov.n).toBe(1);
    const aud = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='estoque_comercial.produto_ligado' and entity_id=$1`, [pSaco]);
    expect(aud.n).toBe(1);
  });

  test("ligar de novo não duplica item nem saldo", async () => {
    const r = await rpc<Ler>(master, "produto_estoque_comercial_definir", { _product: pSaco, _ligado: true });
    expect(r.dados).toMatchObject({ ligado: true, trazido: 0 });
    expect(r.dados.item!.saldo).toBe(1600);
    expect((await um<{ n: number }>(`select count(*)::int n from public.comercial_itens where product_id=$1`, [pSaco])).n).toBe(1);
  });

  test("a montadora enxerga o item na maleta e coloca 5 saquinhos: o saldo baixa para 1.595", async () => {
    const item = (await um<{ id: string }>(`select id from public.comercial_itens where product_id=$1`, [pSaco])).id;
    const l = await rpc<Maleta>(montadora, "comercial_maleta_ler", { _cycle: ciclo });
    expect(l.erro).toBeNull();
    expect(l.dados.disponiveis.find((i) => i.id === item)).toMatchObject({ saldo: 1600 });
    const a = await rpc(montadora, "comercial_maleta_adicionar", { _cycle: ciclo, _itens: [{ item_id: item, quantidade: 5 }], _obs: "", _chave: `pc29-${marca}` });
    expect(a.erro).toBeNull();
    expect((await rpc<Ler>(master, "produto_estoque_comercial_ler", { _product: pSaco })).dados.item!.saldo).toBe(1595);
    const lista = await rpc<{ product_id: string; saldo: number }[]>(montadora, "comercial_produtos", {});
    expect(lista.dados.find((x) => x.product_id === pSaco)).toMatchObject({ saldo: 1595 });
  });

  test("nova entrada de estoque do produto (chegada de compra) vai sozinha para o Estoque comercial", async () => {
    const e = await rpc(master, "register_stock_movement", { _kind: "entrada", _variant_id: vSaco, _quantity: 10000, _to_location_id: deposito,
      _reason_code: "compra", _unit_cost_cents: 5, _reference: `PC-TESTE-${marca}`, _note: "chegada de compra" });
    expect(e.erro).toBeNull();
    expect(await saldo(vSaco, deposito)).toBe(0);
    expect((await rpc<Ler>(master, "produto_estoque_comercial_ler", { _product: pSaco })).dados.item!.saldo).toBe(11595);
  });

  test("peça de venda que já foi para maleta não vira item comercial", async () => {
    const r = await rpc(master, "produto_estoque_comercial_definir", { _product: pJoia, _ligado: true });
    expect(r.erro ?? "").toMatch(/já foi peça de maleta/);
    expect(await saldo(vJoia, deposito)).toBeGreaterThan(0);
  });

  test("desligar devolve o saldo ao cadastro de produtos, desativa o item e para de levar entradas", async () => {
    const r = await rpc<Ler>(master, "produto_estoque_comercial_definir", { _product: pSaco, _ligado: false });
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ ligado: false, devolvido: 11595, saldo_produto: 11595 });
    expect(r.dados.item).toMatchObject({ saldo: 0, ativo: false });
    const noCadastro = await um<{ q: number }>(`select coalesce(sum(sb.quantity),0)::int q from public.stock_balances sb join public.product_variants v on v.id=sb.variant_id where v.product_id=$1 and sb.location_id=$2`, [pSaco, deposito]);
    expect(noCadastro.q).toBe(11595);
    // o que já foi para a maleta continua registrado no consumo
    const consumo = await um<{ q: number }>(`select coalesce(-sum(quantidade),0)::int q from public.comercial_movimentos where cycle_id=$1 and tipo='consumo'`, [ciclo]);
    expect(consumo.q).toBe(5);
  });

  test("religar reaproveita o mesmo item e traz o saldo de volta", async () => {
    const r = await rpc<Ler>(master, "produto_estoque_comercial_definir", { _product: pSaco, _ligado: true });
    expect(r.dados).toMatchObject({ ligado: true, trazido: 11595 });
    expect(r.dados.item).toMatchObject({ saldo: 11595, ativo: true });
    expect((await um<{ n: number }>(`select count(*)::int n from public.comercial_itens where product_id=$1`, [pSaco])).n).toBe(1);
  });
});
