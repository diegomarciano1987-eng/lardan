/**
 * 0531 (Diego/Daniel, 11/12/2026) — banco ISOLADO, dados sintéticos.
 *  - colaboradora que também é consultora: o Master libera o aplicativo no MESMO login (sem convite, sem outro e-mail);
 *  - quem não pode conceder acesso não libera; quem não é consultora ativa ou não tem conta é recusada;
 *  - o login por código continua valendo depois de liberado;
 *  - histórico de acertos por maleta: a equipe vê as maletas da consultora; outra consultora não vê.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, rpc, rpcServico, type Conta } from "./base";

const b = Math.floor(Math.random() * 1e6);
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let master: Conta, colab: Conta, semConta: Conta, outra: Conta;
const papeis = async (uid: string) =>
  ((await adm.unsafe("select role::text r from user_roles where user_id=$1 order by 1", [uid])) as { r: string }[]).map((x) => x.r);

beforeAll(async () => {
  master = await criarConta({ nome: `m531-${b}`, papeis: ["master"], comParty: true });
  colab = await criarConta({ nome: `colab531-${b}`, papeis: [], comParty: true });
  semConta = await criarConta({ nome: `sem531-${b}`, papeis: [], comParty: true });
  outra = await criarConta({ nome: `outra531-${b}`, papeis: ["consultora"], comParty: true });
  await adm.unsafe("insert into party_roles(party_id,role) values ($1,'colaborador')", [colab.partyId]);
  await adm.unsafe("update parties set status='ativo' where id = any($1::uuid[])", [[colab.partyId, semConta.partyId]]);
  expect((await rpcServico("colab_acesso_registrar", { _user_id: colab.uid, _party_id: colab.partyId, _codigo: String(800000 + b), _actor: master.uid })).erro).toBeNull();
});

describe("0531 aplicativo da consultora no mesmo login da colaboradora", () => {
  test("sem o papel de consultora no cadastro, recusa", async () => {
    expect((await rpc(master, "consultora_acesso_mesmo_login", { _party: colab.partyId })).erro).toContain("consultora ativa");
  });

  test("Master libera: a mesma conta ganha o aplicativo, com registro de quem fez", async () => {
    await adm.unsafe("insert into party_roles(party_id,role,status) values ($1,'consultora','ativo')", [colab.partyId]);
    const antes = await rpc<{ conta_consultora: boolean; conta_colab: boolean }>(master, "consultora_acesso_situacao", { _party: colab.partyId });
    expect(antes.dados).toMatchObject({ conta_consultora: false, conta_colab: true, pode_liberar: true });
    const r = await rpc<{ ok: boolean; repetido: boolean; colab: boolean }>(master, "consultora_acesso_mesmo_login", { _party: colab.partyId });
    expect(r.erro).toBeNull();
    expect(r.dados).toEqual({ ok: true, repetido: false, colab: true });
    expect(await papeis(colab.uid!)).toEqual(["consultora"]);
    expect((await rpc<{ conta_consultora: boolean }>(master, "consultora_acesso_situacao", { _party: colab.partyId })).dados.conta_consultora).toBe(true);
    const reg = await um<{ n: number }>("select count(*)::int n from audit_logs where action='access.consultora.mesmo_login' and entity_id=$1 and actor_id=$2", [colab.uid, master.uid]);
    expect(reg.n).toBe(1);
    // clicar de novo não duplica nada
    expect((await rpc<{ repetido: boolean }>(master, "consultora_acesso_mesmo_login", { _party: colab.partyId })).dados.repetido).toBe(true);
    expect(await papeis(colab.uid!)).toEqual(["consultora"]);
  });

  test("o código de acesso da colaboradora continua entrando depois de liberado", async () => {
    const u = await rpcServico<string>("colab_login_reservar", { _codigo: String(800000 + b) });
    expect(u.erro).toBeNull();
    expect(u.dados).toBe(colab.uid);
  });

  test("consultora e colaboradora não liberam acesso de ninguém", async () => {
    expect((await rpc(outra, "consultora_acesso_mesmo_login", { _party: colab.partyId })).erro).toContain("Sem permissão");
    expect((await rpc(colab, "consultora_acesso_mesmo_login", { _party: outra.partyId })).erro).toContain("Sem permissão");
  });

  test("cadastro sem conta pede o convite; cadastro bloqueado é recusado", async () => {
    const pessoa = await um<{ id: string }>("insert into parties(kind, display_name, status) values ('pessoa', $1, 'ativo') returning id", [`sozinha531-${b}`]);
    await adm.unsafe("insert into party_roles(party_id,role,status) values ($1,'consultora','ativo')", [pessoa.id]);
    expect((await rpc(master, "consultora_acesso_mesmo_login", { _party: pessoa.id })).erro).toContain("gere o convite");
    await adm.unsafe("update parties set status='bloqueado' where id=$1", [pessoa.id]);
    expect((await rpc(master, "consultora_acesso_mesmo_login", { _party: pessoa.id })).erro).toContain("bloqueado");
  });
});

describe("0531 histórico de acertos por maleta", () => {
  test("equipe vê a maleta da consultora no histórico; outra consultora não tem acesso", async () => {
    const deposito = await criarDeposito(`h531-${b}`);
    await adm.unsafe("insert into consultant_profiles(party_id) values ($1) on conflict do nothing", [colab.partyId]);
    const m = await rpc<{ cycle_id: string }>(master, "maleta_direta_abrir", { _consultora: colab.partyId, _data_acerto: dia(30), _responsavel: master.uid, _deposito: deposito });
    expect(m.erro).toBeNull();
    const h = await rpc<{ cycle_id: string; situacao: string; tem_acerto: boolean; acerto_em: string }[]>(master, "consultora_acertos_historico", { _party: colab.partyId });
    expect(h.erro).toBeNull();
    expect(h.dados.map((x) => x.cycle_id)).toEqual([m.dados.cycle_id]);
    expect(h.dados[0]).toMatchObject({ situacao: "sem_acerto", tem_acerto: false, acerto_em: dia(30) });
    expect((await rpc(outra, "consultora_acertos_historico", { _party: colab.partyId })).erro).toContain("Sem acesso");
  });
});
