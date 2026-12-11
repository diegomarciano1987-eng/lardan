import { beforeAll, expect, test } from "bun:test";
import { adm, criarConta, rpc, rpcServico, type Conta } from "./base";

const tag = crypto.randomUUID();
let master: Conta, colab: Conta;
let dentro = "", fora = "", loja = "", outraLoja = "", token = "", venda = "";
beforeAll(async () => {
  master = await criarConta({ nome: `s534-master-${tag}`, papeis: ["master"], comParty: true });
  const rep = await criarConta({ nome: `s534-rep-${tag}`, papeis: ["representante"], comParty: true });
  const outro = await criarConta({ nome: `s534-outro-${tag}`, papeis: ["representante"], comParty: true });
  colab = await criarConta({ nome: `s534-colab-${tag}`, papeis: [], comParty: true });
  await adm.unsafe("insert into party_roles(party_id,role) values ($1,'colaborador')", [colab.partyId]);
  await adm.unsafe("insert into consultant_profiles(party_id,representative_party_id) values ($1,$2)", [colab.partyId, rep.partyId]);
  expect((await rpcServico("colab_acesso_registrar", { _user_id: colab.uid, _party_id: colab.partyId, _codigo: String(10000000 + Math.floor(Math.random() * 80000000)), _actor: master.uid })).erro).toBeNull();
  expect((await rpcServico("colab_modulos_definir", { _user_id: colab.uid, _caps: ["kit.view", "kit.manage"], _financeiro: false, _actor: master.uid })).erro).toBeNull();
  for (const [r, interno] of [[rep, true], [outro, false]] as const) {
    const cons = await criarConta({ nome: `s534-cons-${interno}-${tag}`, papeis: ["consultora"], comParty: true });
    await adm.unsafe("insert into party_roles(party_id,role) values ($1,'consultora')", [cons.partyId]);
    await adm.unsafe("insert into consultant_profiles(party_id,representative_party_id) values ($1,$2)", [cons.partyId, r.partyId]);
    const [kit] = await adm.unsafe<{ id: string }[]>("insert into kits(label) values ($1) returning id", [`s534-${interno}-${tag}`]);
    if (!kit) throw new Error("kit ausente");
    const [cycle] = await adm.unsafe<{ id: string }[]>("insert into kit_cycles(kit_id,cycle_no,status,consultora_party_id,representante_party_id) values ($1,1,'transito',$2,$3) returning id", [kit.id, cons.partyId, r.partyId]);
    if (!cycle) throw new Error("ciclo ausente");
    const [envio] = await adm.unsafe<{ id: string }[]>("insert into correios_envios(cycle_id,direcao,ambiente,servico,status) values ($1,'ida','homologacao','03298','pre_postada') returning id", [cycle.id]);
    if (!envio) throw new Error("envio ausente");
    if (interno) dentro = envio.id; else fora = envio.id;
  }
  for (const primeira of [true, false]) {
    const unidade = await rpc<string>(master, "pdv_unidade_criar", { _nome: `s534-${primeira}-${tag}`, _numero: String(10000 + Math.floor(Math.random() * 89999)), _senha: crypto.randomUUID() });
    expect(unidade.erro).toBeNull();
    if (primeira) loja = unidade.dados; else outraLoja = unidade.dados;
  }
  token = crypto.randomUUID();
  expect((await rpcServico<{ ok: boolean }>("pdv_entrar_usuario", { _user: master.uid, _unidade: loja, _token_hash: token, _ua: "isolado", _origem: "sistema" })).dados.ok).toBe(true);
  expect((await rpcServico("pdv_caixa_abrir", { _token_hash: token, _fundo: 0 })).erro).toBeNull();
  const [s] = await adm.unsafe<{ membro_id: string }[]>("select membro_id from pdv_sessoes where token_hash=$1", [token]);
  const [caixa] = await adm.unsafe<{ id: string }[]>("select id from pdv_caixas where unidade_id=$1 and status='aberto'", [loja]);
  if (!s || !caixa) throw new Error("sessão ausente");
  const [v] = await adm.unsafe<{ id: string }[]>("insert into pdv_vendas(unidade_id,caixa_id,membro_id,status,subtotal_cents,total_cents,idempotency_key) values ($1,$2,$3,'concluida',0,0,$4) returning id", [loja, caixa.id, s.membro_id, tag]);
  if (!v) throw new Error("venda ausente");
  venda = v.id;
});

test("etiqueta: colaboradora só pode abrir envios da própria carteira", async () => {
  expect((await rpc(colab, "correios_envio_acesso", { _id: dentro })).dados).toBe(true);
  expect((await rpc(colab, "correios_envio_acesso", { _id: fora })).dados).toBe(false);
  expect((await rpc(master, "correios_envio_acesso", { _id: fora })).dados).toBe(true);
});
test("cancelamento: sem montar maletas não autoriza sequer envio da carteira", async () => {
  expect((await rpcServico("colab_modulos_definir", { _user_id: colab.uid, _caps: ["kit.view"], _financeiro: false, _actor: master.uid })).erro).toBeNull();
  expect((await rpc(colab, "correios_envio_acesso", { _id: dentro })).dados).toBe(false);
});
test("PDV: repetição da própria loja preserva a venda; chave de outra loja não revela nada", async () => {
  const propria = await rpcServico<{ venda: string; repetida: boolean }>("pdv_venda_concluir", { _token_hash: token, _p: { idem: tag } });
  expect(propria.erro).toBeNull();
  expect(propria.dados).toMatchObject({ venda, repetida: true });
  await adm.unsafe("update pdv_vendas set unidade_id=$2 where id=$1", [venda, outraLoja]);
  const negada = await rpcServico("pdv_venda_concluir", { _token_hash: token, _p: { idem: tag } });
  expect(negada.erro).toContain("Identificador de venda indisponível");
  expect(negada.dados).toBeNull();
});