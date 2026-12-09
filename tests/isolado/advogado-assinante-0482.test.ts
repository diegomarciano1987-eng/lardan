/**
 * 0482 — Advogado assinante do acordo judicial: só um usuário ativo com o papel Jurídico. Banco ISOLADO.
 *  1. E-mail de usuário Jurídico é aceito (maiúsculas e espaços não atrapalham).
 *  2. E-mail de quem não é Jurídico, ou que não existe, é recusado.
 *  3. Ninguém logado chama a conferência direto.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let jur: Conta, cob: Conta;
const emailDe = async (c: Conta) => ((await adm.unsafe(`select email from profiles where id = $1`, [c.uid])) as { email: string }[])[0]!.email;
const conferir = async (email: string) =>
  ((await adm.unsafe(`select public.cob_judicial_advogado_por_email($1) r`, [email])) as { r: { email: string } | null }[])[0]!.r;

beforeAll(async () => {
  jur = await criarConta({ nome: `adv-${marca}`, papeis: ["juridico"], comParty: true });
  cob = await criarConta({ nome: `advcob-${marca}`, papeis: ["cobranca"], comParty: true });
});

describe("Advogado assinante cadastrado (0482)", () => {
  test("1. e-mail de usuário Jurídico é aceito", async () => {
    const e = await emailDe(jur);
    expect((await conferir(`  ${e.toUpperCase()} `))?.email).toBe(e.toLowerCase());
  });
  test("2. e-mail de outro perfil ou desconhecido é recusado", async () => {
    expect(await conferir(await emailDe(cob))).toBeNull();
    expect(await conferir(`ninguem-${marca}@fora.example`)).toBeNull();
  });
  test("3. usuário logado não chama a conferência direto", async () => {
    const r = await rpc(cob, "cob_judicial_advogado_por_email", { _email: await emailDe(jur) });
    expect(r.ok).toBe(false);
  });
});
