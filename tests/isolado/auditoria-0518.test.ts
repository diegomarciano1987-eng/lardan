/**
 * 0518 — auditoria de 10/12/2026. Banco ISOLADO, dados sintéticos.
 *  - desfazer a baixa com peça remarcada é recusado (antes a peça ficava em duas maletas e era cobrada duas vezes);
 *  - remarcar / lançar peça extra com a maleta nova já entregue pelo representante não trava a confirmação da consultora;
 *  - maleta que recebeu peça remarcada não passa para outra consultora (a peça está com a dona antiga);
 *  - acertos da semana do app do representante: só maletas do Lardan Cloud (nada do sistema anterior);
 *  - cartão passado na maquininha e ainda não conciliado não conta como dívida na cobrança (opção 1 do Diego);
 *  - fluxo do Daniel ponta a ponta: acerto → remarcar → consultora recebe → próximo acerto cobra a remarcada uma vez só.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, expedirPeloRepresentante, ler, porEstoque, rpc, type Conta } from "./base";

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
  master = await criarConta({ nome: `ra-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `ra-rep-${marca}`, papeis: ["representante"], comParty: true });
  repOutro = await criarConta({ nome: `ra-rep2-${marca}`, papeis: ["representante"], comParty: true });
  ana = await criarConta({ nome: `ra-ana-${marca}`, papeis: ["consultora"], comParty: true });
  bia = await criarConta({ nome: `ra-bia-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`ra-${marca}`);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça RA ${marca}`])).linhas[0]!.id;
  for (const c of [ana, bia]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [c.partyId, praca, rep.partyId]);
  }
  vA = await criarVariante(`ra-a-${marca}`, 10000);
  vB = await criarVariante(`ra-b-${marca}`, 5000);
  for (const v of [vA, vB]) await porEstoque(v, deposito, 50);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`RA ${marca}`])).id;
  const emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`RA Emp ${marca}`])).id;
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


describe("auditoria — remarcar", () => {
  test("desfazer a baixa depois de remarcar não pode deixar a peça em duas maletas", async () => {
    await ok(rep, "acerto_devolucao", { _cycle: anaVelha, _leituras: [{ variant_id: vA, qtd: 2 }, { variant_id: vB, qtd: 2 }] });
    await ok(rep, "acerto_fechar", { _cycle: anaVelha });
    const totAntes = await um<{ t: number }>(`select reference_total_cents::int t from public.kit_cycles where id=$1`, [anaNova]);
    const r = await ok<Remarcadas>(rep, "acerto_remarcar", { _cycle: anaVelha, _itens: [{ variant_id: vA, qtd: 2 }] });
    expect(r.entraram_na_maleta).toBe(2);
    const totDepois = await um<{ t: number }>(`select reference_total_cents::int t from public.kit_cycles where id=$1`, [anaNova]);
    expect(totDepois.t).toBe(totAntes.t); // valor de montagem (promissória) não inclui remarcadas/extras — regra antiga
    const d = await rpc(master, "pre_baixa_desfazer", { _cycle: anaVelha, _motivo: "teste de auditoria" });
    expect(d.erro).toContain("peça remarcada");
    expect((await um<{ s: string }>(`select status s from public.kit_pre_baixas where cycle_id=$1`, [anaVelha])).s).toBe("fechada");
  });
});

describe("0518 — cartão na maquininha a conciliar fora da cobrança", () => {
  test("cartão passado no acerto e ainda não conciliado não é cobrado; retirado o cartão, volta a contar", async () => {
    await ok(rep, "acerto_devolucao", { _cycle: biaVelha, _leituras: [{ variant_id: vA, qtd: 1 }] });
    const f = await ok<{ installment_id: string; valor_pagar_cents: number }>(rep, "acerto_fechar", { _cycle: biaVelha });
    const inst = f.installment_id, total = Number(f.valor_pagar_cents);
    await adm.unsafe(`update public.financial_installments set vencimento = current_date - 3 where id=$1`, [inst]);
    const vencido = async () => (await um<{ d: number }>(`select public.kit_debito_vencido($1)::int d`, [bia.partyId])).d;
    const naCobranca = async () => (await ok<{ itens: { installment_id: string; saldo_cents: number }[] }>(rep, "rep_cobranca_painel", { _rep: rep.partyId, _busca: bia.nome })).itens.find((x) => x.installment_id === inst)?.saldo_cents ?? 0;
    const central = async () => Number((await um<{ s: number } | undefined>(`select saldo_cents::int s from public.cob_parcelas_abertas() where installment_id=$1`, [inst]))?.s ?? 0);
    expect(await vencido()).toBe(total);
    // cartão de metade: só a outra metade continua cobrada
    const metade = Math.floor(total / 2);
    const c1 = await ok<{ id: string }>(rep, "acerto_cartao_registrar", { _installment: inst, _valor_cents: metade, _parcelas: 6, _chave: crypto.randomUUID(), _payload: {} });
    expect(await vencido()).toBe(total - metade);
    expect(await naCobranca()).toBe(total - metade);
    expect(await central()).toBe(total - metade);
    // o resto também no cartão: some da cobrança, mas a parcela continua aberta para o financeiro conciliar
    await ok(rep, "acerto_cartao_registrar", { _installment: inst, _valor_cents: total - metade, _parcelas: 3, _chave: crypto.randomUUID(), _payload: {} });
    expect(await vencido()).toBe(0);
    expect(await naCobranca()).toBe(0);
    expect(await central()).toBe(0);
    expect((await um<{ s: number }>(`select public.fin_installment_saldo($1)::int s`, [inst])).s).toBe(total);
    // cartão retirado (valor digitado errado): volta a ser dívida
    await ok(rep, "acerto_cartao_cancelar", { _id: c1.id, _motivo: "valor digitado errado" });
    expect(await vencido()).toBe(metade);
    expect(await central()).toBe(metade);
  });
});

describe("auditoria — remarcar com a maleta nova na mão do representante (fluxo do Daniel)", () => {
  test("peça remarcada vai junto, a consultora recebe e no próximo acerto ela é cobrada uma vez só", async () => {
    const cida = await criarConta({ nome: `ra-cida-${marca}`, papeis: ["consultora"], comParty: true });
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [cida.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [cida.partyId, praca, rep.partyId]);
    const velha = await montar(rem1, cida, [[vA, 2]]);
    await entregar(cida, velha, [[vA, 2]]);
    const nova = await montar(rem2, cida, [[vB, 1]]);
    await adm.unsafe(`update public.kit_cycles set representante_party_id=$1 where id=$2`, [rep.partyId, nova]);
    const tr = await expedirPeloRepresentante(master, rep, nova);
    const st1 = await um<{ s: string; cus: string }>(`select status::text s, custodian_party_id::text cus from public.kit_cycles where id=$1`, [nova]);
    expect(st1.s).toBe("transito");
    const e0 = await estoque(vA);
    await ok(rep, "acerto_devolucao", { _cycle: velha, _leituras: [{ variant_id: vA, qtd: 2 }] });
    await ok(rep, "acerto_fechar", { _cycle: velha });
    const r = await ok<Remarcadas>(rep, "acerto_remarcar", { _cycle: velha, _itens: [{ variant_id: vA, qtd: 1 }] });
    const bal = await um<{ inc: number; acc: number } | undefined>(`select qty_incoming::int inc, qty_accepted::int acc from public.kit_balances where cycle_id=$1 and variant_id=$2`, [nova, vA]);
    expect(bal).toMatchObject({ inc: 0, acc: 1 });
    expect(r.entraram_na_maleta).toBe(1);
    // consultora recebe a maleta nova
    await ok(cida, "kit_transfer_confirm", { _transfer: tr, _payload: {} });
    const ac = await rpc(cida, "kit_aceitar", { _cycle: nova, _idempotency_key: `ac-${nova}`, _itens: [{ variant_id: vB, qty_accepted: 1, qty_divergent: 0 }] });
    expect(ac.erro).toBeNull();
    const bal2 = await um<{ inc: number; acc: number } | undefined>(`select qty_incoming::int inc, qty_accepted::int acc from public.kit_balances where cycle_id=$1 and variant_id=$2`, [nova, vA]);
    expect(bal2).toMatchObject({ acc: 1 });
    expect((await ok<{ status: string }[]>(cida, "consultora_remarcadas", {})).map((x) => x.status)).toEqual(["na_maleta"]);
    // conferência da velha na Lardan: chegou 1 de A
    const c = await ok<{ pecas_faltando: number; diferenca_cents: number }>(master, "pre_baixa_conferir", { _cycle: velha, _leituras: [{ variant_id: vA, qtd: 1 }], _aplicar: true });
    expect(c).toMatchObject({ pecas_faltando: 0, diferenca_cents: 0 });
    expect(await estoque(vA)).toBe(e0 + 1); // 2 voltaram ao depósito na conferência, 1 saiu para a maleta nova
    // acerto da maleta nova: nada voltou -> vendeu A (100) e B (50) = 150 - 20% = 120
    await ok(rep, "acerto_devolucao", { _cycle: nova, _leituras: [] });
    const f = await ok<{ valor_pagar_cents: number; total_vendido_cents: number }>(rep, "acerto_fechar", { _cycle: nova });
    expect(Number(f.valor_pagar_cents)).toBe(12000);
  });
});

describe("auditoria — peça extra com a maleta nova na mão do representante", () => {
  test("extra lançada depois que o rep entregou não trava o recebimento da consultora", async () => {
    const dani = await criarConta({ nome: `ra-dani-${marca}`, papeis: ["consultora"], comParty: true });
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [dani.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [dani.partyId, praca, rep.partyId]);
    const nova = await montar(rem2, dani, [[vB, 1]]);
    await adm.unsafe(`update public.kit_cycles set representante_party_id=$1 where id=$2`, [rep.partyId, nova]);
    const tr = await expedirPeloRepresentante(master, rep, nova);
    const x = await rpc(master, "kit_acrescimo", { _cycle: nova, _payload: { itens: [{ variant_id: vA, quantity: 1 }], origem_location_id: deposito, via: "extra", idempotency_key: `ex-${marca}` } });
    expect(x.erro).toBeNull();
    expect(await naMaleta(nova, vA)).toBe(1);
    const conf = await rpc(dani, "kit_transfer_confirm", { _transfer: tr, _payload: {} });
    expect(conf.erro).toBeNull();
  });
});

describe("acertos da semana: só maletas do Lardan Cloud", () => {
  test("maleta antiga do sistema anterior (SmallData) não entra na lista nem na contagem", async () => {
    const eva = await criarConta({ nome: `ra-eva-${marca}`, papeis: ["consultora"], comParty: true });
    const praca2 = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça RA2 ${marca}`])).linhas[0]!.id;
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [eva.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [eva.partyId, praca2, rep.partyId]);
    const cod = 900000 + Math.floor(Math.random() * 99999), rem = 800000 + Math.floor(Math.random() * 99999);
    const seg = (await um<{ s: string }>(`select public.rep_semana_seg((now() at time zone 'America/Sao_Paulo')::date + 70)::text s`)).s;
    await adm.unsafe(`insert into public.legado_consultoras (codcli, nome, party_id) values ($1,'ISO',$2)`, [cod, eva.partyId]);
    await adm.unsafe(`insert into public.legado_remessas (numero, vencimento, status) values ($1, $2::date + 2, 'aberta')`, [rem, seg]);
    await adm.unsafe(`insert into public.legado_maletas (remessa, codcli, kit, tipo, pecas_enviadas, valor_enviado_cents) values ($1,$2,7,'remessa',10,50000)`, [rem, cod]);
    const s = await ok<{ pracas: { id: string }[]; itens: { fonte: string; party_id: string; outra_praca: boolean }[] }>(rep, "rep_semana", { _rep: rep.partyId, _inicio: seg });
    expect(s.itens.some((i) => i.fonte === "smalldata")).toBe(false);
    expect(s.itens.some((i) => i.party_id === eva.partyId)).toBe(false);
  });
});

describe("auditoria — maleta com peça remarcada trocada de consultora", () => {
  test("maleta que recebeu peça remarcada não passa para outra consultora", async () => {
    const fe = await criarConta({ nome: `ra-fe-${marca}`, papeis: ["consultora"], comParty: true });
    const gi = await criarConta({ nome: `ra-gi-${marca}`, papeis: ["consultora"], comParty: true });
    for (const c of [fe, gi]) {
      await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
      await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                        on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [c.partyId, praca, rep.partyId]);
    }
    const velha = await montar(rem1, fe, [[vA, 1]]);
    await entregar(fe, velha, [[vA, 1]]);
    const nova = await montar(rem2, fe, [[vB, 1]]);
    await ok(rep, "acerto_devolucao", { _cycle: velha, _leituras: [{ variant_id: vA, qtd: 1 }] });
    await ok(rep, "acerto_fechar", { _cycle: velha });
    await ok(rep, "acerto_remarcar", { _cycle: velha, _itens: [{ variant_id: vA, qtd: 1 }] });
    expect(await naMaleta(nova, vA)).toBe(1);
    const t = await rpc(master, "remessa_maleta_transferir_destino", { _cycle: nova, _remessa: null, _consultora: gi.partyId, _motivo: "Teste de auditoria" });
    expect(t.erro).toContain("peça remarcada");
    expect((await um<{ c: string }>(`select consultora_party_id::text c from public.kit_cycles where id=$1`, [nova])).c).toBe(fe.partyId);
  });
});
