/**
 * 0509 (Diego, 10/12/2026) — PDV sem pedir senha de novo. Banco ISOLADO, dados sintéticos.
 *  - quem já entrou no sistema (gestão ou equipe da loja) abre o PDV direto;
 *  - colaboradora com código de acesso ativo entra e vende na loja liberada pela gestão (sem e-mail, sem PIN);
 *  - loja não liberada, colaboradora suspensa, tirada da equipe pela gestão ou pessoa de fora: não entra;
 *  - a rotina é só do servidor (ninguém chama do navegador).
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, ler, rpc, rpcServico, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const h = (s: string) => `hash-${s}-${marca}-${Math.random()}`;
const numero = () => String(10000 + Math.floor(Math.random() * 89999));
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
type Entrada = { ok: boolean; motivo?: string; escolher?: { id: string; nome: string }[]; unidade?: string };
const entrar = (c: Conta, unidade: string | null, tok: string, origem = "codigo") =>
  rpcServico<Entrada>("pdv_entrar_usuario", { _user: c.uid, _unidade: unidade, _token_hash: tok, _ua: "teste", _origem: origem });

let master: Conta, colab: Conta, colab2: Conta, fora: Conta, vend: Conta;
let interna = "", outra = "";

beforeAll(async () => {
  master = await criarConta({ nome: `pdv9-master-${marca}`, papeis: ["master"], comParty: true });
  colab = await criarConta({ nome: `pdv9-colab-${marca}`, papeis: [], comParty: true });
  colab2 = await criarConta({ nome: `pdv9-colab2-${marca}`, papeis: [], comParty: true });
  fora = await criarConta({ nome: `pdv9-fora-${marca}`, papeis: ["consultora"], comParty: true });
  vend = await criarConta({ nome: `pdv9-vend-${marca}`, papeis: [], comParty: true });
  for (const [c, n] of [[colab, 1], [colab2, 2]] as const) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'colaborador')`, [c.partyId]);
    const r = await rpcServico("colab_acesso_registrar", { _user_id: c.uid, _party_id: c.partyId, _codigo: String(Math.floor(Math.random() * 8e7) + 1e7 + n), _actor: master.uid });
    if (r.erro) throw new Error(r.erro);
  }
  await adm.unsafe("insert into public.party_roles(party_id, role, status) select party_id, 'vendedora_interna', 'ativo' from public.profiles where id=$1", [vend.uid]);
  // bancada compartilhada: lojas liberadas por execuções anteriores deste teste deixam de valer
  await adm.unsafe("update public.pdv_unidades set acesso_colaboradoras=false where acesso_colaboradoras and nome like 'INTERNA %'");
  interna = (await rpc<string>(master, "pdv_unidade_criar", { _nome: `Interna ${marca}`, _numero: numero(), _senha: "segredo123" })).dados;
  outra = (await rpc<string>(master, "pdv_unidade_criar", { _nome: `Outra ${marca}`, _numero: numero(), _senha: "segredo123" })).dados;
  await adm.unsafe("update public.pdv_unidades set acesso_colaboradoras=true where id=$1", [interna]);
  await adm.unsafe("insert into public.pdv_membros(unidade_id,user_id,papel) values ($1,$2,'operadora')", [outra, vend.uid]);
});

describe("0509 — entrada no PDV sem senha de novo", () => {
  test("colaboradora entra na loja liberada, já como vendedora, sem PIN; vira da equipe sem comissão inventada", async () => {
    // fora da loja liberada ela não pode ser posta na equipe
    const recusa = await adm.unsafe("insert into public.pdv_membros(unidade_id,user_id,papel) values ($1,$2,'operadora')", [outra, colab.uid]).then(() => null, (e) => String(e));
    expect(recusa).toContain("vendedoras internas");
    const tok = h("colab");
    const r = await entrar(colab, null, tok);
    expect(r.erro).toBeNull(); expect(r.dados.ok).toBe(true); expect(r.dados.unidade?.toLowerCase()).toBe(`interna ${marca}`);
    const e = await rpcServico<{ operadora: { nome: string; papel: string } | null; unidade: { nome: string } }>("pdv_estado", { _token_hash: tok });
    expect(e.erro).toBeNull(); expect(e.dados.operadora?.papel).toBe("operadora");
    const m = await um<{ n: number; com: number }>("select count(*)::int n, (select count(*)::int from pdv_comissoes c join pdv_membros x on x.id=c.membro_id where x.user_id=$1) com from pdv_membros where user_id=$1 and unidade_id=$2 and vende and ativo", [colab.uid, interna]);
    expect(m.n).toBe(1); expect(m.com).toBe(0);
    // entrar de novo não duplica a pessoa na equipe e fica registrado quem entrou
    expect((await entrar(colab, null, h("colab-b"))).dados.ok).toBe(true);
    expect((await um<{ n: number }>("select count(*)::int n from pdv_membros where user_id=$1", [colab.uid])).n).toBe(1);
    expect((await um<{ n: number }>("select count(*)::int n from audit_logs where action='pdv.entrada' and actor_id=$1", [colab.uid])).n).toBe(2);
  });

  test("não entra: loja não liberada, colaboradora suspensa, tirada da equipe, pessoa de fora", async () => {
    expect((await entrar(colab, outra, h("x"))).erro).toContain("não está liberado para esta loja");
    expect((await entrar(fora, null, h("x"))).dados).toMatchObject({ ok: false, motivo: "sem_loja" });
    expect((await entrar(fora, interna, h("x"))).dados.ok).toBe(false);
    // gestão tirou a colaboradora da equipe: o código não a põe de volta
    expect((await entrar(colab2, null, h("c2"))).dados.ok).toBe(true);
    await adm.unsafe("update public.pdv_membros set ativo=false where user_id=$1", [colab2.uid]);
    expect((await entrar(colab2, null, h("c2b"))).dados).toMatchObject({ ok: false, motivo: "sem_loja" });
    // acesso suspenso pelo Master: mesmo ainda na equipe da loja, não entra
    await adm.unsafe("update public.pdv_membros set ativo=true where user_id=$1", [colab2.uid]);
    expect((await rpcServico("colab_acesso_ativo_definir", { _user_id: colab2.uid, _ativo: false, _actor: master.uid })).erro).toBeNull();
    expect((await entrar(colab2, null, h("c2c"))).dados).toMatchObject({ ok: false, motivo: "sem_loja" });
    expect((await entrar(colab2, interna, h("c2d"))).dados.ok).toBe(false);
  });

  test("quem já está no sistema: vendedora da loja vai direto; gestão escolhe a loja e entra sem senha", async () => {
    const tv = h("vend");
    const v = await entrar(vend, null, tv, "sistema");
    expect(v.dados.ok).toBe(true); expect(v.dados.unidade?.toLowerCase()).toBe(`outra ${marca}`);
    expect((await rpcServico<{ operadora: { papel: string } | null }>("pdv_estado", { _token_hash: tv })).dados.operadora?.papel).toBe("operadora");
    // master sem ser da equipe: vê as lojas para escolher; escolhida, entra JÁ atendendo, sem PIN (0516)
    const g = await entrar(master, null, h("m"), "sistema");
    expect(g.dados.ok).toBe(false);
    expect((g.dados.escolher ?? []).map((x) => x.id)).toEqual(expect.arrayContaining([interna, outra]));
    const tm = h("m2");
    expect((await entrar(master, interna, tm, "sistema")).dados.ok).toBe(true);
    expect((await rpcServico<{ operadora: { papel: string } | null }>("pdv_estado", { _token_hash: tm })).dados.operadora?.papel).toBe("gestao");
    // entrar de novo não duplica a pessoa na equipe; em outra loja também entra atendendo
    expect((await entrar(master, interna, h("m3"), "sistema")).dados.ok).toBe(true);
    expect((await um<{ n: number }>("select count(*)::int n from pdv_membros where user_id=$1 and unidade_id=$2", [master.uid, interna])).n).toBe(1);
    const to = h("m4");
    expect((await entrar(master, outra, to, "sistema")).dados.ok).toBe(true);
    expect((await rpcServico<{ operadora: unknown }>("pdv_estado", { _token_hash: to })).dados.operadora).not.toBeNull();
  });

  test("0515 — a gestão lê as lojas com a opção das colaboradoras (a tela PDV Loja carrega)", async () => {
    const r = await ler<{ nome: string; acesso_colaboradoras: boolean }>(master, "select nome, acesso_colaboradoras from public.pdv_unidades where id = any($1::uuid[]) order by nome", [[interna, outra]]);
    expect(r.erro).toBeNull();
    expect(r.linhas.map((x) => x.acesso_colaboradoras)).toEqual([true, false]);
  });

  test("a rotina é só do servidor", async () => {
    const r = await rpc(colab, "pdv_entrar_usuario", { _user: colab.uid, _unidade: null, _token_hash: h("z"), _ua: "", _origem: "codigo" });
    expect(r.ok).toBe(false);
    expect((await entrar(colab, null, h("z2"), "outro")).erro).toContain("inválida");
  });
});
