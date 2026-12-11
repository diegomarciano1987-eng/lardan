/**
 * 0529 (Diego, 11/12/2026) — o representante entregou a maleta certa em mãos, mas marcou a maleta errada no app e a
 * consultora aceitou. Só o Master troca: tira a errada (volta para o representante), põe a certa e mantém o aceite.
 * Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, porEstoque, ler, rpc, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const base = 520000 + Math.floor(Math.random() * 90000);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, colab: Conta, rep: Conta, rep2: Conta, ana: Conta, bia: Conta, carla: Conta, dora: Conta, eva: Conta, fabi: Conta;
let deposito = "", vA = "", vB = "", praca = "", remessa = "", remOutro = "";
let mErrada = "", mCerta = "", mCarla = "", mDora = "", mOutroRep = "", mEva = "", mFabi = "";

async function ok<T>(conta: Conta, fn: string, args: Record<string, unknown>) {
  const r = await rpc<T>(conta, fn, args);
  if (r.erro) throw new Error(`${fn}: ${r.erro}`);
  return r.dados;
}
async function montar(c: Conta, rem: string, variante: string, qtd: number) {
  const id = (await ok<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: rem, _consultora: c.partyId })).cycle_id;
  await ok(master, "kit_item_upsert", { _cycle: id, _variant: variante, _qty: qtd });
  await ok(master, "kit_conferir", { _cycle: id, _note: null });
  return id;
}
const transitoPara = async (cycle: string, para: string) =>
  um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 and status='transito' and to_party_id=$2 order by seq desc limit 1`, [cycle, para]);
const ciclo = (id: string) => um<{ consultora_party_id: string | null; status: string; custodian_party_id: string | null }>(
  `select consultora_party_id, status::text, custodian_party_id from public.kit_cycles where id=$1`, [id]);
const entregarEAceitar = async (m: string, c: Conta, variante: string, qtd: number) => {
  await ok(rep, "kit_transfer_forward", { _cycle: m, _payload: { note: "Entregue em mãos" } });
  await ok(c, "kit_transfer_confirm", { _transfer: (await transitoPara(m, c.partyId!)).id, _payload: {} });
  await ok(c, "kit_aceitar", { _cycle: m, _itens: [{ variant_id: variante, qty_accepted: qtd, qty_divergent: 0 }], _idempotency_key: `tc529-${m}` });
};
type Previa = { pode: boolean; bloqueio: string | null; passos: string[]; aceita: boolean; certa: { maleta: string; em_nome_de: string | null } };

beforeAll(async () => {
  master = await criarConta({ nome: `tc529-master-${base}`, papeis: ["master"], comParty: true });
  colab = await criarConta({ nome: `tc529-equipe-${base}`, papeis: ["montagem"], comParty: true });
  rep = await criarConta({ nome: `tc529-rep-${base}`, papeis: ["representante"], comParty: true });
  rep2 = await criarConta({ nome: `tc529-rep2-${base}`, papeis: ["representante"], comParty: true });
  [ana, bia, carla, dora, eva, fabi] = await Promise.all(["ana", "bia", "carla", "dora", "eva", "fabi"].map((n) =>
    criarConta({ nome: `tc529-${n}-${base}`, papeis: ["consultora"], comParty: true })));
  deposito = await criarDeposito(`tc529-${marca}`);
  vA = await criarVariante(`tc529-a-${marca}`, 10000);
  vB = await criarVariante(`tc529-b-${marca}`, 25000);
  await porEstoque(vA, deposito, 80);
  await porEstoque(vB, deposito, 80);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`TC529 ${marca}`])).linhas[0]!.id;
  for (const c of [ana, bia, carla, dora, eva, fabi]) {
    await adm.unsafe(`insert into public.consultant_profiles (party_id, representative_party_id, praca_id) values ($1,$2,$3)
                      on conflict (party_id) do update set representative_party_id=excluded.representative_party_id, praca_id=excluded.praca_id`,
      [c.partyId, rep.partyId, praca]);
  }
  const acerto = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  remessa = (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca, _representante: rep.partyId, _deposito: deposito, _data_acerto: acerto })).id;
  // a Ana recebeu em mãos a maleta de 3 peças B (R$ 750), mas no sistema ficou com a de 2 peças A (R$ 200)
  mErrada = await montar(ana, remessa, vA, 2);
  mCerta = await montar(bia, remessa, vB, 3);
  mCarla = await montar(carla, remessa, vA, 2);
  mDora = await montar(dora, remessa, vA, 2);
  mEva = await montar(eva, remessa, vA, 2);
  mFabi = await montar(fabi, remessa, vB, 2);
  await ok(master, "remessa_expedir_representante", { _remessa: remessa });
  for (const m of [mErrada, mCerta, mCarla, mDora, mEva, mFabi]) {
    await ok(rep, "kit_transfer_confirm", { _transfer: (await transitoPara(m, rep.partyId!)).id, _payload: {} });
  }
  // a maleta certa ainda está "de abertura" com o representante (sem consultora)
  await ok(master, "remessa_maleta_transferir", { _cycle: mCerta, _consultora: null, _motivo: "vira abertura para o teste" }).catch(async () => {
    await adm.unsafe(`update public.kit_cycles set consultora_party_id=null where id=$1`, [mCerta]);
  });
  await entregarEAceitar(mErrada, ana, vA, 2);
  // maleta de outro representante
  remOutro = (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca, _representante: rep2.partyId, _deposito: deposito, _data_acerto: acerto })).id;
  await adm.unsafe(`insert into public.consultant_profiles (party_id, representative_party_id, praca_id) values ($1,$2,$3)
    on conflict (party_id) do update set representative_party_id=excluded.representative_party_id`, [bia.partyId, rep2.partyId, praca]);
  mOutroRep = await montar(bia, remOutro, vA, 2);
  await ok(master, "remessa_expedir_representante", { _remessa: remOutro });
});

describe("0529 — troca corretiva de maleta entregue por engano", () => {
  test("cenário: a Ana aceitou a maleta errada e a certa está sem consultora com o representante", async () => {
    expect(await ciclo(mErrada)).toMatchObject({ consultora_party_id: ana.partyId!, status: "operacao" });
    expect(await ciclo(mCerta)).toMatchObject({ consultora_party_id: null, status: "transito", custodian_party_id: rep.partyId! });
  });

  test("só o Master: equipe, representante e consultora não veem as opções nem trocam", async () => {
    for (const c of [colab, rep, ana]) {
      expect((await rpc(c, "maleta_troca_corretiva_opcoes", { _errada: mErrada })).erro ?? "").toMatch(/Master/);
      expect((await rpc(c, "maleta_troca_corretiva_previa", { _errada: mErrada, _certa: mCerta })).erro ?? "").toMatch(/Master/);
      expect((await rpc(c, "maleta_troca_corretiva", { _errada: mErrada, _certa: mCerta, _motivo: "tentativa sem permissão" })).erro ?? "").toMatch(/Master/);
    }
    expect((await rpc(master, "maleta_troca_corretiva_nucleo", { _errada: mErrada, _certa: mCerta, _motivo: "direto no núcleo", _aplicar: true })).erro).not.toBeNull();
  });

  test("opções: só maletas do mesmo representante, fora da empresa e sem aceite", async () => {
    const o = await ok<{ pode_abrir: boolean; aceita: boolean; opcoes: { cycle_id: string }[] }>(master, "maleta_troca_corretiva_opcoes", { _errada: mErrada });
    expect(o).toMatchObject({ pode_abrir: true, aceita: true });
    const ids = o.opcoes.map((x) => x.cycle_id);
    expect(ids).toContain(mCerta);
    expect(ids).toContain(mCarla);
    expect(ids).not.toContain(mErrada);
    expect(ids).not.toContain(mOutroRep);
  });

  test("prévia explica a troca; maleta de outro representante é recusada", async () => {
    const p = await ok<Previa>(master, "maleta_troca_corretiva_previa", { _errada: mErrada, _certa: mCerta });
    expect(p).toMatchObject({ pode: true, bloqueio: null, aceita: true });
    expect(p.passos.join(" ")).toContain("não precisa aceitar de novo");
    const fora = await ok<Previa>(master, "maleta_troca_corretiva_previa", { _errada: mErrada, _certa: mOutroRep });
    expect(fora.pode).toBe(false);
    expect(fora.bloqueio).toContain("mesmo representante");
  });

  test("motivo curto não troca e nada muda", async () => {
    expect((await rpc(master, "maleta_troca_corretiva", { _errada: mErrada, _certa: mCerta, _motivo: "errou" })).erro ?? "").toMatch(/mínimo 10/);
    expect((await ciclo(mErrada)).status).toBe("operacao");
  });

  test("troca: a errada volta para o representante sem consultora e a certa fica aceita em nome da Ana", async () => {
    const r = await ok<{ aceite_herdado: boolean; situacao_certa: string; errada: string; certa: string }>(master, "maleta_troca_corretiva",
      { _errada: mErrada, _certa: mCerta, _motivo: "Marcelo marcou a maleta errada no app na entrega" });
    expect(r).toMatchObject({ aceite_herdado: true, situacao_certa: "operacao" });
    expect(await ciclo(mErrada)).toMatchObject({ consultora_party_id: null, status: "transito", custodian_party_id: rep.partyId! });
    expect(await ciclo(mCerta)).toMatchObject({ consultora_party_id: ana.partyId!, status: "operacao", custodian_party_id: ana.partyId! });
    // aceite: saiu da errada, existe na certa (integral, registrado pelo Master)
    expect((await um<{ n: number }>(`select count(*)::int n from public.kit_acceptances where cycle_id=$1`, [mErrada])).n).toBe(0);
    const ac = await um<{ party_id: string; adm: boolean; qa: number }>(`select a.party_id, (a.context->>'administrativo')::boolean adm,
      (select sum(qty_accepted)::int from public.kit_acceptance_items where acceptance_id=a.id) qa from public.kit_acceptances a where a.cycle_id=$1`, [mCerta]);
    expect(ac).toMatchObject({ party_id: ana.partyId!, adm: true, qa: 3 });
    // saldos: a errada sem peça aceita nem publicada; a certa com as 3 peças disponíveis para a Ana
    const be = await um<{ ac: number; pub: number }>(`select coalesce(sum(qty_accepted),0)::int ac, count(*) filter (where is_published)::int pub from public.kit_balances where cycle_id=$1`, [mErrada]);
    expect(be).toMatchObject({ ac: 0, pub: 0 });
    const bc = await um<{ ac: number; disp: number }>(`select coalesce(sum(qty_accepted),0)::int ac, coalesce(sum(qty_available),0)::int disp from public.kit_balances where cycle_id=$1`, [mCerta]);
    expect(bc).toMatchObject({ ac: 3, disp: 3 });
  });

  test("fica tudo no histórico: evento nas duas maletas, cópia do aceite e auditoria", async () => {
    const ev = await um<{ n: number }>(`select count(*)::int n from public.kit_events where kind='maleta.troca_corretiva' and cycle_id in ($1,$2)`, [mErrada, mCerta]);
    expect(ev.n).toBe(2);
    const copia = await um<{ aceite_desfeito: boolean; tem: boolean; motivo: string }>(`select aceite_desfeito, (copia->'aceites') is not null tem, motivo
      from public.maleta_movimentos_desfeitos where cycle_id=$1 order by desfeito_em desc limit 1`, [mErrada]);
    expect(copia).toMatchObject({ aceite_desfeito: true, tem: true });
    expect(copia.motivo).toContain("Marcelo marcou");
    const aud = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='maleta.troca_corretiva' and entity_id=$1 and actor_id=$2`, [mErrada, master.uid]);
    expect(aud.n).toBe(1);
  });

  test("a maleta que voltou segue o fluxo normal: o representante entrega para outra consultora e ela aceita", async () => {
    const gabi = await criarConta({ nome: `tc529-gabi-${base}`, papeis: ["consultora"], comParty: true });
    await adm.unsafe(`insert into public.consultant_profiles (party_id, representative_party_id, praca_id) values ($1,$2,$3)
      on conflict (party_id) do update set representative_party_id=excluded.representative_party_id, praca_id=excluded.praca_id`, [gabi.partyId, rep.partyId, praca]);
    await ok(rep, "rep_maleta_trocar_destino", { _rep: rep.partyId, _cycle: mErrada, _consultora: gabi.partyId, _lead: null });
    await ok(gabi, "kit_transfer_confirm", { _transfer: (await transitoPara(mErrada, gabi.partyId!)).id, _payload: {} });
    await ok(gabi, "kit_aceitar", { _cycle: mErrada, _itens: [{ variant_id: vA, qty_accepted: 2, qty_divergent: 0 }], _idempotency_key: `tc529-g-${mErrada}` });
    expect(await ciclo(mErrada)).toMatchObject({ consultora_party_id: gabi.partyId!, status: "operacao" });
  });

  test("repetir a mesma troca é recusado (a errada já não está com ela)", async () => {
    const r = await rpc(master, "maleta_troca_corretiva", { _errada: mErrada, _certa: mCerta, _motivo: "tentando repetir a mesma troca" });
    expect(r.erro).not.toBeNull();
  });

  test("com peça vendida na maleta errada, nem o Master troca (o caminho é o acerto)", async () => {
    await entregarEAceitar(mDora, dora, vA, 2);
    await adm.unsafe(`update public.kit_balances set qty_sold=1 where cycle_id=$1`, [mDora]);
    const p = await ok<Previa>(master, "maleta_troca_corretiva_previa", { _errada: mDora, _certa: mCarla });
    expect(p.pode).toBe(false);
    expect(p.bloqueio).toContain("vendida");
    expect((await rpc(master, "maleta_troca_corretiva", { _errada: mDora, _certa: mCarla, _motivo: "tentando com peça vendida" })).erro ?? "").toMatch(/vendida/);
    expect(await ciclo(mDora)).toMatchObject({ consultora_party_id: dora.partyId!, status: "operacao" });
  });

  test("a maleta certa estava em nome de outra consultora (sem aceite): sai do nome dela e vai para quem recebeu", async () => {
    await entregarEAceitar(mEva, eva, vA, 2);
    const p = await ok<Previa>(master, "maleta_troca_corretiva_previa", { _errada: mEva, _certa: mFabi });
    expect(p.pode).toBe(true);
    expect(p.certa.em_nome_de).toContain(`tc529-fabi-${base}`);
    await ok(master, "maleta_troca_corretiva", { _errada: mEva, _certa: mFabi, _motivo: "Eva está com a maleta que era da Fabi" });
    expect(await ciclo(mFabi)).toMatchObject({ consultora_party_id: eva.partyId!, status: "operacao" });
    expect(await ciclo(mEva)).toMatchObject({ consultora_party_id: null, status: "transito", custodian_party_id: rep.partyId! });
  });
});
