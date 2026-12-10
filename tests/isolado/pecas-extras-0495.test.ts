/**
 * 0495 — peças extras: forma de entrega gravada, bloco separado no histórico e no app dela, envio pelos Correios.
 * Banco ISOLADO, dados sintéticos, sem rede (a API dos Correios não é chamada).
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, cons: Conta, outra: Conta;
let ciclo = "", deposito = "", vA = "", vB = "", emissorAntes: string | null = null, emissor = "", emissorParty = "";
let movCorreios = "", movRetirada = "";

/** Chamada como o servidor (service_role, sem usuário), igual às rotinas dos Correios da maleta. */
const TIPOS: Record<string, string> = { _movement: "uuid", _id: "uuid", _ator: "uuid", _ambiente: "text", _servico: "text", _valor_cents: "bigint", _payload: "jsonb", _ok: "boolean",
  _resposta: "jsonb", _codigo: "text", _prepostagem: "text", _frete_cents: "bigint", _prazo: "integer", _erro: "text", _motivo: "text", _eventos: "jsonb" };
async function rpcServico<T = unknown>(fn: string, args: Record<string, unknown>): Promise<{ dados: T; erro: string | null }> {
  const c = await adm.reserve();
  const nomes = Object.keys(args);
  const valores = nomes.map((n) => { const v = args[n]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v === null ? null : String(v); });
  try {
    await c.unsafe(`set role service_role`);
    await c.unsafe(`select set_config('lardan.test_role','service_role',false), set_config('lardan.test_uid','',false)`);
    const r = (await c.unsafe(`select public.${fn}(${nomes.map((n, i) => `${n} => $${i + 1}::text::${TIPOS[n]}`).join(", ")}) as r`, valores)) as { r: T }[];
    return { dados: r[0]!.r, erro: null };
  } catch (e) { return { dados: null as T, erro: (e as Error).message }; }
  finally { try { await c.unsafe(`reset role`); await c.unsafe(`select set_config('lardan.test_role','',false)`); } catch { /* */ } c.release(); }
}

type Mov = { id: string; tipo: string; entrega_via: string | null; autor: string | null; correios: { status: string; codigo_objeto: string | null } | null };
const extras = async () => (await rpc<{ movimentos: Mov[] }>(master, "kit_historico", { _cycle: ciclo })).dados.movimentos.filter((m) => m.tipo === "acrescimo");
const acrescentar = (via: string | undefined, variante: string, chave: string) =>
  rpc<{ movement_id: string }>(master, "kit_acrescimo", { _cycle: ciclo, _payload: { itens: [{ variant_id: variante, quantity: 2 }], origem_location_id: deposito, ...(via ? { via } : {}), idempotency_key: `${chave}-${marca}` } });

