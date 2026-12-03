/**
 * 0455 — Recompra do mesmo fornecedor (Daniel, 03/12/2026). Banco ISOLADO, dados sintéticos.
 *  - referência do fornecedor: gravada, pesquisável e avisada quando já existe;
 *  - entrada de compra guarda data, fornecedor, quantidade, custo e nota, sem mexer no estoque;
 *  - custo do produto = média ponderada das entradas: (qtd₁ × custo₁ + qtd₂ × custo₂) ÷ (qtd₁ + qtd₂);
 *  - último custo pago, alerta de margem mínima e entrada desfeita sem apagar nada.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, ler, rpc, type Conta } from "./base";

type Linha = { id: string; tipo: string; quantidade: number; custo_unit_cents: number; nota: string | null; fornecedor: string | null; estornada_em: string | null; abaixo_da_margem: boolean };
type Resumo = { entradas: number; quantidade_total: number; custo_medio_cents: number | null; ultimo_custo_cents: number | null; custo_atual_cents: number | null; margem: number | null; margem_minima: number | null; abaixo_da_margem: boolean };
type Compras = { resumo: Resumo; linhas: Linha[] };
type Vinculo = { id: string; nome: string; sem_estoque: boolean; estoque: number | null };

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const ref = `PI-${marca}`.toUpperCase();
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let master: Conta, semCusto: Conta;
let fornecedor = "", novo = "", antigo = "", outro = "", deposito = "";

async function produto(nome: string, preco: number, custo: number | null) {
  const p = await um<{ id: string }>("insert into products(name,slug,status,price_cents,cost_price_cents) values($1,$2,'rascunho',$3,$4) returning id",
    [`${nome} ${marca}`, `${nome}-${marca}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"), preco, custo]);
  return p.id;
}
const custo = async (id: string) => (await um<{ c: number | null }>("select cost_price_cents c from products where id=$1", [id])).c;
const estoque = async (id: string) => Number((await um<{ q: string }>("select coalesce(sum(b.quantity),0) q from stock_balances b join product_variants v on v.id=b.variant_id where v.product_id=$1", [id])).q);
async function comprar(c: Conta, id: string, qtd: number, valor: number, extra: Record<string, unknown> = {}) {
  return rpc<Compras>(c, "produto_compra_registrar", { _product: id, _supplier: fornecedor, _data: hoje, _quantidade: qtd, _custo_unit_cents: valor, ...extra });
}

beforeAll(async () => {
  master = await criarConta({ nome: `rc-master-${marca}`, papeis: ["master"], comParty: true });
  semCusto = await criarConta({ nome: `rc-mkt-${marca}`, papeis: ["consultora"], comParty: true });
  fornecedor = (await um<{ id: string }>("insert into suppliers(name) values($1) returning id", [`Lucas ISO ${marca}`])).id;
  novo = await produto("BR RECOMPRA NOVO", 4990, null);
  antigo = await produto("BR RECOMPRA ANTIGO", 3990, 1000);
  outro = await produto("BR RECOMPRA ETIQUETA NOVA", 5990, null);
  deposito = await criarDeposito(`rc-${marca}`);
  await adm.unsafe("insert into stock_balances(variant_id, location_id, quantity) select id, $2, 5 from product_variants where product_id=$1 and is_default", [antigo, deposito]);
});

describe("0455 recompra do mesmo fornecedor", () => {
  test("referência do fornecedor: grava, avisa que já existe e entra na busca de peças", async () => {
    const d = await rpc<{ referencia_fornecedor: string; vinculados: Vinculo[] }>(master, "produto_ref_fornecedor_definir", { _product: novo, _ref: `  ${ref.toLowerCase()} ` });
    expect(d.erro).toBeNull();
    expect(d.dados.referencia_fornecedor).toBe(ref);
    expect(d.dados.vinculados.length).toBe(0);
    // cadastro novo digitando a mesma referência: o sistema mostra o que já existe
    const ja = await rpc<Vinculo[]>(master, "produto_ref_fornecedor_buscar", { _ref: ref.toLowerCase(), _exceto: outro });
    expect(ja.dados.map((x) => x.id)).toEqual([novo]);
    // etiqueta nova ligada à mesma referência
    const d2 = await rpc<{ vinculados: Vinculo[] }>(master, "produto_ref_fornecedor_definir", { _product: outro, _ref: ref });
    expect(d2.dados.vinculados.map((x) => x.id)).toEqual([novo]);
    expect(d2.dados.vinculados[0]!.sem_estoque).toBe(true);
    const b = await rpc<{ product_id: string; ref_fornecedor: string }[]>(master, "pecas_buscar", { _termo: ref });
    expect(b.dados.map((x) => x.product_id).sort()).toEqual([novo, outro].sort());
    // quem não é Master não grava; consultora nem consulta
    expect((await rpc(semCusto, "produto_ref_fornecedor_definir", { _product: novo, _ref: "X" })).erro).toContain("Master");
    expect((await rpc(semCusto, "produto_ref_fornecedor_buscar", { _ref: ref })).ok).toBe(false);
  }, 60000);

  test("custo médio ponderado e último custo: 10 × 20,00 + 30 × 30,00 = 27,50", async () => {
    const a = await comprar(master, novo, 10, 2000, { _nota: "NF 123" });
    expect(a.erro).toBeNull();
    expect(a.dados.resumo.custo_medio_cents).toBe(2000);
    const chave = crypto.randomUUID();
    const b = await comprar(master, novo, 30, 3000, { _chave: chave });
    expect(b.dados.resumo.custo_medio_cents).toBe(2750);                 // (10×2000 + 30×3000) ÷ 40
    expect(b.dados.resumo.ultimo_custo_cents).toBe(3000);
    expect(b.dados.resumo.quantidade_total).toBe(40);
    expect(await custo(novo)).toBe(2750);
    // clique repetido não lança de novo
    const rep = await comprar(master, novo, 30, 3000, { _chave: chave });
    expect(rep.dados.resumo.entradas).toBe(2);
    expect(rep.dados.resumo.quantidade_total).toBe(40);
    const l = a.dados.linhas[0]!;
    expect(l.nota).toBe("NF 123");
    expect(l.fornecedor).toContain("Lucas ISO");
    // entrada de compra não mexe no estoque
    expect(await estoque(novo)).toBe(0);
  }, 60000);

  test("peças que já estavam na casa entram na média pelo custo antigo", async () => {
    const r = await comprar(master, antigo, 5, 2000);
    expect(r.erro).toBeNull();
    expect(r.dados.resumo.custo_medio_cents).toBe(1500);                 // (5×1000 + 5×2000) ÷ 10
    expect(r.dados.linhas.some((x) => x.tipo === "saldo_anterior" && x.quantidade === 5 && x.custo_unit_cents === 1000)).toBe(true);
    expect(await estoque(antigo)).toBe(5);
  }, 60000);

  test("com entrada lançada, o custo só muda por nova entrada", async () => {
    const s = await rpc(master, "product_save", { _id: novo, _payload: { name: `BR RECOMPRA NOVO ${marca}`, cost_price_cents: "9999", price_cents: "4990" } });
    expect(s.erro).toBeNull();
    expect(await custo(novo)).toBe(2750);
  }, 60000);

  test("alerta de margem: avisa quando o custo novo derruba a margem abaixo do mínimo definido", async () => {
    await rpc(master, "catalog_margem_minima_set", { _percent: null });
    const sem = await rpc<Compras>(master, "produto_compras_ler", { _product: novo });
    expect(sem.dados.resumo.abaixo_da_margem).toBe(false);               // sem mínimo definido, sem alerta
    expect((await rpc(semCusto, "catalog_margem_minima_set", { _percent: 10 })).ok).toBe(false);
    expect(Number((await rpc<number>(master, "catalog_margem_minima_set", { _percent: 100 })).dados)).toBe(100);
    const com = await rpc<Compras>(master, "produto_compras_ler", { _product: novo });
    expect(Number(com.dados.resumo.margem)).toBeCloseTo(81.45, 2);       // (49,90 − 27,50) ÷ 27,50
    expect(com.dados.resumo.abaixo_da_margem).toBe(true);
    const cara = await comprar(master, novo, 40, 4000);                  // média vai a 33,75 → margem 47,85%
    expect(cara.dados.resumo.custo_medio_cents).toBe(3375);
    expect(cara.dados.linhas.find((x) => x.custo_unit_cents === 4000)!.abaixo_da_margem).toBe(true);
    await rpc(master, "catalog_margem_minima_set", { _percent: 40 });
    expect((await rpc<Compras>(master, "produto_compras_ler", { _product: novo })).dados.resumo.abaixo_da_margem).toBe(false);
    await rpc(master, "catalog_margem_minima_set", { _percent: null });
  }, 60000);

  test("desfazer entrada: pede motivo, recalcula a média e devolve o custo antigo sem apagar nada", async () => {
    const antes = await rpc<Compras>(master, "produto_compras_ler", { _product: antigo });
    const compra = antes.dados.linhas.find((x) => x.tipo === "compra")!;
    expect((await rpc(master, "produto_compra_estornar", { _compra: compra.id, _motivo: " " })).erro).toContain("motivo");
    const d = await rpc<Compras>(master, "produto_compra_estornar", { _compra: compra.id, _motivo: "lançada no produto errado" });
    expect(d.erro).toBeNull();
    expect(await custo(antigo)).toBe(1000);                              // volta o custo de antes das entradas
    expect(d.dados.linhas.length).toBe(2);                               // histórico guardado
    expect(d.dados.linhas.every((x) => x.estornada_em !== null)).toBe(true);
    expect(d.dados.resumo.entradas).toBe(0);
    // no outro produto, desfazer a de 40,00 volta a média para 27,50
    const n = await rpc<Compras>(master, "produto_compras_ler", { _product: novo });
    const cara = n.dados.linhas.find((x) => x.custo_unit_cents === 4000)!;
    const v = await rpc<Compras>(master, "produto_compra_estornar", { _compra: cara.id, _motivo: "teste de recálculo" });
    expect(v.dados.resumo.custo_medio_cents).toBe(2750);
    expect(await custo(novo)).toBe(2750);
  }, 60000);

  test("permissões e validações: sem custo liberado não lê nem lança; tabela sem acesso direto", async () => {
    expect((await rpc(semCusto, "produto_compras_ler", { _product: novo })).ok).toBe(false);
    expect((await comprar(semCusto, novo, 1, 100)).ok).toBe(false);
    expect((await ler(master, "select 1 from public.produto_compras limit 1")).ok).toBe(false);
    expect((await comprar(master, novo, 0, 100)).erro).toContain("quantidade");
    expect((await comprar(master, novo, 1, 0)).erro).toContain("custo");
    expect((await rpc(master, "produto_compra_registrar", { _product: novo, _supplier: fornecedor, _data: "2999-01-01", _quantidade: 1, _custo_unit_cents: 100 })).erro).toContain("data");
    expect((await rpc(master, "produto_compra_registrar", { _product: novo, _supplier: null, _data: hoje, _quantidade: 1, _custo_unit_cents: 100 })).erro).toContain("fornecedor");
    expect(await custo(novo)).toBe(2750);
  }, 60000);
});
