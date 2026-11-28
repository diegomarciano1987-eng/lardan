import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, rpcServico, type Conta } from "./base";

const marca = `DISC-${Date.now()}`;
let lead = ""; let token = ""; let master: Conta;
async function linha() {
  const [t] = await adm.unsafe("select token, expira_em::text validade, disc_respostas, disc_rascunhos, respostas, cancelado_em from public.candidatura_testes where token=$1", [token]);
  if (!t) throw new Error("Teste não encontrado");
  return t;
}
beforeAll(async () => {
  master = await criarConta({ nome: marca, papeis: ["master"] });
  const [l] = await adm.unsafe("insert into public.leads (protocol, full_name, first_name, whatsapp, city, uf, privacy_version, stage_id) values ($1,'Candidata isolada','Candidata','43999992345','Londrina','PR','v1',(select id from public.candidatura_stages where key='nova' limit 1)) returning id", [marca]);
  if (!l) throw new Error("Lead não criado");
  lead = String(l["id"]);
  const r = await rpcServico<string>("candidatura_teste_site", { _protocolo: marca, _site: { horas_semana: "7a15" }, _aceite: "Aceito" });
  expect(r.erro).toBeNull(); token = r.dados;
});
describe("DISC: mesmo link e progresso", () => {
  test("pausa não expira o link existente", async () => {
    await adm.unsafe("update public.candidatura_testes set expira_em=now()-interval '30 days' where token=$1", [token]);
    expect((await linha())["validade"]).toBe("9999-12-31 23:59:59+00");
    expect((await linha())["token"]).toBe(token);
  });
  test("site, Lara e equipe devolvem exatamente o mesmo token", async () => {
    const site = await rpcServico<string>("candidatura_teste_site", { _protocolo: marca, _site: {}, _aceite: "Aceito" });
    const lara = await rpcServico<string>("lara_teste_token", { _lead: lead });
    const equipe = await rpc<{ token: string; novo: boolean }>(master, "candidatura_teste_gerar", { _lead: lead });
    expect(site.erro).toBeNull(); expect(lara.erro).toBeNull(); expect(equipe.erro).toBeNull();
    expect(site.dados).toBe(token); expect(lara.dados).toBe(token); expect(equipe.dados).toMatchObject({ token, novo: false });
  });
  test("uma escolha parcial fica salva sem contar como grupo concluído", async () => {
    const r = await rpcServico("candidatura_disc_escolha_salvar", { _token: token, _grupo: 8, _mais: "I", _menos: null });
    expect(r.erro).toBeNull();
    const t = await linha(); expect(t["disc_rascunhos"]["8"]).toEqual({ mais: "I", menos: null });
    expect(t["disc_respostas"][8]).toBeNull();
    expect(t["respostas"]["horas_semana"]).toBe("7a15");
  });
  test("todos os 20 grupos ficam salvos com escolhas distintas", async () => {
    for (let grupo = 0; grupo < 20; grupo++) {
      expect((await rpcServico("candidatura_disc_escolha_salvar", { _token: token, _grupo: grupo, _mais: "I", _menos: "C" })).erro).toBeNull();
    }
    expect((await linha())["disc_respostas"]).toEqual(Array.from({ length: 20 }, () => ({ mais: "I", menos: "C" })));
  });
  test("escolha conflitante é recusada sem alterar o progresso", async () => {
    expect((await rpcServico("candidatura_disc_escolha_salvar", { _token: token, _grupo: 8, _mais: "I", _menos: "I" })).erro).toContain("escolha_invalida");
    expect((await linha())["disc_respostas"][8]).toEqual({ mais: "I", menos: "C" });
  });
  test("visitante e perfil logado não chamam a escrita privilegiada", async () => {
    expect((await rpc(master, "candidatura_disc_escolha_salvar", { _token: token, _grupo: 0, _mais: "D", _menos: "C" })).erro).not.toBeNull();
    expect((await rpc(null, "candidatura_disc_escolha_salvar", { _token: token, _grupo: 0, _mais: "D", _menos: "C" })).erro).not.toBeNull();
    expect((await rpcServico("candidatura_disc_escolha_salvar", { _token: "a".repeat(64), _grupo: 0, _mais: "D", _menos: "C" })).erro).toContain("link_invalido");
  });
  test("teste concluído ou explicitamente cancelado não aceita respostas", async () => {
    await adm.unsafe("update public.candidatura_testes set concluido_em=now() where token=$1", [token]);
    expect((await rpcServico("candidatura_disc_escolha_salvar", { _token: token, _grupo: 0, _mais: "D", _menos: "C" })).erro).toContain("teste_concluido");
    await adm.unsafe("update public.candidatura_testes set cancelado_em=now() where token=$1", [token]);
    expect((await rpcServico("candidatura_disc_escolha_salvar", { _token: token, _grupo: 0, _mais: "D", _menos: "C" })).erro).toContain("link_invalido");
  });
});