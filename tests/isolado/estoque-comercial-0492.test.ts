/** 0492 — Estoque comercial: cadastro, entrada, envio em maleta, estorno e consumo no cockpit. Banco ISOLADO, dados sintéticos. */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, cons: Conta, outra: Conta;
let ciclo = "", sacola = "", caixa = "";

type Lista = { pode_gerir: boolean; itens: { id: string; codigo: string; saldo: number; custo_medio_cents: number | null }[] };
const item = async (id: string) => (await rpc<Lista>(master, "comercial_itens_lista", { _busca: null, _inativos: true })).dados.itens.find((i) => i.id === id)!;

beforeAll(async () => {
  master = await criarConta({ nome: `ec-master-${marca}`, papeis: ["master"], comParty: true });
  cons = await criarConta({ nome: `ec-cons-${marca}`, papeis: ["consultora"], comParty: true });
  outra = await criarConta({ nome: `ec-outra-${marca}`, papeis: ["consultora"], comParty: true });
  const deposito = await criarDeposito(`ec-${marca}`);
  const praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça EC ${marca}`])).linhas[0]!.id;
  await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora')`, [cons.partyId]);
  await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id) values ($1,$2) on conflict (party_id) do update set praca_id=excluded.praca_id`, [cons.partyId, praca]);
  const v = await criarVariante(`ec-${marca}`, 10000);
  await porEstoque(v, deposito, 5);
  const remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10) })).dados.id;
  const m = await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: cons.partyId });
  if (m.erro) throw new Error(m.erro);
  ciclo = m.dados.cycle_id;
  expect((await rpc(master, "kit_item_upsert", { _cycle: ciclo, _variant: v, _qty: 2 })).erro).toBeNull();
});

describe("0492 — estoque comercial", () => {
  test("cadastro: código próprio, nome repetido recusado, consultora não cadastra nem vê", async () => {
    const a = await rpc<{ id: string; codigo: string }>(master, "comercial_item_salvar", { _id: null, _dados: { nome: `Sacola presente ${marca}`, tipo: "sacola", unidade: "un", minimo: 10, observacao: "" } });
    expect(a.erro).toBeNull();
    expect(a.dados.codigo).toMatch(/^EC-\d{5}$/);
    sacola = a.dados.id;
    caixa = (await rpc<{ id: string }>(master, "comercial_item_salvar", { _id: null, _dados: { nome: `Caixinha ${marca}`, tipo: "caixa", unidade: "un", minimo: 0, observacao: "" } })).dados.id;
    expect((await rpc(master, "comercial_item_salvar", { _id: null, _dados: { nome: `sacola PRESENTE ${marca}`, tipo: "sacola" } })).erro).toContain("Já existe");
    expect((await rpc(cons, "comercial_item_salvar", { _id: null, _dados: { nome: "x item", tipo: "sacola" } })).erro).toContain("permissão");
    expect((await rpc(cons, "comercial_itens_lista", { _busca: null, _inativos: false })).erro).toContain("permissão");
    expect((await ler(cons, `select 1 from public.comercial_itens`)).erro).not.toBeNull();
  });

  test("entrada soma o saldo, faz custo médio e clique repetido não soma duas vezes", async () => {
    const e1 = await rpc<{ saldo: number; repetida: boolean }>(master, "comercial_entrada", { _item: sacola, _qtd: 100, _custo_unit_cents: 200, _fornecedor: "Fornecedor A", _documento: "NF 1", _obs: "", _chave: `ec1-${marca}` });
    expect(e1.dados).toMatchObject({ saldo: 100, repetida: false });
    const rep = await rpc<{ saldo: number; repetida: boolean }>(master, "comercial_entrada", { _item: sacola, _qtd: 100, _custo_unit_cents: 200, _fornecedor: "Fornecedor A", _documento: "NF 1", _obs: "", _chave: `ec1-${marca}` });
    expect(rep.dados.repetida).toBe(true);
    await rpc(master, "comercial_entrada", { _item: sacola, _qtd: 100, _custo_unit_cents: 400, _fornecedor: "", _documento: "", _obs: "", _chave: `ec2-${marca}` });
    expect(await item(sacola)).toMatchObject({ saldo: 200, custo_medio_cents: 300 });
    await rpc(master, "comercial_entrada", { _item: caixa, _qtd: 2, _custo_unit_cents: 1000, _fornecedor: "", _documento: "", _obs: "", _chave: `ec3-${marca}` });
    expect((await rpc(cons, "comercial_entrada", { _item: sacola, _qtd: 1, _custo_unit_cents: 0, _fornecedor: "", _documento: "", _obs: "", _chave: `ec4-${marca}` })).erro).toContain("permissão");
  });

  test("maleta recebe 5 sacolas e 2 caixinhas: o saldo baixa e fica registrado para quem foi", async () => {
    const s5 = await rpc(master, "comercial_maleta_adicionar", { _cycle: ciclo, _itens: [{ item_id: sacola, quantidade: 5 }], _obs: "", _chave: `m0-${marca}` });
    expect(s5.erro).toBeNull();
    expect((await item(sacola)).saldo).toBe(195);
    const r = await rpc<{ quantidade: number; repetida: boolean }>(master, "comercial_maleta_adicionar", { _cycle: ciclo, _itens: [{ item_id: caixa, quantidade: 2 }], _obs: "kit de boas-vindas", _chave: `m1-${marca}` });
    expect(r.dados).toMatchObject({ quantidade: 2, repetida: false });
    expect((await rpc<{ repetida: boolean }>(master, "comercial_maleta_adicionar", { _cycle: ciclo, _itens: [{ item_id: caixa, quantidade: 2 }], _obs: "", _chave: `m1-${marca}` })).dados.repetida).toBe(true);
    expect((await item(caixa)).saldo).toBe(0);
    const mov = (await adm.unsafe(`select party_id, cycle_id, quantidade from public.comercial_movimentos where idempotency_key = $1`, [`m1-${marca}:1`]))[0] as { party_id: string; cycle_id: string; quantidade: number };
    expect(mov).toMatchObject({ party_id: cons.partyId, cycle_id: ciclo, quantidade: -2 });
  });

  test("sem saldo não sai; consultora não adiciona; movimento não pode ser alterado nem apagado", async () => {
    expect((await rpc(master, "comercial_maleta_adicionar", { _cycle: ciclo, _itens: [{ item_id: caixa, quantidade: 1 }], _obs: "", _chave: `m2-${marca}` })).erro).toContain("Saldo insuficiente");
    expect((await rpc(cons, "comercial_maleta_adicionar", { _cycle: ciclo, _itens: [{ item_id: sacola, quantidade: 1 }], _obs: "", _chave: `m3-${marca}` })).erro).toContain("permissão");
    let falhou = false;
    try { await adm.unsafe(`delete from public.comercial_movimentos where cycle_id = $1`, [ciclo]); } catch { falhou = true; }
    expect(falhou).toBe(true);
  });

  test("cockpit da consultora: consumo comercial soma o que ela recebeu, com custo, e a outra consultora não tem nada", async () => {
    const c = await rpc<{ total_itens: number; total_custo_cents: number; linhas: { maleta: string; quantidade: number }[] }>(master, "consultora_consumo_comercial", { _party: cons.partyId });
    expect(c.erro).toBeNull();
    expect(c.dados).toMatchObject({ total_itens: 7, total_custo_cents: 5 * 300 + 2 * 1000 });
    expect(c.dados.linhas.length).toBe(2);
    expect((await rpc<{ total_itens: number }>(master, "consultora_consumo_comercial", { _party: outra.partyId })).dados.total_itens).toBe(0);
    expect((await rpc(cons, "consultora_consumo_comercial", { _party: cons.partyId })).erro).toContain("permissão");
  });

  test("estorno devolve ao estoque, exige motivo, não repete e sai do total dela", async () => {
    const m = (await rpc<{ enviados: { id: string; codigo: string; quantidade: number }[] }>(master, "comercial_maleta_ler", { _cycle: ciclo })).dados.enviados.find((e) => e.quantidade === 2)!;
    expect((await rpc(master, "comercial_maleta_estornar", { _movimento: m.id, _motivo: "" })).erro).toContain("motivo");
    expect((await rpc(master, "comercial_maleta_estornar", { _movimento: m.id, _motivo: "voltou na caixa" })).erro).toBeNull();
    expect((await rpc(master, "comercial_maleta_estornar", { _movimento: m.id, _motivo: "de novo aqui" })).erro).toContain("já foi estornado");
    expect((await item(caixa)).saldo).toBe(2);
    expect((await rpc<{ total_itens: number }>(master, "consultora_consumo_comercial", { _party: cons.partyId })).dados.total_itens).toBe(5);
  });

  test("contagem corrige o saldo com motivo e fica no histórico", async () => {
    expect((await rpc(master, "comercial_ajuste", { _item: sacola, _contado: 190, _motivo: "" })).erro).toContain("motivo");
    const a = await rpc<{ saldo: number; diferenca: number }>(master, "comercial_ajuste", { _item: sacola, _contado: 190, _motivo: "contagem do dia" });
    expect(a.dados).toMatchObject({ saldo: 190, diferenca: -5 });
    const h = await rpc<{ tipo: string; quantidade: number }[]>(master, "comercial_movimentos_lista", { _item: sacola, _limite: 50 });
    expect(h.dados.map((x) => x.tipo).sort()).toEqual(["ajuste", "consumo", "entrada", "entrada"]);
  });
});
