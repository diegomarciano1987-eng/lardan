/**
 * 0477 (Diego, 08/12/2026) — banco ISOLADO, dados sintéticos.
 * 1) Maleta de remessa com representante não é entregue direto pela equipe (caso Marcelo, remessa 957).
 * 2) Remessa finalizada aceita maleta nova e continua finalizada.
 * 3) Remessa criada sem representante recebe o representante depois, com motivo (caso Daniel, remessa 958).
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
async function ok<T>(conta: Conta, fn: string, args: Record<string, unknown>) {
  const r = await rpc<T>(conta, fn, args);
  if (r.erro) throw new Error(`${fn}: ${r.erro}`);
  return r.dados;
}
const acerto = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
let master: Conta, rep: Conta, consultoraLogin: Conta;
let deposito = "", vA = "", praca = "";

async function novaConsultora(representante: string | null = rep.partyId) {
  const c = await criarConta({ nome: `e477-c-${marca()}`, papeis: ["consultora"], comParty: true });
  await adm.unsafe(`insert into public.consultant_profiles (party_id, representative_party_id, praca_id) values ($1,$2,$3)
                    on conflict (party_id) do update set representative_party_id=excluded.representative_party_id, praca_id=excluded.praca_id`,
    [c.partyId, representante, praca]);
  return c;
}
const novaRemessa = async (representante: string | null) =>
  (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca, _representante: representante, _deposito: deposito, _data_acerto: acerto })).id;
async function conferida(remessa: string, c?: Conta) {
  const dona = c ?? (await novaConsultora());
  const id = (await ok<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: dona.partyId })).cycle_id;
  await ok(master, "kit_item_upsert", { _cycle: id, _variant: vA, _qty: 2 });
  await ok(master, "kit_conferir", { _cycle: id, _note: null });
  return { id, dona };
}
const ciclo = (id: string) => um<{ status: string; custodian_party_id: string | null; representante_party_id: string | null }>(
  `select status::text, custodian_party_id, representante_party_id from public.kit_cycles where id=$1`, [id]);
const finalizar = async (remessa: string) => {
  const num = (await um<{ numero: number }>(`select numero from public.remessas where id=$1`, [remessa])).numero;
  const r = await rpc(master, "remessa_finalizar", { _remessa: remessa, _confirmacao: num });
  if (r.erro) throw new Error(r.erro);
  expect((await um<{ status: string }>(`select status from public.remessas where id=$1`, [remessa])).status).toBe("fechada");
};

beforeAll(async () => {
  const b = Math.floor(Math.random() * 1e6);
  master = await criarConta({ nome: `e477-master-${b}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `e477-rep-${b}`, papeis: ["representante"], comParty: true });
  await adm.unsafe(`insert into public.party_roles (party_id, role, status) values ($1,'representante','ativo') on conflict do nothing`, [rep.partyId]);
  consultoraLogin = await criarConta({ nome: `e477-cons-${b}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`e477-${marca()}`);
  vA = await criarVariante(`e477-a-${marca()}`, 10000);
  await porEstoque(vA, deposito, 200);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`E477 ${marca()}`])).linhas[0]!.id;
});

describe("1 · remessa com representante: a equipe não entrega direto", () => {
  let remessa = "";
  beforeAll(async () => { remessa = await novaRemessa(rep.partyId); });

  test("'Confirmar entrega à consultora' é recusado e a maleta não sai do lugar", async () => {
    const { id } = await conferida(remessa);
    const r = await rpc(master, "kit_liberar_consultora", { _cycle: id });
    expect(r.erro).toContain("entregue pelo representante");
    expect(await ciclo(id)).toMatchObject({ status: "conferida", custodian_party_id: null });
    expect(Number((await um<{ c: string }>(`select count(*) c from public.kit_transfers where cycle_id=$1`, [id])).c)).toBe(0);
  });

  test("expedir como 'Entrega direta' também é recusado; 'Via representante' segue", async () => {
    const { id } = await conferida(remessa);
    expect((await rpc(master, "kit_expedir", { _cycle: id, _payload: { rota: "direta" } })).erro).toContain("entregue pelo representante");
    expect((await ciclo(id)).status).toBe("conferida");
    await ok(master, "kit_expedir", { _cycle: id, _payload: { rota: "representante" } });
    expect((await ciclo(id)).status).toBe("transito");
  });

  test("com o representante na rua, a equipe continua sem poder liberar; ele entrega em mãos", async () => {
    const { id, dona } = await conferida(remessa);
    await ok(master, "remessa_expedir_representante", { _remessa: remessa });
    const t = await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 and status='transito'`, [id]);
    await ok(rep, "kit_transfer_confirm", { _transfer: t.id, _payload: {} });
    expect(await ciclo(id)).toMatchObject({ status: "transito", custodian_party_id: rep.partyId });
    expect((await rpc(master, "kit_liberar_consultora", { _cycle: id })).erro).toContain("entregue pelo representante");
    expect(await ciclo(id)).toMatchObject({ status: "transito", custodian_party_id: rep.partyId });
    await ok(rep, "kit_transfer_forward", { _cycle: id, _payload: { note: "Entregue em mãos pelo representante" } });
    const t2 = await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 and status='transito' and to_party_id=$2`, [id, dona.partyId]);
    await ok(dona, "kit_transfer_confirm", { _transfer: t2.id, _payload: {} });
    expect((await ciclo(id)).status).toBe("recebida");
  });

  test("remessa com representante pelos Correios continua liberando pela equipe", async () => {
    const correio = await novaRemessa(rep.partyId);
    await ok(master, "remessa_tipo_envio_definir", { _remessa: correio, _tipo: "correio" });
    const { id } = await conferida(correio);
    await ok(master, "kit_liberar_consultora", { _cycle: id });
    expect((await ciclo(id)).status).toBe("recebida");
  });

  test("remessa sem representante (entrega direta) continua como antes", async () => {
    const direta = await novaRemessa(null);
    const { id } = await conferida(direta, await novaConsultora(null));
    await ok(master, "kit_liberar_consultora", { _cycle: id });
    expect((await ciclo(id)).status).toBe("recebida");
  });
});

describe("2 · remessa finalizada aceita maleta nova", () => {
  test("abre maleta, abertura do representante e 2ª maleta; a remessa continua finalizada", async () => {
    const remessa = await novaRemessa(rep.partyId);
    const { dona } = await conferida(remessa);
    await finalizar(remessa);
    const nova = await novaConsultora();
    const m = await ok<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: nova.partyId });
    expect(m.cycle_id).toBeTruthy();
    expect(await ciclo(m.cycle_id)).toMatchObject({ representante_party_id: rep.partyId });
    const ab = await ok<{ cycle_id: string }>(master, "remessa_abrir_maleta_representante", { _remessa: remessa });
    expect(ab.cycle_id).toBeTruthy();
    const seg = await ok<{ cycle_id: string }>(master, "remessa_abrir_segunda_maleta", { _remessa: remessa, _consultora: dona.partyId, _motivo: "pediu mais peças" });
    expect(seg.cycle_id).toBeTruthy();
    expect((await um<{ status: string }>(`select status from public.remessas where id=$1`, [remessa])).status).toBe("fechada");
    const aud = await um<{ p: { remessa_finalizada: boolean } }>(
      `select payload p from public.audit_logs where action='remessa_abrir_maleta' and entity_id=$1 order by created_at desc limit 1`, [remessa]);
    expect(aud.p.remessa_finalizada).toBe(true);
    // a maleta nova segue o caminho normal
    await ok(master, "kit_item_upsert", { _cycle: m.cycle_id, _variant: vA, _qty: 1 });
    await ok(master, "kit_conferir", { _cycle: m.cycle_id, _note: null });
    expect((await ciclo(m.cycle_id)).status).toBe("conferida");
  });

  test("remessa cancelada continua recusando; consultora não abre maleta", async () => {
    const vazia = await novaRemessa(rep.partyId);
    await ok(master, "remessa_cancelar_vazia", { _remessa: vazia, _motivo: "criada só para o teste" });
    const c = await novaConsultora();
    expect((await rpc(master, "remessa_abrir_maleta", { _remessa: vazia, _consultora: c.partyId })).erro).toContain("cancelada");
    const fechada = await novaRemessa(rep.partyId);
    await conferida(fechada);
    await finalizar(fechada);
    expect((await rpc(consultoraLogin, "remessa_abrir_maleta", { _remessa: fechada, _consultora: c.partyId })).erro).toBeTruthy();
  });
});

describe("3 · remessa sem representante recebe o representante depois", () => {
  test("liga a remessa e as maletas que ainda estão na empresa; as já entregues ficam como estão", async () => {
    const remessa = await novaRemessa(null);
    const a = await conferida(remessa, await novaConsultora(null));
    const b = await conferida(remessa, await novaConsultora(null));
    await ok(master, "kit_liberar_consultora", { _cycle: b.id }); // esta já saiu direto
    await finalizar(remessa);

    expect((await rpc(master, "remessa_representante_definir", { _remessa: remessa, _representante: rep.partyId, _motivo: "x" })).erro).toContain("motivo");
    expect((await rpc(consultoraLogin, "remessa_representante_definir", { _remessa: remessa, _representante: rep.partyId, _motivo: "tentativa" })).erro).toBeTruthy();
    expect((await rpc(null, "remessa_representante_definir", { _remessa: remessa, _representante: rep.partyId, _motivo: "tentativa" })).erro).toBeTruthy();
    expect((await rpc(master, "remessa_representante_definir", { _remessa: remessa, _representante: a.dona.partyId, _motivo: "não é representante" })).erro).toContain("representante");

    const r = await ok<{ maletas: number; ja_entregues: number }>(master, "remessa_representante_definir",
      { _remessa: remessa, _representante: rep.partyId, _motivo: "remessa criada sem o representante da praça" });
    expect(r).toMatchObject({ maletas: 1, ja_entregues: 1 });
    expect((await ciclo(a.id)).representante_party_id).toBe(rep.partyId);
    expect(await ciclo(b.id)).toMatchObject({ representante_party_id: null, status: "recebida" });
    expect(Number((await um<{ c: string }>(`select count(*) c from public.kit_events where cycle_id=$1 and kind='maleta.representante_definido'`, [a.id])).c)).toBe(1);

    // repetir não muda nada; trocar por outro não é feito aqui
    expect(await ok<{ repetida: boolean }>(master, "remessa_representante_definir", { _remessa: remessa, _representante: rep.partyId, _motivo: "clique repetido" })).toMatchObject({ repetida: true });
    const outro = await criarConta({ nome: `e477-rep2-${marca()}`, papeis: ["representante"], comParty: true });
    await adm.unsafe(`insert into public.party_roles (party_id, role, status) values ($1,'representante','ativo') on conflict do nothing`, [outro.partyId]);
    expect((await rpc(master, "remessa_representante_definir", { _remessa: remessa, _representante: outro.partyId, _motivo: "trocar o representante" })).erro).toContain("já tem representante");

    // agora a maleta segue para o representante e aparece para ele entregar
    const e = await ok<{ maletas: number }>(master, "remessa_expedir_representante", { _remessa: remessa });
    expect(e.maletas).toBe(1);
    const t = await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 and status='transito'`, [a.id]);
    await ok(rep, "kit_transfer_confirm", { _transfer: t.id, _payload: {} });
    expect(await ciclo(a.id)).toMatchObject({ status: "transito", custodian_party_id: rep.partyId });
  });

  test("sugestão da Nova remessa olha o papel de representante, não a situação geral da pessoa", async () => {
    await novaConsultora();
    await adm.unsafe(`update public.parties set status='inativo' where id=$1`, [rep.partyId]);
    try {
      const s = (await ler<{ party_id: string }>(master, `select party_id from public.remessa_rep_sugerido($1)`, [praca])).linhas;
      expect(s.map((x) => x.party_id)).toContain(rep.partyId);
    } finally { await adm.unsafe(`update public.parties set status='ativo' where id=$1`, [rep.partyId]); }
  });
});