beforeAll(async () => {
  master = await criarConta({ nome: `px-master-${marca}`, papeis: ["master"], comParty: true });
  cons = await criarConta({ nome: `px-cons-${marca}`, papeis: ["consultora"], comParty: true });
  outra = await criarConta({ nome: `px-outra-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`px-${marca}`);
  const praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça PX ${marca}`])).linhas[0]!.id;
  await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora')`, [cons.partyId]);
  await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id) values ($1,$2) on conflict (party_id) do update set praca_id=excluded.praca_id`, [cons.partyId, praca]);
  vA = await criarVariante(`px-a-${marca}`, 10000);
  vB = await criarVariante(`px-b-${marca}`, 5000);
  await adm.unsafe(`update public.product_variants set finished_piece_cost_cents = 1500 where id = any($1::uuid[])`, [`{${vA},${vB}}`]);
  for (const v of [vA, vB]) await porEstoque(v, deposito, 20);
  const remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10) })).dados.id;
  const m = await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: cons.partyId });
  if (m.erro) throw new Error(m.erro);
  ciclo = m.dados.cycle_id;
  expect((await rpc(master, "kit_item_upsert", { _cycle: ciclo, _variant: vA, _qty: 2 })).erro).toBeNull();
  for (const [f, a] of [["kit_conferir", { _cycle: ciclo, _note: null }], ["kit_expedir", { _cycle: ciclo, _payload: { rota: "direta" } }]] as const) {
    const r = await rpc(master, f, a); if (r.erro) throw new Error(`${f}: ${r.erro}`);
  }
  const t = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 order by seq limit 1`, [ciclo])).id;
  const t1 = await rpc(cons, "kit_transfer_confirm", { _transfer: t, _payload: {} }); if (t1.erro) throw new Error(t1.erro);
  const a = await rpc(cons, "kit_aceitar", { _cycle: ciclo, _idempotency_key: `px-${ciclo}`, _itens: [{ variant_id: vA, qty_accepted: 2, qty_divergent: 0 }] });
  if (a.erro) throw new Error(a.erro);
  // emissor (remetente) e endereço da consultora
  const p = await um<{ id: string }>(`insert into public.parties (kind, display_name, legal_name, status) values ('organizacao',$1,$1,'ativo') returning id`, [`Lardan PX ${marca}`]);
  emissorParty = p.id;
  await adm.unsafe(`update public.parties set doc = '11222333000181' where id = $1`, [p.id]).catch(() => undefined);
  await adm.unsafe(`insert into public.party_addresses (party_id, postal_code, street, street_number, district, city, uf, is_primary) values ($1,'86200000','Rua das Flores','123','Centro','Ibiporã','PR',true)`, [p.id]);
  emissor = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name, party_id) values ($1,$1,$2) returning id`, [`Lardan PX ${marca}`, p.id])).id;
  emissorAntes = (await um<{ e: string | null }>(`select emitter_entity_id::text e from public.fiscal_settings limit 1`))?.e ?? null;
  await adm.unsafe(`update public.fiscal_settings set emitter_entity_id = $1`, [emissor]);
});
afterAll(async () => {
  await adm.unsafe(`update public.fiscal_settings set emitter_entity_id = $1`, [emissorAntes]);
  await adm.unsafe(`update public.parties set doc = null where id = $1`, [emissorParty]);
});

describe("0495 — peças extras", () => {
  test("a forma de entrega fica gravada com quem lançou; forma inválida é recusada; lançamento antigo fica 'não informado'", async () => {
    expect((await acrescentar("moto", vB, "x0")).erro).toContain("inválida");
    const r1 = await acrescentar("retirada", vB, "x1"); expect(r1.erro).toBeNull(); movRetirada = r1.dados.movement_id;
    const r2 = await acrescentar("correios", vB, "x2"); expect(r2.erro).toBeNull(); movCorreios = r2.dados.movement_id;
    const r3 = await acrescentar(undefined, vA, "x3"); expect(r3.erro).toBeNull();
    const e = await extras();
    expect(e.find((m) => m.id === movRetirada)).toMatchObject({ entrega_via: "retirada", correios: null });
    expect(e.find((m) => m.id === movCorreios)?.entrega_via).toBe("correios");
    expect(e.find((m) => m.id === r3.dados.movement_id)?.entrega_via).toBeNull();
    expect(e.every((m) => "autor" in m)).toBe(true);
  });

  test("app dela: vê só as próprias peças extras, separadas, com a forma de entrega; a outra consultora não vê nada", async () => {
    const meus = await rpc<{ id: string; via: string | null; itens: { quantidade: number; referencia: string | null }[] }[]>(cons, "consultora_pecas_extras");
    expect(meus.erro).toBeNull();
    expect(meus.dados.length).toBe(3);
    expect(meus.dados.find((x) => x.id === movCorreios)).toMatchObject({ via: "correios", correios: null });
    expect(meus.dados.find((x) => x.id === movRetirada)?.itens[0]?.quantidade).toBe(2);
    expect((await rpc<unknown[]>(outra, "consultora_pecas_extras")).dados).toEqual([]);
  });

  test("Correios: só o lote marcado para os Correios; sem endereço mostra o que falta e não abre envio", async () => {
    expect((await rpc(master, "extra_correios_dados", { _movement: movRetirada })).erro).toContain("não foi marcado");
    expect((await rpc(cons, "extra_correios_dados", { _movement: movCorreios })).erro).toContain("permissão");
    const d = await rpc<{ pendencias: string[]; valor_declarado_cents: number; pecas: number }>(master, "extra_correios_dados", { _movement: movCorreios });
    expect(d.erro).toBeNull();
    expect(d.dados).toMatchObject({ valor_declarado_cents: 3000, pecas: 2 });
    expect(d.dados.pendencias).toContain("CEP da consultora inválido");
    const a = await rpcServico("extra_correios_abrir", { _movement: movCorreios, _ambiente: "homologacao", _servico: "03298", _valor_cents: 3000, _payload: {}, _ator: master.uid });
    expect(a.erro).toContain("Cadastro incompleto");
  });

  test("Correios: com o cadastro certo abre um envio só; a equipe não chama a rotina do servidor; código vai para o histórico e para o app dela", async () => {
    await adm.unsafe(`insert into public.party_addresses (party_id, postal_code, street, street_number, district, city, uf, is_primary) values ($1,'15520011','Rua A','10','Centro','Londrina','PR',true)`, [cons.partyId]);
    expect((await rpc<{ pendencias: string[] }>(master, "extra_correios_dados", { _movement: movCorreios })).dados.pendencias).toEqual([]);
    expect((await rpc(master, "extra_correios_abrir", { _movement: movCorreios, _ambiente: "homologacao", _servico: "03298", _valor_cents: 3000, _payload: {}, _ator: master.uid })).erro).not.toBeNull();
    // a permissão de quem pede é conferida na leitura com a sessão dela (teste anterior); o registro é só do servidor
    const a = await rpcServico<string>("extra_correios_abrir", { _movement: movCorreios, _ambiente: "homologacao", _servico: "03298", _valor_cents: 3000, _payload: {}, _ator: master.uid });
    expect(a.erro).toBeNull();
    expect((await rpcServico("extra_correios_abrir", { _movement: movCorreios, _ambiente: "homologacao", _servico: "03298", _valor_cents: 3000, _payload: {}, _ator: master.uid })).erro).toContain("já têm envio");
    expect((await rpcServico("extra_correios_resultado", { _id: a.dados, _ok: true, _resposta: {}, _codigo: "aa123456789br", _prepostagem: "pp1", _frete_cents: 2594, _prazo: 7, _erro: null })).erro).toBeNull();
    expect((await extras()).find((m) => m.id === movCorreios)?.correios).toMatchObject({ status: "pre_postada", codigo_objeto: "AA123456789BR" });
    const dela = (await rpc<{ id: string; correios: { codigo_objeto: string } | null }[]>(cons, "consultora_pecas_extras")).dados.find((x) => x.id === movCorreios);
    expect(dela?.correios?.codigo_objeto).toBe("AA123456789BR");
    expect((await ler(cons, `select 1 from public.extras_correios_envios`)).erro).not.toBeNull();
  });

  test("rastreio marca entregue sem mexer no prazo da maleta; cancelar só antes de postar e libera novo envio", async () => {
    const antes = await um<{ due_at: string | null; status: string }>(`select due_at::text, status::text from public.kit_cycles where id=$1`, [ciclo]);
    const envio = (await um<{ id: string }>(`select id from public.extras_correios_envios where movement_id=$1 and status='pre_postada'`, [movCorreios])).id;
    const r = await rpcServico<{ status: string }>("extra_correios_rastro", { _id: envio, _eventos: [{ codigo: "BDE", descricao: "Objeto entregue ao destinatário" }, { codigo: "PO", descricao: "Objeto postado" }] });
    expect(r.dados.status).toBe("entregue");
    expect(await um<{ due_at: string | null; status: string }>(`select due_at::text, status::text from public.kit_cycles where id=$1`, [ciclo])).toEqual(antes);
    expect((await rpcServico("extra_correios_cancelar", { _id: envio, _motivo: "teste", _ator: master.uid })).erro).toContain("ainda não postado");
    // outro lote: abre, cancela e pode abrir de novo
    const novo = (await acrescentar("correios", vB, "x9")).dados.movement_id;
    const e1 = (await rpcServico<string>("extra_correios_abrir", { _movement: novo, _ambiente: "homologacao", _servico: "03298", _valor_cents: 3000, _payload: {}, _ator: master.uid })).dados;
    expect((await rpcServico("extra_correios_cancelar", { _id: e1, _motivo: "endereço errado", _ator: master.uid })).erro).toBeNull();
    expect((await rpcServico("extra_correios_abrir", { _movement: novo, _ambiente: "homologacao", _servico: "03298", _valor_cents: 3000, _payload: {}, _ator: master.uid })).erro).toBeNull();
    const aud = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action like 'extras.correios.%' and payload->>'movement_id' = $1`, [novo]);
    expect(aud.n).toBe(3);
  });
});
