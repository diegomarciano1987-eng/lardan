/**
 * 0499 (Diego, 10/12/2026) — Banco ISOLADO, dados sintéticos.
 *  1) Acerto: a peça é reconhecida pelo código de barras com zeros na frente, com o "U" de unidade (só fora de anel),
 *     pela referência da etiqueta e, no anel, pelo código-base sem o aro. Código fora da lista diz onde a peça está.
 *  2) Maleta pronta troca de remessa/praça E de consultora numa operação só; a carteira da consultora anterior não vai junto.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";
import { acharPecas, explicarCodigoFora, normalizarCodigo, type CodigoFora, type CodigosPeca } from "../../src/lib/bip-acerto";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const base = 800000 + Math.floor(Math.random() * 90000);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const num = () => String(10000000 + Math.floor(Math.random() * 80000000));
let master: Conta, rep1: Conta, rep2: Conta, joice: Conta, ana: Conta, bia: Conta, solta: Conta, dora: Conta, carla: Conta;
let deposito = "", praca1 = "", praca2 = "", rem1 = "", rem2 = "";
let vPeca = "", vAnel = "", vOutra = "", bPeca = "", bAnelBase = "", refPeca = "";
let mJoice = "", mBia = "", mDora = "", mCarla = "";

async function ok<T>(conta: Conta, fn: string, args: Record<string, unknown>) {
  const r = await rpc<T>(conta, fn, args);
  if (r.erro) throw new Error(`${fn}: ${r.erro}`);
  return r.dados;
}
async function montar(remessa: string, c: Conta, itens: string[]) {
  const id = (await ok<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: c.partyId })).cycle_id;
  for (const v of itens) await ok(master, "kit_item_upsert", { _cycle: id, _variant: v, _qty: 1 });
  await ok(master, "kit_conferir", { _cycle: id, _note: null });
  return id;
}
const ciclo = (id: string) => um<{ remessa_id: string; consultora_party_id: string | null; representante_party_id: string | null; abertura_numero: number | null }>(
  `select remessa_id, consultora_party_id, representante_party_id, abertura_numero from public.kit_cycles where id=$1`, [id]);
const perfil = (party: string) => um<{ praca_id: string | null; representative_party_id: string | null }>(
  `select praca_id, representative_party_id from public.consultant_profiles where party_id=$1`, [party]);

beforeAll(async () => {
  master = await criarConta({ nome: `b99-master-${base}`, papeis: ["master"], comParty: true });
  rep1 = await criarConta({ nome: `b99-rep1-${base}`, papeis: ["representante"], comParty: true });
  rep2 = await criarConta({ nome: `b99-rep2-${base}`, papeis: ["representante"], comParty: true });
  [joice, ana, bia, solta, dora, carla] = await Promise.all(["joice", "ana", "bia", "solta", "dora", "carla"].map((n) =>
    criarConta({ nome: `b99-${n}-${base}`, papeis: ["consultora"], comParty: true }))) as [Conta, Conta, Conta, Conta, Conta, Conta];
  deposito = await criarDeposito(`b99-${marca}`);
  vPeca = await criarVariante(`b99-p-${marca}`, 10000);
  vAnel = await criarVariante(`b99-an-${marca}`, 10000);
  vOutra = await criarVariante(`b99-o-${marca}`, 10000);
  for (const v of [vPeca, vAnel, vOutra]) await porEstoque(v, deposito, 50);
  bPeca = num(); bAnelBase = num(); refPeca = `LGRP${Math.floor(Math.random() * 9000) + 1000}`;
  await adm.unsafe(`update public.product_variants set barcode=$2 where id=$1`, [vPeca, bPeca]);
  await adm.unsafe(`update public.products set reference_code=$2 where id=(select product_id from public.product_variants where id=$1)`, [vPeca, refPeca]);
  // anel: produto com nome de anel, variante-base sem aro e a variante do aro 17 (código = base + aro)
  await adm.unsafe(`update public.products set name=$2 where id=(select product_id from public.product_variants where id=$1)`, [vAnel, `AN DOU TESTE ${marca}`]);
  await adm.unsafe(`update public.product_variants set barcode=$2, size='17', label='Aro 17' where id=$1`, [vAnel, `${bAnelBase}17`]);
  await adm.unsafe(`insert into public.product_variants (product_id, sku, label, price_cents, is_active, barcode)
                    select product_id, $2, 'Base', 10000, true, $3 from public.product_variants where id=$1`, [vAnel, `b99-base-${marca}`, bAnelBase]);

  praca1 = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`B99A ${marca}`])).linhas[0]!.id;
  praca2 = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`B99B ${marca}`])).linhas[0]!.id;
  const por = async (c: Conta, r: Conta | null, p: string | null) => adm.unsafe(
    `insert into public.consultant_profiles (party_id, representative_party_id, praca_id) values ($1,$2,$3)
     on conflict (party_id) do update set representative_party_id=excluded.representative_party_id, praca_id=excluded.praca_id`, [c.partyId, r?.partyId ?? null, p]);
  for (const c of [joice, bia, dora, carla]) await por(c, rep1, praca1);
  await por(ana, rep2, praca2);
  await por(solta, null, null);
  const acerto = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  rem1 = (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca1, _representante: rep1.partyId, _deposito: deposito, _data_acerto: acerto })).id;
  rem2 = (await ok<{ id: string }>(master, "remessa_criar", { _praca: praca2, _representante: rep2.partyId, _deposito: deposito, _data_acerto: acerto })).id;
  mJoice = await montar(rem1, joice, [vPeca, vAnel]);
  mBia = await montar(rem1, bia, [vOutra]);
  mDora = await montar(rem1, dora, [vOutra]);
  mCarla = await montar(rem1, carla, [vOutra]);
});

describe("0499 · leitura da peça no acerto", () => {
  let codigos: CodigosPeca[] = [];
  test("o banco devolve os códigos de cada peça da maleta", async () => {
    codigos = await ok<CodigosPeca[]>(master, "acerto_codigos", { _cycle: mJoice });
    expect(codigos.map((c) => c.variant_id).sort()).toEqual([vPeca, vAnel].sort());
    expect(codigos.find((c) => c.variant_id === vAnel)!.anel).toBe(true);
    expect(codigos.find((c) => c.variant_id === vPeca)!.anel).toBe(false);
  });
  test("código de barras com zeros na frente e com o U de unidade acha a peça", () => {
    expect(acharPecas(bPeca, codigos)).toEqual([vPeca]);
    expect(acharPecas(`0${bPeca}`, codigos)).toEqual([vPeca]);
    expect(acharPecas(`${bPeca}U`, codigos)).toEqual([vPeca]);
    expect(acharPecas(` ${bPeca}u `, codigos)).toEqual([vPeca]);
  });
  test("referência da etiqueta acha a peça, com ou sem o U", () => {
    expect(acharPecas(refPeca, codigos)).toEqual([vPeca]);
    expect(acharPecas(refPeca.toLowerCase(), codigos)).toEqual([vPeca]);
    expect(acharPecas(`${refPeca}U`, codigos)).toEqual([vPeca]);
  });
  test("anel: código com o aro e código-base sem o aro acham o anel; o U não vale para anel", () => {
    expect(acharPecas(`${bAnelBase}17`, codigos)).toEqual([vAnel]);
    expect(acharPecas(bAnelBase, codigos)).toEqual([vAnel]);
    expect(acharPecas(`${bAnelBase}17U`, codigos)).toEqual([]);
    expect(acharPecas(`${bAnelBase}U`, codigos)).toEqual([]);
  });
  test("normalização igual à do banco", async () => {
    for (const [c, semU] of [["08358u", true], [" lgrp0055U ", false], ["LGRP0055U", true], ["000", false]] as const) {
      const b = await um<{ r: string }>(`select public.codigo_leitura_norm($1, $2) r`, [c, semU]);
      expect(normalizarCodigo(c, semU)).toBe(b.r);
    }
  });
  test("código fora da lista: diz que peça é e em que maleta da remessa ela está", async () => {
    const sku = (await um<{ sku: string }>(`select sku from public.product_variants where id=$1`, [vOutra])).sku;
    const r = await ok<CodigoFora>(master, "acerto_codigo_fora", { _cycle: mJoice, _code: sku });
    expect(r.pecas.map((p) => p.variant_id)).toEqual([vOutra]);
    expect(r.onde.length).toBe(3);
    expect(explicarCodigoFora(sku, r)).toContain("não está na lista desta maleta");
    const nada = await ok<CodigoFora>(master, "acerto_codigo_fora", { _cycle: mJoice, _code: "ZZZ-NAO-EXISTE" });
    expect(nada.pecas).toEqual([]);
    expect(explicarCodigoFora("ZZZ", nada)).toContain("não existe nenhuma peça");
  });
  test("consultora de outra maleta não lê os códigos", async () => {
    expect((await rpc(bia, "acerto_codigos", { _cycle: mJoice })).erro).toContain("Sem acesso");
    expect((await rpc(bia, "acerto_codigo_fora", { _cycle: mJoice, _code: bPeca })).erro).toContain("Sem acesso");
  });
});

describe("0499 · transferir maleta pronta para outra remessa, praça e consultora", () => {
  test("troca remessa e consultora de uma vez; a carteira da anterior não vai junto", async () => {
    const r = await ok<{ remessa: number; consultora_nova: string; mudou_remessa: boolean; representante_nome: string }>(
      master, "remessa_maleta_transferir_destino", { _cycle: mJoice, _remessa: rem2, _consultora: ana.partyId, _motivo: "Trocar de praça e consultora" });
    expect(r.mudou_remessa).toBe(true);
    const c = await ciclo(mJoice);
    expect(c.remessa_id).toBe(rem2);
    expect(c.consultora_party_id).toBe(ana.partyId);
    expect(c.representante_party_id).toBe(rep2.partyId);
    const pj = await perfil(joice.partyId!);
    expect(pj.praca_id).toBe(praca1);
    expect(pj.representative_party_id).toBe(rep1.partyId);
    const a = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='maleta.transferida_destino' and entity_id=$1`, [mJoice]);
    expect(a.n).toBe(1);
  });
  test("remessa de destino finalizada recebe maleta conferida, como abertura do representante", async () => {
    await adm.unsafe(`update public.remessas set status='fechada' where id=$1`, [rem2]);
    await ok(master, "remessa_maleta_transferir_destino", { _cycle: mBia, _remessa: rem2, _consultora: null, _motivo: "Fica como abertura na outra praça" });
    const c = await ciclo(mBia);
    expect(c.remessa_id).toBe(rem2);
    expect(c.consultora_party_id).toBeNull();
    expect(c.representante_party_id).toBe(rep2.partyId);
    expect(c.abertura_numero).toBeGreaterThan(0);
    expect((await perfil(bia.partyId!)).praca_id).toBe(praca1);
  });
  test("mesma remessa: consultora sem praça entra na praça e recebe a maleta", async () => {
    await ok(master, "remessa_maleta_transferir_destino", { _cycle: mDora, _remessa: null, _consultora: solta.partyId, _motivo: "Consultora nova, sem praça" });
    expect((await ciclo(mDora)).consultora_party_id).toBe(solta.partyId);
    expect((await perfil(solta.partyId!)).praca_id).toBe(praca1);
  });
  test("consultora de outra praça escolhida pela equipe sem carteira restrita passa para a praça da remessa, com registro", async () => {
    await ok(master, "remessa_maleta_transferir_destino", { _cycle: mCarla, _remessa: null, _consultora: ana.partyId, _motivo: "Procurar em outra praça" });
    expect((await ciclo(mCarla)).consultora_party_id).toBe(ana.partyId);
    expect((await perfil(ana.partyId!)).praca_id).toBe(praca1);
    const a = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='remessa_vincular_consultora' and entity_id=$1`, [ana.partyId]);
    expect(a.n).toBe(1);
    expect((await perfil(carla.partyId!)).praca_id).toBe(praca1);
  });
  test("sem motivo, sem permissão e sem mudança são recusados", async () => {
    expect((await rpc(master, "remessa_maleta_transferir_destino", { _cycle: mCarla, _remessa: rem2, _consultora: null, _motivo: "x" })).erro).toContain("motivo");
    expect((await rpc(carla, "remessa_maleta_transferir_destino", { _cycle: mCarla, _remessa: rem2, _consultora: null, _motivo: "Quero trocar" })).erro).toContain("Sem permissão");
    expect((await rpc(master, "remessa_maleta_transferir_destino", { _cycle: mCarla, _remessa: null, _consultora: ana.partyId, _motivo: "Nada muda aqui" })).erro).toContain("Nada para transferir");
  });
});
