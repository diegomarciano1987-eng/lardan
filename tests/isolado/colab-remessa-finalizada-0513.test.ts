/**
 * 0513 (Diego, 10/12/2026) — banco ISOLADO, dados sintéticos.
 * Colaboradora inclui cliente nova numa remessa já finalizada, sem reabrir a remessa:
 *  - colaboradora de carteira (só o representante dela) e colaboradora com a rede toda;
 *  - cliente nova = sem praça e sem representante; quem é de outro representante ou de outra praça continua fora;
 *  - remessa de outro representante continua fechada para a colaboradora de carteira.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, rpcServico, type Conta } from "./base";

let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const b = Math.floor(Math.random() * 1e6);
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
async function ok<T>(conta: Conta, fn: string, args: Record<string, unknown>) {
  const r = await rpc<T>(conta, fn, args);
  if (r.erro) throw new Error(`${fn}: ${r.erro}`);
  return r.dados;
}
const acerto = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
let master: Conta, rep: Conta, outroRep: Conta, carteira: Conta, redeToda: Conta;
let deposito = "", vA = "", praca = "", outraPraca = "", remessa = "", remessaOutro = "";

async function consultora(nome: string, representante: string | null, pr: string | null) {
  const c = await criarConta({ nome: `${nome} ${b}-${++n}`, papeis: ["consultora"], comParty: true });
  await adm.unsafe(`insert into public.consultant_profiles (party_id, representative_party_id, praca_id) values ($1,$2,$3)
                    on conflict (party_id) do update set representative_party_id=excluded.representative_party_id, praca_id=excluded.praca_id`, [c.partyId, representante, pr]);
  return c;
}
async function colaboradora(nome: string, codigo: string, representante: string | null, redeInteira: boolean) {
  const c = await criarConta({ nome: `${nome} ${b}`, papeis: [], comParty: true });
  await adm.unsafe("insert into party_roles(party_id,role) values ($1,'colaborador')", [c.partyId]);
  await adm.unsafe(`insert into public.consultant_profiles (party_id, representative_party_id) values ($1,$2)
                    on conflict (party_id) do update set representative_party_id=excluded.representative_party_id`, [c.partyId, representante]);
  expect((await rpcServico("colab_acesso_registrar", { _user_id: c.uid, _party_id: c.partyId, _codigo: codigo, _actor: master.uid })).erro).toBeNull();
  expect((await rpcServico("colab_modulos_definir", { _user_id: c.uid, _caps: ["registry.view", "kit.view", "kit.manage"], _financeiro: false, _actor: master.uid })).erro).toBeNull();
  if (redeInteira) expect((await rpcServico("colab_escopo_definir", { _user_id: c.uid, _rede_toda: true, _reps: [], _pracas: [], _actor: master.uid })).erro).toBeNull();
  return c;
}
const novaRemessa = async (representante: string) => {
  const id = (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca, _representante: representante, _deposito: deposito, _data_acerto: acerto })).id;
  const dona = await consultora("c513-dona", representante, praca);
  const ciclo = (await ok<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: id, _consultora: dona.partyId })).cycle_id;
  await ok(master, "kit_item_upsert", { _cycle: ciclo, _variant: vA, _qty: 2 });
  await ok(master, "kit_conferir", { _cycle: ciclo, _note: null });
  const num = (await um<{ numero: number }>(`select numero from public.remessas where id=$1`, [id])).numero;
  await ok(master, "remessa_finalizar", { _remessa: id, _confirmacao: num });
  return id;
};
const situacao = async (id: string) => (await um<{ status: string }>(`select status from public.remessas where id=$1`, [id])).status;
const acha = async (quem: Conta, rem: string, nome: string) =>
  (await ler<{ party_id: string }>(quem, `select party_id from public.remessa_consultoras_sem_praca_busca($1,$2)`, [rem, nome])).linhas.map((x) => x.party_id);

beforeAll(async () => {
  master = await criarConta({ nome: `c513-master-${b}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `c513-rep-${b}`, papeis: ["representante"], comParty: true });
  outroRep = await criarConta({ nome: `c513-outro-${b}`, papeis: ["representante"], comParty: true });
  for (const r of [rep, outroRep]) await adm.unsafe(`insert into public.party_roles (party_id, role, status) values ($1,'representante','ativo') on conflict do nothing`, [r.partyId]);
  deposito = await criarDeposito(`c513-${marca()}`);
  vA = await criarVariante(`c513-a-${marca()}`, 10000);
  await porEstoque(vA, deposito, 200);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`C513 ${marca()}`])).linhas[0]!.id;
  outraPraca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`C513 outra ${marca()}`])).linhas[0]!.id;
  carteira = await colaboradora("c513 colab carteira", String(81000000 + b), rep.partyId, false);
  redeToda = await colaboradora("c513 colab rede", String(82000000 + b), null, true);
  remessa = await novaRemessa(rep.partyId);
  remessaOutro = await novaRemessa(outroRep.partyId);
});

describe("0513 · colaboradora inclui cliente nova em remessa finalizada", () => {
  test("colaboradora de carteira: cliente nova (sem praça e sem representante) aparece, entra na praça e ganha maleta; a remessa segue finalizada", async () => {
    expect(await situacao(remessa)).toBe("fechada");
    const nova = await consultora("c513 cliente nova", null, null);
    expect(await acha(carteira, remessa, "c513 cliente nova")).toContain(nova.partyId);
    expect((await ok<{ repetida: boolean }>(carteira, "remessa_vincular_consultora", { _remessa: remessa, _consultora: nova.partyId })).repetida).toBe(false);
    const m = await ok<{ cycle_id: string }>(carteira, "remessa_abrir_maleta", { _remessa: remessa, _consultora: nova.partyId });
    const c = await um<{ remessa_id: string; status: string; representante_party_id: string }>(
      `select remessa_id, status::text, representante_party_id from public.kit_cycles where id=$1`, [m.cycle_id]);
    expect(c).toMatchObject({ remessa_id: remessa, representante_party_id: rep.partyId });
    expect(await um(`select praca_id, representative_party_id from public.consultant_profiles where party_id=$1`, [nova.partyId]))
      .toMatchObject({ praca_id: praca, representative_party_id: rep.partyId });
    expect(await situacao(remessa)).toBe("fechada");
    // fica registrado quem trouxe e que a remessa já estava finalizada
    const aud = await um<{ actor_id: string; p: { remessa_finalizada: boolean; cliente_nova: boolean } }>(
      `select actor_id, payload p from public.audit_logs where action='remessa_vincular_consultora' and entity_id=$1`, [nova.partyId]);
    expect(aud.actor_id).toBe(carteira.uid!);
    expect(aud.p).toMatchObject({ remessa_finalizada: true, cliente_nova: true });
    // a maleta nova é montada e conferida pela própria colaboradora
    await ok(carteira, "kit_item_upsert", { _cycle: m.cycle_id, _variant: vA, _qty: 1 });
    await ok(carteira, "kit_conferir", { _cycle: m.cycle_id, _note: null });
    expect((await um<{ status: string }>(`select status::text from public.kit_cycles where id=$1`, [m.cycle_id])).status).toBe("conferida");
  });

  test("colaboradora de carteira: consultora da praça e da carteira dela entra direto pela lista da remessa finalizada", async () => {
    const daPraca = await consultora("c513 da praca", rep.partyId, praca);
    const m = await ok<{ cycle_id: string }>(carteira, "remessa_abrir_maleta_busca", { _remessa: remessa, _consultora: daPraca.partyId });
    expect(m.cycle_id).toBeTruthy();
    expect(await situacao(remessa)).toBe("fechada");
  });

  test("colaboradora de carteira: quem é de outro representante ou de outra praça não aparece nem entra; remessa de outro representante continua fechada para ela", async () => {
    const deOutro = await consultora("c513 de outro rep", outroRep.partyId, null);
    const outraP = await consultora("c513 de outra praca", null, outraPraca);
    expect(await acha(carteira, remessa, "c513 de outro rep")).not.toContain(deOutro.partyId);
    expect(await acha(carteira, remessa, "c513 de outra praca")).not.toContain(outraP.partyId);
    expect((await rpc(carteira, "remessa_vincular_consultora", { _remessa: remessa, _consultora: deOutro.partyId })).erro).toBeTruthy();
    expect((await rpc(carteira, "remessa_vincular_consultora", { _remessa: remessa, _consultora: outraP.partyId })).erro).toBeTruthy();
    const solta = await consultora("c513 solta", null, null);
    expect(await acha(carteira, remessaOutro, "c513 solta")).not.toContain(solta.partyId);
    expect((await rpc(carteira, "remessa_vincular_consultora", { _remessa: remessaOutro, _consultora: solta.partyId })).erro).toContain("carteira");
    expect(await um(`select praca_id, representative_party_id from public.consultant_profiles where party_id=$1`, [solta.partyId]))
      .toMatchObject({ praca_id: null, representative_party_id: null });
  });

  test("colaboradora com a rede toda: cliente nova e consultora de outra praça entram na remessa finalizada", async () => {
    const nova = await consultora("c513 nova rede", null, null);
    const m = await ok<{ cycle_id: string }>(redeToda, "remessa_abrir_maleta_busca", { _remessa: remessa, _consultora: nova.partyId });
    expect(m.cycle_id).toBeTruthy();
    const outraP = await consultora("c513 outra praca rede", null, outraPraca);
    const m2 = await ok<{ cycle_id: string }>(redeToda, "remessa_abrir_maleta_busca", { _remessa: remessaOutro, _consultora: outraP.partyId });
    expect(m2.cycle_id).toBeTruthy();
    expect(await situacao(remessa)).toBe("fechada");
    expect(await situacao(remessaOutro)).toBe("fechada");
  });
});
