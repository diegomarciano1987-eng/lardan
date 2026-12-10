/**
 * 0502 (Diego, 10/12/2026) — REMARCAR PEÇA. Banco ISOLADO, dados sintéticos.
 *  - peça que voltou no bip pode ficar com a consultora: não é venda, não volta para a Lardan;
 *  - entra na maleta nova dela como peça extra "remarcada", pelo preço da etiqueta antiga, e aparece no app;
 *  - sem maleta nova na hora, fica guardada e entra sozinha quando a próxima maleta ficar pronta;
 *  - na conferência da maleta antiga a peça remarcada não vira falta nem cobrança.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let master: Conta, rep: Conta, repOutro: Conta, ana: Conta, bia: Conta;
let deposito = "", praca = "", rem1 = "", rem2 = "", vA = "", vB = "";
let anaVelha = "", anaNova = "", biaVelha = "";

type Remarcadas = { disponiveis: { variant_id: string; disponivel: number }[]; remarcadas: { id: string; variant_id: string; quantidade: number; status: string; maleta_destino: string | null }[];
  maleta_nova: { cycle_id: string } | null; remarcadas_agora?: number; entraram_na_maleta?: number };

async function ok<T>(c: Conta, fn: string, args: Record<string, unknown>) { const r = await rpc<T>(c, fn, args); if (r.erro) throw new Error(`${fn}: ${r.erro}`); return r.dados; }
async function montar(remessa: string, c: Conta, itens: [string, number][]) {
  const id = (await ok<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: c.partyId })).cycle_id;
  for (const [v, q] of itens) await ok(master, "kit_item_upsert", { _cycle: id, _variant: v, _qty: q });
  await ok(master, "kit_conferir", { _cycle: id, _note: null });
  return id;
}
async function entregar(c: Conta, id: string, itens: [string, number][]) {
  await ok(master, "kit_expedir", { _cycle: id, _payload: { rota: "direta" } });
  const t = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 order by seq limit 1`, [id])).id;
  await ok(c, "kit_transfer_confirm", { _transfer: t, _payload: {} });
  await ok(c, "kit_aceitar", { _cycle: id, _idempotency_key: `ac-${id}`, _itens: itens.map(([v, q]) => ({ variant_id: v, qty_accepted: q, qty_divergent: 0 })) });
}
const naMaleta = async (cycle: string, v: string) =>
  Number((await um<{ n: number } | undefined>(`select qty_accepted::int n from public.kit_balances where cycle_id=$1 and variant_id=$2`, [cycle, v]))?.n ?? 0);
const estoque = async (v: string) => Number((await um<{ q: number }>(`select coalesce(sum(quantity),0)::int q from public.stock_balances where variant_id=$1 and location_id=$2`, [v, deposito])).q);

beforeAll(async () => {
  master = await criarConta({ nome: `rm-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `rm-rep-${marca}`, papeis: ["representante"], comParty: true });
  repOutro = await criarConta({ nome: `rm-rep2-${marca}`, papeis: ["representante"], comParty: true });
  ana = await criarConta({ nome: `rm-ana-${marca}`, papeis: ["consultora"], comParty: true });
  bia = await criarConta({ nome: `rm-bia-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`rm-${marca}`);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça RM ${marca}`])).linhas[0]!.id;
  for (const c of [ana, bia]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [c.partyId, praca, rep.partyId]);
  }
  vA = await criarVariante(`rm-a-${marca}`, 10000);
  vB = await criarVariante(`rm-b-${marca}`, 5000);
  for (const v of [vA, vB]) await porEstoque(v, deposito, 50);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`RM ${marca}`])).id;
  const emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`RM Emp ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, emp, fin]);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%')`);
  rem1 = (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: dia(7) })).id;
  rem2 = (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: dia(50) })).id;
  anaVelha = await montar(rem1, ana, [[vA, 3], [vB, 2]]);
  await entregar(ana, anaVelha, [[vA, 3], [vB, 2]]);
  biaVelha = await montar(rem1, bia, [[vA, 2]]);
  await entregar(bia, biaVelha, [[vA, 2]]);
  // a maleta nova da Ana já está pronta, na remessa seguinte
  anaNova = await montar(rem2, ana, [[vB, 1]]);
});

describe("0502 — remarcar com a maleta nova já pronta", () => {
  test("só depois do acerto fechado e só o que voltou no bip", async () => {
    // voltaram 2 de A e 2 de B; 1 de A foi vendida
    await ok(rep, "acerto_devolucao", { _cycle: anaVelha, _leituras: [{ variant_id: vA, qtd: 2 }, { variant_id: vB, qtd: 2 }] });
    expect((await rpc(rep, "acerto_remarcar", { _cycle: anaVelha, _itens: [{ variant_id: vA, qtd: 1 }] })).erro).toContain("Feche o acerto");
    const f = await ok<{ valor_pagar_cents: number }>(rep, "acerto_fechar", { _cycle: anaVelha });
    expect(Number(f.valor_pagar_cents)).toBe(8000); // 1 peça de R$ 100 vendida − 20%

    const antes = await ok<Remarcadas>(rep, "acerto_remarcadas", { _cycle: anaVelha });
    expect(antes.disponiveis.find((x) => x.variant_id === vA)?.disponivel).toBe(2);
    expect(antes.maleta_nova?.cycle_id).toBe(anaNova);
    expect((await rpc(repOutro, "acerto_remarcar", { _cycle: anaVelha, _itens: [{ variant_id: vA, qtd: 1 }] })).erro).toContain("Sem acesso");
    expect((await rpc(rep, "acerto_remarcar", { _cycle: anaVelha, _itens: [{ variant_id: vA, qtd: 3 }] })).erro).toContain("só 2 peça(s) voltaram");
  });

  test("a peça entra na maleta nova como remarcada, pelo preço antigo, e o valor do acerto não muda", async () => {
    await adm.unsafe(`update public.product_variants set price_cents=12000 where id=$1`, [vA]); // preço de hoje mudou
    const eAntes = await estoque(vA);
    const r = await ok<Remarcadas>(rep, "acerto_remarcar", { _cycle: anaVelha, _itens: [{ variant_id: vA, qtd: 1 }] });
    expect(r).toMatchObject({ remarcadas_agora: 1, entraram_na_maleta: 1 });
    expect(r.remarcadas[0]).toMatchObject({ variant_id: vA, quantidade: 1, status: "na_maleta" });
    expect(r.disponiveis.find((x) => x.variant_id === vA)?.disponivel).toBe(1);
    expect(await naMaleta(anaNova, vA)).toBe(1);
    const mov = await um<{ entrega_via: string; kind: string; status: string; preco: number }>(
      `select m.entrega_via, m.kind, m.status, i.unit_reference_cents::int preco from public.kit_movements m join public.kit_movement_items i on i.movement_id=m.id
        where m.cycle_id=$1 and m.kind='acrescimo'`, [anaNova]);
    expect(mov).toMatchObject({ entrega_via: "remarcada", kind: "acrescimo", status: "confirmado", preco: 10000 });
    expect(await estoque(vA)).toBe(eAntes - 1); // saiu do depósito para a maleta nova; volta na conferência da antiga
    const pb = await um<{ v: number; s: string }>(`select valor_pagar_cents::int v, status s from public.kit_pre_baixas where cycle_id=$1`, [anaVelha]);
    expect(pb).toMatchObject({ v: 8000, s: "fechada" });
    // app da consultora
    const app = await ok<{ status: string; maleta_destino: string | null; quantidade: number }[]>(ana, "consultora_remarcadas", {});
    expect(app).toEqual([expect.objectContaining({ status: "na_maleta", quantidade: 1 })]);
    expect((await ok<unknown[]>(bia, "consultora_remarcadas", {})).length).toBe(0);
  });

  test("conferência da maleta antiga: a remarcada não vira falta nem cobrança, e o depósito fecha certo", async () => {
    const eAntes = await estoque(vA);
    // na bolsa chegaram 1 de A (a outra ficou com ela) e 2 de B
    const c = await ok<{ pecas_faltando: number; diferenca_cents: number; status: string; bateu: boolean }>(master, "pre_baixa_conferir",
      { _cycle: anaVelha, _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vB, qtd: 2 }], _aplicar: true });
    expect(c).toMatchObject({ pecas_faltando: 0, diferenca_cents: 0, status: "encerrada", bateu: true });
    expect(await estoque(vA)).toBe(eAntes + 2); // 1 física + 1 remarcada (que já tinha saído para a maleta nova)
    // acerto já conferido (como no balcão da Lardan): a peça que voltou ao depósito ainda pode ser remarcada e sai dele
    const depois = await ok<Remarcadas>(rep, "acerto_remarcar", { _cycle: anaVelha, _itens: [{ variant_id: vB, qtd: 1 }] });
    expect(depois).toMatchObject({ remarcadas_agora: 1, entraram_na_maleta: 1 });
    expect(await naMaleta(anaNova, vB)).toBe(1); // a remarcada já entra como recebida (a da montagem ainda aguarda o aceite)
    expect((await rpc(rep, "acerto_remarcar", { _cycle: anaVelha, _itens: [{ variant_id: vA, qtd: 2 }] })).erro).toContain("só 1 peça(s) voltaram");
    const pb = await um<{ s: string; d: number }>(`select status s, coalesce(diferenca_cents,0)::int d from public.kit_pre_baixas where cycle_id=$1`, [anaVelha]);
    expect(pb).toMatchObject({ s: "encerrada", d: 0 });
  });
});

describe("0502 — remarcar sem maleta nova: fica guardada e entra sozinha", () => {
  let id = "";
  test("fica aguardando, aparece no app e pode ser desfeita com motivo", async () => {
    await ok(rep, "acerto_devolucao", { _cycle: biaVelha, _leituras: [{ variant_id: vA, qtd: 2 }] });
    await ok(rep, "acerto_fechar", { _cycle: biaVelha });
    const r = await ok<Remarcadas>(rep, "acerto_remarcar", { _cycle: biaVelha, _itens: [{ variant_id: vA, qtd: 2 }] });
    expect(r).toMatchObject({ remarcadas_agora: 2, entraram_na_maleta: 0, maleta_nova: null });
    expect(r.remarcadas[0]).toMatchObject({ status: "aguardando_maleta", quantidade: 2 });
    id = r.remarcadas[0]!.id;
    expect((await ok<{ status: string }[]>(bia, "consultora_remarcadas", {}))[0]).toMatchObject({ status: "aguardando_maleta" });
    expect((await rpc(rep, "acerto_remarcacao_cancelar", { _id: id, _motivo: "x" })).erro).toContain("motivo");
    const d = await ok<Remarcadas>(rep, "acerto_remarcacao_cancelar", { _id: id, _motivo: "marcou a peça errada" });
    expect(d.remarcadas.length).toBe(0);
    expect(d.disponiveis[0]).toMatchObject({ disponivel: 2 });
    const de_novo = await ok<Remarcadas>(rep, "acerto_remarcar", { _cycle: biaVelha, _itens: [{ variant_id: vA, qtd: 1 }] });
    id = de_novo.remarcadas[0]!.id;
  });

  test("quando a maleta nova fica pronta a peça entra sozinha", async () => {
    const nova = await montar(rem2, bia, [[vB, 1]]);
    expect(await naMaleta(nova, vA)).toBe(1);
    const r = await um<{ status: string; destino_cycle_id: string }>(`select status, destino_cycle_id from public.kit_remarcacoes where id=$1`, [id]);
    expect(r).toMatchObject({ status: "na_maleta", destino_cycle_id: nova });
    expect((await rpc(rep, "acerto_remarcacao_cancelar", { _id: id, _motivo: "já entrou na maleta" })).erro).toContain("já entrou na maleta nova");
    // a peça remarcada entra no fechamento da maleta nova como não vendida
    await entregar(bia, nova, [[vB, 1]]);
    const lista = await ok<{ itens?: { variant_id: string; enviada: number }[] }>(rep, "acerto_conferido", { _cycle: nova });
    expect(lista.itens?.find((x) => x.variant_id === vA)?.enviada).toBe(1);
  });
});
