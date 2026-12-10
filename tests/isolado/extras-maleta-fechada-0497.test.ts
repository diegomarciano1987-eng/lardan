/**
 * 0497 — peça extra em maleta fechada: entra desde a maleta conferida, com a forma "extra",
 * aparece para a consultora, entra na pré-baixa já aberta (fechamento/acerto) e a colaboradora da montagem lança.
 * Convite: cadastro sem nenhum e-mail guarda o e-mail do convite. Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, rpcServico, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, cons: Conta, cons2: Conta, colab: Conta, colabFora: Conta, rep: Conta, outroRep: Conta;
let deposito = "", praca = "", remessa = "", ciclo = "", cicloExcluir = "", vA = "", vB = "", vC = "";

const extra = (quem: Conta, c: string, variante: string, via: string, chave: string, qtd = 1) =>
  rpc<{ movement_id: string; quantidade: number }>(quem, "kit_acrescimo", { _cycle: c, _payload: { itens: [{ variant_id: variante, quantity: qtd }], origem_location_id: deposito, via, idempotency_key: `${chave}-${marca}` } });
const saldo = (c: string, v: string) => um<{ a: number; d: number }>(`select qty_accepted a, qty_available d from public.kit_balances where cycle_id=$1 and variant_id=$2`, [c, v]);

async function novaColab(nome: string, representante: string) {
  const c = await criarConta({ nome, papeis: [], comParty: true });
  await adm.unsafe("insert into consultant_profiles(party_id,representative_party_id) values($1,$2)", [c.partyId, representante]);
  await adm.unsafe("insert into party_roles(party_id,role) values($1,'colaborador')", [c.partyId]);
  expect((await rpcServico("colab_acesso_registrar", { _user_id: c.uid, _party_id: c.partyId, _codigo: String(Math.floor(10000000 + Math.random() * 80000000)), _actor: master.uid })).erro).toBeNull();
  expect((await rpcServico("colab_modulos_definir", { _user_id: c.uid, _caps: ["kit.view", "kit.manage", "catalog.view", "registry.view"], _financeiro: false, _actor: master.uid })).erro).toBeNull();
  return c;
}

beforeAll(async () => {
  master = await criarConta({ nome: `ef-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `ef-rep-${marca}`, papeis: ["representante"], comParty: true });
  outroRep = await criarConta({ nome: `ef-rep2-${marca}`, papeis: ["representante"], comParty: true });
  cons = await criarConta({ nome: `ef-cons-${marca}`, papeis: ["consultora"], comParty: true });
  cons2 = await criarConta({ nome: `ef-cons2-${marca}`, papeis: ["consultora"], comParty: true });
  colab = await novaColab(`ef-colab-${marca}`, rep.partyId!);
  colabFora = await novaColab(`ef-colabfora-${marca}`, outroRep.partyId!);
  deposito = await criarDeposito(`ef-${marca}`);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça EF ${marca}`])).linhas[0]!.id;
  for (const c of [cons, cons2]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3) on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [c.partyId, praca, rep.partyId]);
  }
  vA = await criarVariante(`ef-a-${marca}`, 10000);
  vB = await criarVariante(`ef-b-${marca}`, 5000);
  vC = await criarVariante(`ef-c-${marca}`, 7000);
  for (const v of [vA, vB, vC]) await porEstoque(v, deposito, 30);
  const r = await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10) });
  if (r.erro) throw new Error(r.erro);
  remessa = r.dados.id;
  await adm.unsafe(`update public.remessas set representante_party_id = $2 where id = $1`, [remessa, rep.partyId]);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`EF ${marca}`])).id;
  const emp = (await um<{ id: string }>(`select id from public.business_entities limit 1`))?.id ?? (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`Lardan EF ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, emp, fin]);
  for (const [c, alvo] of [[cons, "ciclo"], [cons2, "excluir"]] as const) {
    const m = await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: c.partyId });
    if (m.erro) throw new Error(m.erro);
    if (alvo === "ciclo") ciclo = m.dados.cycle_id; else cicloExcluir = m.dados.cycle_id;
    expect((await rpc(master, "kit_item_upsert", { _cycle: m.dados.cycle_id, _variant: vA, _qty: 2 })).erro).toBeNull();
  }
});

describe("0497 — peça extra em maleta fechada", () => {
  test("em montagem não entra como extra; conferida (fechada) aceita a forma 'extra' lançada pela colaboradora da carteira", async () => {
    expect((await extra(master, ciclo, vB, "extra", "m0")).erro).toContain("maleta já fechada");
    for (const c of [ciclo, cicloExcluir]) expect((await rpc(master, "kit_conferir", { _cycle: c, _note: null })).erro).toBeNull();
    expect((await extra(colabFora, ciclo, vB, "extra", "f0")).erro).toContain("alcance");
    const r = await extra(colab, ciclo, vB, "extra", "c1", 3);
    expect(r.erro).toBeNull();
    expect(r.dados.quantidade).toBe(3);
    const m = await um<{ entrega_via: string; status: string; transfer_id: string | null; preco: number }>(
      `select m.entrega_via, m.status, m.transfer_id, (select unit_reference_cents from public.kit_movement_items i where i.movement_id = m.id) preco from public.kit_movements m where m.id = $1`, [r.dados.movement_id]);
    expect(m).toMatchObject({ entrega_via: "extra", status: "confirmado", transfer_id: null, preco: 5000 });
    expect(await saldo(ciclo, vB)).toEqual({ a: 3, d: 3 });
    const h = await rpc<{ movimentos: { id: string; tipo: string; entrega_via: string | null; itens: { preco_cents: number; quantidade: number }[] }[] }>(colab, "kit_historico", { _cycle: ciclo });
    expect(h.erro).toBeNull();
    expect(h.dados.movimentos.find((x) => x.id === r.dados.movement_id)).toMatchObject({ entrega_via: "extra", itens: [{ preco_cents: 5000, quantidade: 3 }] });
  });

  test("a maleta sai, é aceita e a peça extra está nas peças dela e no bloco de extras do app", async () => {
    expect((await rpc(master, "kit_expedir", { _cycle: ciclo, _payload: { rota: "representante" } })).erro).toBeNull();
    const t1 = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 and status='transito' order by seq limit 1`, [ciclo])).id;
    expect((await rpc(rep, "kit_transfer_confirm", { _transfer: t1, _payload: {} })).erro).toBeNull();
    expect((await rpc(rep, "kit_transfer_forward", { _cycle: ciclo, _payload: {} })).erro).toBeNull();
    const t2 = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 and status='transito' order by seq desc limit 1`, [ciclo])).id;
    expect((await rpc(cons, "kit_transfer_confirm", { _transfer: t2, _payload: {} })).erro).toBeNull();
    const a = await rpc(cons, "kit_aceitar", { _cycle: ciclo, _idempotency_key: `ef-${ciclo}`, _itens: [{ variant_id: vA, qty_accepted: 2, qty_divergent: 0 }] });
    expect(a.erro).toBeNull();
    expect(await saldo(ciclo, vB)).toEqual({ a: 3, d: 3 });
    const pecas = await ler<{ variant_id: string; disponivel: number; preco_cents: number }>(cons, `select variant_id, disponivel, preco_cents from public.consultant_pieces()`);
    expect(pecas.erro).toBeNull();
    expect(pecas.linhas.find((p) => p.variant_id === vB)).toMatchObject({ disponivel: 3, preco_cents: 5000 });
    const ex = await rpc<{ via: string; itens: { quantidade: number }[] }[]>(cons, "consultora_pecas_extras");
    expect(ex.dados).toHaveLength(1);
    expect(ex.dados[0]).toMatchObject({ via: "extra", itens: [{ quantidade: 3 }] });
  });

  test("pré-baixa já aberta recebe a peça extra lançada depois: ela marca a venda e o fechamento cobra a extra", async () => {
    expect((await rpc(cons, "pre_baixa_abrir", { _cycle: ciclo })).erro).toBeNull();
    const pb = (await um<{ id: string }>(`select id from public.kit_pre_baixas where cycle_id=$1`, [ciclo])).id;
    const linhas = async () => (await adm.unsafe(`select variant_id, qtd_enviada, preco_cents from public.kit_pre_baixa_itens where pre_baixa_id=$1`, [pb])) as { variant_id: string; qtd_enviada: number; preco_cents: number }[];
    expect((await linhas()).find((l) => l.variant_id === vC)).toBeUndefined();
    // peça nova e mais uma unidade de uma que já estava na pré-baixa
    expect((await extra(colab, ciclo, vC, "retirada", "c2", 2)).erro).toBeNull();
    expect((await extra(master, ciclo, vB, "representante", "c3", 1)).erro).toBeNull();
    const l = await linhas();
    expect(l.find((x) => x.variant_id === vC)).toMatchObject({ qtd_enviada: 2, preco_cents: 7000 });
    expect(l.find((x) => x.variant_id === vB)).toMatchObject({ qtd_enviada: 4, preco_cents: 5000 });
    expect((await um<{ n: number }>(`select count(*)::int n from public.kit_events where cycle_id=$1 and kind='pre_baixa.pecas_extras'`, [ciclo])).n).toBe(2);
    expect((await rpc(cons, "pre_baixa_vender", { _cycle: ciclo, _variant: vC, _qtd: 2 })).erro).toBeNull();
    const f = await rpc<{ vendido_cents?: number }>(cons, "pre_baixa_fechar", { _cycle: ciclo });
    expect(f.erro).toBeNull();
    const p = await um<{ status: string; vendido: number }>(`select status, (select sum(qtd_vendida * preco_cents)::int from public.kit_pre_baixa_itens i where i.pre_baixa_id = p.id) vendido from public.kit_pre_baixas p where id=$1`, [pb]);
    expect(p).toMatchObject({ status: "fechada", vendido: 14000 });
    // ela já fechou, a Lardan ainda não conferiu: a extra entra no fechamento como não vendida (volta ou é cobrada na conferência)
    expect((await extra(master, ciclo, vA, "extra", "c4")).erro).toBeNull();
    const depois = await um<{ qtd_enviada: number; qtd_vendida: number }>(`select qtd_enviada, qtd_vendida from public.kit_pre_baixa_itens where pre_baixa_id=$1 and variant_id=$2`, [pb, vA]);
    expect(depois).toEqual({ qtd_enviada: 3, qtd_vendida: 0 });
    expect((await um<{ vendido: number }>(`select (select sum(qtd_vendida * preco_cents)::int from public.kit_pre_baixa_itens i where i.pre_baixa_id = p.id) vendido from public.kit_pre_baixas p where id=$1`, [pb])).vendido).toBe(14000);
    // acerto já conferido: não entra mais peça nesta maleta
    await adm.unsafe(`update public.kit_pre_baixas set status='encerrada' where id=$1`, [pb]);
    expect((await extra(master, ciclo, vA, "extra", "c5")).erro).toContain("já foi conferido");
    await adm.unsafe(`update public.kit_pre_baixas set status='fechada' where id=$1`, [pb]);
  });

  test("maleta conferida com peça extra pode ser excluída e a peça extra volta ao depósito", async () => {
    const antes = await um<{ q: number }>(`select quantity q from public.stock_balances where location_id=$1 and variant_id=$2`, [deposito, vC]);
    expect((await extra(master, cicloExcluir, vC, "extra", "e1", 2)).erro).toBeNull();
    expect((await um<{ q: number }>(`select quantity q from public.stock_balances where location_id=$1 and variant_id=$2`, [deposito, vC])).q).toBe(antes.q - 2);
    const r = await rpc<{ cancelada: boolean; pecas_devolvidas: number }>(master, "remessa_maleta_excluir", { _cycle: cicloExcluir, _motivo: "teste de exclusão com extra" });
    expect(r.erro).toBeNull();
    expect(r.dados.pecas_devolvidas).toBe(2);
    expect((await um<{ q: number }>(`select quantity q from public.stock_balances where location_id=$1 and variant_id=$2`, [deposito, vC])).q).toBe(antes.q);
  });
});

describe("0497 — convite para cadastro sem e-mail", () => {
  const hash = () => (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
  let semConta = "", semConta2 = "";
  async function pessoa() {
    const p = await um<{ id: string }>("insert into public.parties(kind,display_name,status) values ('pessoa',$1,'ativo') returning id", [`EF sem conta ${crypto.randomUUID()}`]);
    await adm.unsafe("insert into public.party_roles(party_id,role,status) values ($1,'consultora','ativo')", [p.id]);
    await adm.unsafe("insert into public.consultant_profiles(party_id,representative_party_id) values ($1,$2)", [p.id, rep.partyId]);
    return p.id;
  }
  const convidar = (quem: Conta, party: string, email: string) => rpc<{ ok: boolean; email: string; email_cadastrado_agora: boolean }>(quem, "access_invite_create", { _party: party, _email: email, _roles: ["consultora"], _token_hash: hash() });
  test("representante convida a consultora da carteira que não tinha e-mail: o e-mail fica no cadastro, auditado", async () => {
    const email = `lais-${marca}@teste.dev`;
    semConta = await pessoa(); semConta2 = await pessoa();
    const r = await convidar(rep, semConta, email.toUpperCase());
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ ok: true, email, email_cadastrado_agora: true });
    expect((await um<{ n: number }>(`select count(*)::int n from public.contact_points where party_id=$1 and kind='email' and value=$2`, [semConta, email])).n).toBe(1);
    expect((await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='access.invite.email_cadastrado' and entity_id=$1`, [semConta])).n).toBe(1);
  });
  test("quem já tem e-mail continua recebendo só nele; e-mail do cadastro de outra pessoa é recusado; fora da carteira não convida", async () => {
    await adm.unsafe(`update public.access_invites set status='revogado' where party_id=$1`, [semConta]);
    expect((await convidar(master, semConta, `outro-${marca}@teste.dev`)).erro).toContain("e-mail já salvo no cadastro");
    expect((await convidar(master, semConta2, `lais-${marca}@teste.dev`)).erro).toContain("cadastro de outra pessoa");
    expect((await convidar(outroRep, semConta2, `x-${marca}@teste.dev`)).erro).toContain("Sem permissão");
    expect((await um<{ n: number }>(`select count(*)::int n from public.contact_points where party_id=$1 and kind='email'`, [semConta2])).n).toBe(0);
  });
});
