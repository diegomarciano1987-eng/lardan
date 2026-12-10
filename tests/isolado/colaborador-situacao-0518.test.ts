/**
 * 0518 (Diego, 10/12/2026) — banco ISOLADO, dados sintéticos.
 * Master desativa e reativa uma colaboradora: cadastro, papel e código de acesso mudam juntos.
 * Colaboradora não desativa ninguém; ninguém desativa o próprio cadastro; bloqueada não volta por aqui.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, rpcServico, type Conta } from "./base";

const b = Math.floor(Math.random() * 1e6);
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let master: Conta, colab: Conta;

const estado = (party: string) =>
  um<{ status: string; is_active: boolean; papel: string; acesso: boolean }>(
    `select p.status::text, p.is_active,
            (select r.status::text from party_roles r where r.party_id=p.id and r.role='colaborador') papel,
            (select c.ativo from colab_acessos c where c.party_id=p.id) acesso
       from parties p where p.id=$1`, [party]);

beforeAll(async () => {
  master = await criarConta({ nome: `master-sit-${b}`, papeis: ["master"], comParty: true });
  colab = await criarConta({ nome: `colab-sit-${b}`, papeis: [], comParty: true });
  await adm.unsafe("insert into party_roles(party_id,role) values ($1,'colaborador')", [colab.partyId]);
  expect((await rpcServico("colab_acesso_registrar", { _user_id: colab.uid, _party_id: colab.partyId, _codigo: String(700000 + b), _actor: master.uid })).erro).toBeNull();
});

describe("0518 ativar e desativar colaboradora", () => {
  test("Master desativa: cadastro inativo, papel inativo e código de acesso desligado", async () => {
    expect((await rpc(master, "colaborador_situacao_definir", { _party: colab.partyId, _ativo: false })).erro).toBeNull();
    expect(await estado(colab.partyId!)).toEqual({ status: "inativo", is_active: false, papel: "inativo", acesso: false });
  });

  test("Master reativa: tudo volta a ativo e fica o registro de quem fez", async () => {
    expect((await rpc(master, "colaborador_situacao_definir", { _party: colab.partyId, _ativo: true })).erro).toBeNull();
    expect(await estado(colab.partyId!)).toEqual({ status: "ativo", is_active: true, papel: "ativo", acesso: true });
    const reg = await um<{ n: number }>(
      "select count(*)::int n from audit_logs where entity_id=$1 and actor_id=$2 and action in ('colaborador.ativado','colaborador.desativado')",
      [colab.partyId, master.uid]);
    expect(reg.n).toBe(2);
  });

  test("colaboradora não desativa ninguém", async () => {
    const r = await rpc(colab, "colaborador_situacao_definir", { _party: master.partyId, _ativo: false });
    expect(r.erro).toContain("Master");
    expect((await estado(colab.partyId!)).status).toBe("ativo");
  });

  test("Master não desativa o próprio cadastro e não reativa cadastro bloqueado", async () => {
    await adm.unsafe("insert into party_roles(party_id,role) values ($1,'colaborador')", [master.partyId]);
    expect((await rpc(master, "colaborador_situacao_definir", { _party: master.partyId, _ativo: false })).erro).toContain("próprio");
    await adm.unsafe("update parties set status='bloqueado' where id=$1", [colab.partyId]);
    expect((await rpc(master, "colaborador_situacao_definir", { _party: colab.partyId, _ativo: true })).erro).toContain("bloqueado");
  });

  test("cadastro que não é de colaboradora é recusado", async () => {
    const outra = await criarConta({ nome: `cons-sit-${b}`, papeis: ["consultora"], comParty: true });
    expect((await rpc(master, "colaborador_situacao_definir", { _party: outra.partyId, _ativo: false })).erro).toContain("não é de colaboradora");
  });
});
