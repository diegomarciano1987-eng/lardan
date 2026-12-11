/**
 * 0532 (Diego, 11/12/2026) — banco ISOLADO, dados sintéticos.
 *  - a colaboradora que monta maletas vê o botão (situação) e libera o aplicativo da consultora da carteira dela:
 *    convite com link e mesmo login; fora da carteira ou sem montar maletas, recusa;
 *  - 2ª maleta direta: a mesma consultora fica com duas maletas na MESMA remessa (juntas na lista de individuais).
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, ler, rpc, rpcServico, type Conta } from "./base";

const b = Math.floor(Math.random() * 1e6);
const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const hash = (c: string) => (c + b.toString(16).padStart(8, "0") + Date.now().toString(16).padStart(12, "0")).padEnd(64, "0").slice(0, 64);
let master: Conta, colab: Conta, soVer: Conta, rep: Conta, outroRep: Conta, dentro: string, fora: string, comConta: Conta;

async function consultoraSemConta(nome: string, representante: string | null) {
  const [p] = (await adm.unsafe("insert into parties(kind, display_name, status) values ('pessoa', $1, 'ativo') returning id", [nome])) as { id: string }[];
  await adm.unsafe("insert into party_roles(party_id,role,status) values ($1,'consultora','ativo')", [p!.id]);
  await adm.unsafe("insert into consultant_profiles(party_id,representative_party_id) values ($1,$2)", [p!.id, representante]);
  return p!.id;
}

beforeAll(async () => {
  master = await criarConta({ nome: `m532-${b}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `rep532-${b}`, papeis: ["representante"], comParty: true });
  outroRep = await criarConta({ nome: `orep532-${b}`, papeis: ["representante"], comParty: true });
  colab = await criarConta({ nome: `colab532-${b}`, papeis: [], comParty: true });
  soVer = await criarConta({ nome: `ver532-${b}`, papeis: [], comParty: true });
  comConta = await criarConta({ nome: `conta532-${b}`, papeis: [], comParty: true });
  let i = 0;
  for (const c of [colab, soVer]) {
    await adm.unsafe("insert into party_roles(party_id,role) values ($1,'colaborador')", [c.partyId]);
    await adm.unsafe("insert into consultant_profiles(party_id,representative_party_id) values ($1,$2)", [c.partyId, rep.partyId]);
    expect((await rpcServico("colab_acesso_registrar", { _user_id: c.uid, _party_id: c.partyId, _codigo: String(700000 + b + i++), _actor: master.uid })).erro).toBeNull();
  }
  expect((await rpcServico("colab_modulos_definir", { _user_id: colab.uid, _caps: ["kit.view", "kit.manage", "registry.view"], _financeiro: false, _actor: master.uid })).erro).toBeNull();
  expect((await rpcServico("colab_modulos_definir", { _user_id: soVer.uid, _caps: ["kit.view", "registry.view"], _financeiro: false, _actor: master.uid })).erro).toBeNull();
  dentro = await consultoraSemConta(`dentro532-${b}`, rep.partyId);
  fora = await consultoraSemConta(`fora532-${b}`, outroRep.partyId);
  // consultora da carteira que já tem conta, mas sem o aplicativo liberado
  await adm.unsafe("insert into party_roles(party_id,role,status) values ($1,'consultora','ativo')", [comConta.partyId]);
  await adm.unsafe("insert into consultant_profiles(party_id,representative_party_id) values ($1,$2)", [comConta.partyId, rep.partyId]);
});

describe("0532 colaboradora libera o aplicativo da consultora", () => {
  test("vê a situação e pode liberar só na carteira dela", async () => {
    const s = await rpc<{ pode_liberar: boolean; consultora_ativa: boolean }>(colab, "consultora_acesso_situacao", { _party: dentro });
    expect(s.erro).toBeNull();
    expect(s.dados).toMatchObject({ pode_liberar: true, consultora_ativa: true, conta_email: null });
    expect((await rpc(colab, "consultora_acesso_situacao", { _party: fora })).erro).toContain("Sem permissão");
  });

  test("quem só vê maletas (sem montar) não tem o botão", async () => {
    expect((await rpc(soVer, "consultora_acesso_situacao", { _party: dentro })).erro).toContain("Sem permissão");
    expect((await rpc(soVer, "consultora_acesso_mesmo_login", { _party: comConta.partyId })).erro).toContain("Sem permissão");
  });

  test("gera o convite de consultora, registra o envio e reenvia; outros papéis são recusados", async () => {
    const email = `dentro532-${b}@lardan.test`;
    expect((await rpc(colab, "access_invite_create", { _party: dentro, _email: email, _roles: ["representante"], _token_hash: hash("a") })).erro).toContain("não pode conceder");
    const r = await rpc<{ ok: boolean; id: string; email: string }>(colab, "access_invite_create", { _party: dentro, _email: email, _roles: ["consultora"], _token_hash: hash("a") });
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ ok: true, email });
    expect((await rpc(colab, "access_invite_envio", { _id: r.dados.id, _ok: true, _erro: "" })).erro).toBeNull();
    await adm.unsafe("update access_invites set ultimo_envio_at = now() - interval '5 minutes' where id=$1", [r.dados.id]);
    const re = await rpc<{ email: string; envios: number }>(colab, "access_invite_resend", { _id: r.dados.id, _token_hash: hash("b") });
    expect(re.erro).toBeNull();
    expect(re.dados).toMatchObject({ email, envios: 1 });
    const s = await rpc<{ convite: { status: string } }>(colab, "consultora_acesso_situacao", { _party: dentro });
    expect(s.dados.convite.status).toBe("pendente");
  });

  test("fora da carteira não cria convite", async () => {
    expect((await rpc(colab, "access_invite_create", { _party: fora, _email: `fora532-${b}@lardan.test`, _roles: ["consultora"], _token_hash: hash("c") })).erro).toContain("Sem permissão");
  });

  test("mesmo login: libera na carteira, com registro de quem fez", async () => {
    const r = await rpc<{ ok: boolean; repetido: boolean }>(colab, "consultora_acesso_mesmo_login", { _party: comConta.partyId });
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ ok: true, repetido: false });
    const papeis = (await adm.unsafe("select role::text r from user_roles where user_id=$1", [comConta.uid])) as { r: string }[];
    expect(papeis.map((x) => x.r)).toEqual(["consultora"]);
    const reg = (await adm.unsafe("select count(*)::int n from audit_logs where action='access.consultora.mesmo_login' and entity_id=$1 and actor_id=$2", [comConta.uid, colab.uid])) as { n: number }[];
    expect(reg[0]!.n).toBe(1);
  });

  test("a colaboradora não ganhou permissão de acessos", async () => {
    expect((await rpc(colab, "has_capability", { _user_id: colab.uid, _cap: "access.invite.consultora" })).dados).toBe(false);
  });
});

describe("0532 duas maletas individuais juntas", () => {
  test("a 2ª maleta entra na mesma remessa direta e as duas aparecem na lista de individuais", async () => {
    const deposito = await criarDeposito(`i532-${b}`);
    const m1 = await rpc<{ cycle_id: string; remessa_numero: number }>(master, "maleta_direta_abrir", { _consultora: dentro, _data_acerto: dia(30), _responsavel: master.uid, _deposito: deposito });
    expect(m1.erro).toBeNull();
    expect((await rpc(master, "maleta_direta_abrir_segunda", { _consultora: dentro, _motivo: "abc" })).erro).not.toBeNull();
    const m2 = await rpc<{ cycle_id: string; remessa_numero: number }>(master, "maleta_direta_abrir_segunda", { _consultora: dentro, _motivo: "pegou duas maletas" });
    expect(m2.erro).toBeNull();
    expect(m2.dados.cycle_id).not.toBe(m1.dados.cycle_id);
    const l = await ler<{ cycle_id: string; remessa_numero: number; consultora_party_id: string }>(master, "select * from public.maletas_individuais_buscar($1, 'abertas')", [`dentro532-${b}`]);
    expect(l.erro).toBeNull();
    expect(l.linhas.map((x) => x.cycle_id).sort()).toEqual([m1.dados.cycle_id, m2.dados.cycle_id].sort());
    expect(new Set(l.linhas.map((x) => x.remessa_numero)).size).toBe(1);
    expect(l.linhas.every((x) => x.consultora_party_id === dentro)).toBe(true);
  });
});
