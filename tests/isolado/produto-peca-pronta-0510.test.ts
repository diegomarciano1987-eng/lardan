/**
 * 0510 — peça pronta: produto comprado pronto, só fornecedor e preço de custo.
 * Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, consultora: Conta, fornecedor: string;

const ler = (id: string) =>
  um<{ pronta: boolean; flag: boolean; cost: number | null }>(
    `select peca_pronta pronta, custo_pelo_banho flag, cost_price_cents::int cost from public.products where id=$1`, [id]);
const travas = async (id: string) =>
  (await um<{ t: string[] }>(`select public.product_publish_blockers($1) t`, [id])).t;

beforeAll(async () => {
  master = await criarConta({ nome: `pronta-master-${marca}`, papeis: ["master"], comParty: true });
  consultora = await criarConta({ nome: `pronta-cons-${marca}`, papeis: ["consultora"], comParty: true });
  fornecedor = (await um<{ id: string }>(
    `insert into public.suppliers (name) values ($1) returning id`, [`Fornecedor pronto ${marca}`])).id;
});

describe("0510 — peça pronta", () => {
  test("só fornecedor e custo: o custo informado vale e a conta do banho não entra", async () => {
    const r = await rpc<{ id: string }>(master, "product_save", { _id: null, _payload: {
      name: `Relógio pronto ${marca}`, raw_supplier_id: fornecedor, cost_price_cents: 4500 } });
    expect(r.erro).toBeNull();
    const d = await rpc<{ peca_pronta: boolean }>(master, "produto_peca_pronta_definir", { _product: r.dados.id, _pronta: true });
    expect(d.erro).toBeNull();
    expect(d.dados.peca_pronta).toBe(true);
    // mesmo com peso, banho por grama e peça no bruto, o custo fica o informado
    await adm.unsafe(
      `update public.products set raw_weight_grams=2.5, banho_valor_grama_cents=300, raw_piece_cost_cents=1000 where id=$1`, [r.dados.id]);
    expect(await ler(r.dados.id)).toEqual({ pronta: true, flag: false, cost: 4500 });
  });

  test("produto calculado pelo banho vira peça pronta e aceita o custo digitado", async () => {
    const id = (await um<{ id: string }>(
      `insert into public.products (name, slug, status, raw_weight_grams, banho_valor_grama_cents, raw_piece_cost_cents)
       values ($1,$2,'rascunho',2,300,1000) returning id`, [`Brinco banho ${marca}`, `e2e-pronta-${marca}`])).id;
    expect(await ler(id)).toEqual({ pronta: false, flag: true, cost: 1600 });
    await rpc(master, "produto_peca_pronta_definir", { _product: id, _pronta: true });
    await adm.unsafe(`update public.products set cost_price_cents=2990 where id=$1`, [id]);
    expect(await ler(id)).toEqual({ pronta: true, flag: false, cost: 2990 });
  });

  test("publicação: não pede material, peso nem peça no bruto; fornecedor e custo continuam obrigatórios", async () => {
    const id = (await um<{ id: string }>(
      `insert into public.products (name, slug, status, cost_price_cents) values ($1,$2,'rascunho',null) returning id`,
      [`Colar pronto ${marca}`, `e2e-pronta2-${marca}`])).id;
    const antes = await travas(id);
    expect(antes).toEqual(expect.arrayContaining(["material_bruto", "peso_bruto", "fornecedor_bruto", "custo_bruto", "preco_custo"]));
    await rpc(master, "produto_peca_pronta_definir", { _product: id, _pronta: true });
    const pronta = await travas(id);
    expect(pronta).not.toContain("material_bruto");
    expect(pronta).not.toContain("peso_bruto");
    expect(pronta).not.toContain("custo_bruto");
    expect(pronta).toEqual(expect.arrayContaining(["fornecedor", "preco_custo"]));
    await adm.unsafe(`update public.products set raw_supplier_id=$2, cost_price_cents=1990 where id=$1`, [id, fornecedor]);
    const fim = await travas(id);
    expect(fim).not.toContain("fornecedor");
    expect(fim).not.toContain("preco_custo");
  });

  test("quem não gerencia produto não muda o tipo de compra", async () => {
    const id = (await um<{ id: string }>(
      `insert into public.products (name, slug, status) values ($1,$2,'rascunho') returning id`,
      [`Anel ${marca}`, `e2e-pronta3-${marca}`])).id;
    const r = await rpc(consultora, "produto_peca_pronta_definir", { _product: id, _pronta: true });
    expect(r.erro).not.toBeNull();
    expect((await ler(id)).pronta).toBe(false);
  });
});
