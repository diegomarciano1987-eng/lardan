/** Invitation recipients must be registered contacts. Synthetic local data only. */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

const marca = crypto.randomUUID();
let master: Conta;
const email = `contato-${marca}@teste.dev`;
const hash = () => (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
async function pessoa() {
  const rows = await adm.unsafe("insert into public.parties(kind,display_name,status) values ('pessoa',$1,'ativo') returning id", [`ISO 0487 ${crypto.randomUUID()}`]) as { id: string }[];
  const p = rows[0];
  if (!p) throw new Error("Pessoa de teste não criada");
  await adm.unsafe("insert into public.party_roles(party_id,role,status) values ($1,'consultora','ativo')", [p.id]);
  return p.id;
}
const criar = (party: string, destinatario: string) => rpc<{ ok: boolean; id: string; email: string }>(master, "access_invite_create", { _party: party, _email: destinatario, _roles: ["consultora"], _token_hash: hash() });

beforeAll(async () => { master = await criarConta({ nome: `seg0487-${marca}`, papeis: ["master"], comParty: true }); });

describe("0487: destinatários vinculados ao cadastro", () => {
  test("criação recusa endereço arbitrário e contato de outra pessoa, sem convite gravado", async () => {
    const party = await pessoa(); const outro = await pessoa();
    await adm.unsafe("insert into public.contact_points(party_id,kind,value) values ($1,'email',$2)", [outro, email]);
    expect((await criar(party, email)).erro).toContain("e-mail já salvo no cadastro");
    const rows = await adm.unsafe("select count(*)::int n from public.access_invites where party_id=$1", [party]) as { n: number }[];
    expect(rows[0]?.n).toBe(0);
  });
  test("criação aceita o contato da pessoa e devolve o endereço normalizado", async () => {
    const party = await pessoa();
    await adm.unsafe("insert into public.contact_points(party_id,kind,value) values ($1,'email',$2)", [party, ` ${email.toUpperCase()} `]);
    const r = await criar(party, email.toUpperCase());
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ ok: true, email });
  });
  test("reenvio de convite antigo recusa destinatário que não pertence mais ao cadastro", async () => {
    const party = await pessoa();
    await adm.unsafe("insert into public.contact_points(party_id,kind,value) values ($1,'email',$2)", [party, email]);
    const c = await criar(party, email);
    expect(c.erro).toBeNull();
    await adm.unsafe("update public.contact_points set value=$2 where party_id=$1 and kind='email'", [party, `novo-${email}`]);
    const before = await adm.unsafe("select token_hash,expires_at from public.access_invites where id=$1", [c.dados.id]);
    const r = await rpc(master, "access_invite_resend", { _id: c.dados.id, _token_hash: hash() });
    expect(r.erro).toContain("e-mail já salvo no cadastro");
    expect(await adm.unsafe("select token_hash,expires_at from public.access_invites where id=$1", [c.dados.id])).toEqual(before);
  });
  test("reenvio autorizado devolve somente o contato registrado", async () => {
    const party = await pessoa(); const destino = `reenvio-${email}`;
    await adm.unsafe("insert into public.contact_points(party_id,kind,value) values ($1,'email',$2)", [party, destino]);
    const c = await criar(party, destino);
    expect(c.erro).toBeNull();
    const r = await rpc<{ email: string }>(master, "access_invite_resend", { _id: c.dados.id, _token_hash: hash() });
    expect(r.erro).toBeNull();
    expect(r.dados.email).toBe(destino);
  });
});