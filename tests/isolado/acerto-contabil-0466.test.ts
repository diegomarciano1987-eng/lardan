/**
 * 0466 — Acerto contabilizado pelo TOTAL vendido (Diego e Daniel, 03/12/2026). Banco ISOLADO, dados sintéticos.
 *  - venda total em 3.1.1 e comissão em 4.3.2 como conta a pagar que já nasce paga (compensação sem dinheiro);
 *  - vendeu tudo pelo app: a comissão vira conta a pagar EM ABERTO (a Lardan deve à consultora);
 *  - recálculo quando o acerto muda (estorna e cancela, nada apagado); comissão já paga em dinheiro → divergência, não mexe;
 *  - comissões manuais (Conta Azul) saem do DRE e voltam se pedir; conta de compensação fora das telas de caixa;
 *  - SmallData: comissão = valor do acerto − o que ela pagou (só quando o pagamento foi registrado).
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

function exigir<T>(v: T | null | undefined): T { if (v == null) throw new Error("Dado obrigatório ausente no teste"); return v; }
const um = async <T>(sql: string, p: unknown[] = []) => exigir(((await adm.unsafe(sql, p)) as T[])[0]);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const dia = (n: number) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const hoje = dia(0);
let master: Conta, rep: Conta, gra: Conta, bal: Conta, app: Conta, cons: Conta;
let deposito = "", praca = "", remessa = "", m1 = "", m2 = "", mb = "", ma = "", vA = "", vB = "", banco = "", empresa = "";

async function entregarEAceitar(c: Conta, id: string, itens: [string, number][]) {
  for (const [v, q] of itens) { const r = await rpc(master, "kit_item_upsert", { _cycle: id, _variant: v, _qty: q }); if (r.erro) throw new Error(r.erro); }
  for (const f of ["kit_conferir", "kit_expedir"]) {
    const r = await rpc(master, f, f === "kit_conferir" ? { _cycle: id, _note: null } : { _cycle: id, _payload: { rota: "direta" } });
    if (r.erro) throw new Error(`${f}: ${r.erro}`);
  }
  const t = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 order by seq limit 1`, [id])).id;
  const t1 = await rpc(c, "kit_transfer_confirm", { _transfer: t, _payload: {} }); if (t1.erro) throw new Error(t1.erro);
  const a = await rpc(c, "kit_aceitar", { _cycle: id, _idempotency_key: `ac-${id}`, _itens: itens.map(([v, q]) => ({ variant_id: v, qty_accepted: q, qty_divergent: 0 })) });
  if (a.erro) throw new Error(a.erro);
}
type Linha = { codigo: string; valor: number };
/** DRE por competência da consultora (só as contas 3.1.1 e 4.3.2). */
async function dre(party: string) {
  const r = (await adm.unsafe(`select b.codigo, sum(b.valor_cents)::bigint valor from public.fin_dre_base($1::date,$2::date,'competencia',null,null) b
     join public.financial_titles t on t.id = b.title_id where t.party_id = $3 and b.codigo in ('3.1.1','4.3.2') group by 1`, [dia(-40), dia(40), party])) as Linha[];
  return Object.fromEntries(r.map((x) => [x.codigo, Number(x.valor)])) as Record<string, number>;
}
const registro = async (pb: string) => um<{ chave: string; situacao: string; versao: number; vendido_cents: string; comissao_cents: string; retida_cents: string;
  compensado_cents: string; a_pagar_cents: string; comissao_title_id: string; retida_title_id: string | null; erro: string | null }>(
  `select * from public.acerto_contabil where $1 = any(pre_baixas) order by atualizado_em desc limit 1`, [pb]);
const saldoParcela = async (title: string) => Number((await um<{ s: string }>(
  `select public.fin_installment_saldo(i.id) s from public.financial_installments i where i.title_id=$1 order by numero limit 1`, [title])).s);
const pb = async (cycle: string) => (await um<{ id: string }>(`select id from public.kit_pre_baixas where cycle_id=$1`, [cycle])).id;

beforeAll(async () => {
  master = await criarConta({ nome: `ac-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `ac-rep-${marca}`, papeis: ["representante"], comParty: true });
  gra = await criarConta({ nome: `ac-gra-${marca}`, papeis: ["consultora"], comParty: true });
  bal = await criarConta({ nome: `ac-bal-${marca}`, papeis: ["consultora"], comParty: true });
  app = await criarConta({ nome: `ac-app-${marca}`, papeis: ["consultora"], comParty: true });
  cons = await criarConta({ nome: `ac-cons-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`ac-${marca}`);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça AC ${marca}`])).linhas.at(0)?.id ?? "";
  for (const c of [gra, bal, app]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`,
      [c.partyId, praca, c === gra ? rep.partyId : null]);
  }
  for (const [c, n, nat] of [["3.1.1", "Revenda de Mercadorias", "receita"], ["4.3.2", "Comissões de Consultoras", "despesa"]] as const) {
    await adm.unsafe(`insert into public.chart_of_accounts (codigo, nome, natureza) select $1,$2,$3::fin_account_nature
                      where not exists (select 1 from public.chart_of_accounts where codigo=$1)`, [c, n, nat]);
  }
  vA = await criarVariante(`ac-a-${marca}`, 10000);
  vB = await criarVariante(`ac-b-${marca}`, 5000);
  for (const v of [vA, vB]) await porEstoque(v, deposito, 50);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`AC ${marca}`])).id;
  banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`AC Banco ${marca}`])).id;
  empresa = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`AC Emp ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, empresa, fin]);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%'),(30000,25,'25%')`);
  remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: dia(7) })).dados.id;
  m1 = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: gra.partyId })).dados.cycle_id;
  m2 = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_segunda_maleta", { _remessa: remessa, _consultora: gra.partyId, _motivo: "Duas maletas" })).dados.cycle_id;
  mb = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: bal.partyId })).dados.cycle_id;
  ma = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: app.partyId })).dados.cycle_id;
  await entregarEAceitar(gra, m1, [[vA, 3]]);
  await entregarEAceitar(gra, m2, [[vB, 4]]);
  await entregarEAceitar(bal, mb, [[vA, 2]]);
  await entregarEAceitar(app, ma, [[vA, 2]]);
}, 180000);

describe("0466 — acerto pelo total vendido + comissão a pagar", () => {
  test("acerto na rua (2 maletas, 2 formas de pagamento): 3.1.1 = vendido total, 4.3.2 = comissão, que nasce paga", async () => {
    // vendeu 2×100 + 2×50 = 300 → 25% = 75 → paga 225
    expect((await rpc(rep, "acerto_devolucao", { _cycle: m1, _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vB, qtd: 2 }] })).erro).toBeNull();
    const f = await rpc<{ installment_id: string }>(rep, "acerto_fechar", { _cycle: m1 });
    expect(f.erro).toBeNull();
    const r = await registro(await pb(m1));
    expect(r.situacao).toBe("ok");
    expect(r.chave.startsWith("grupo:")).toBe(true);
    expect([r.vendido_cents, r.comissao_cents, r.retida_cents, r.compensado_cents, r.a_pagar_cents].map(Number)).toEqual([30000, 7500, 7500, 7500, 0]);
    // DRE: receita = 300 (225 do título do acerto + 75 retidos), despesa de comissão = 75
    expect(await dre(gra.partyId!)).toEqual({ "3.1.1": 30000, "4.3.2": 7500 });
    // a comissão já entra paga; o título do acerto continua com 225 em aberto para ela pagar
    expect(await saldoParcela(r.comissao_title_id)).toBe(0);
    expect(await saldoParcela(r.retida_title_id!)).toBe(0);
    const tit = await um<{ chart: string; valor: string }>(`select ca.codigo chart, t.valor_cents valor from public.financial_installments i join public.financial_titles t on t.id=i.title_id
       join public.chart_of_accounts ca on ca.id=t.chart_account_id where i.id=$1`, [f.dados.installment_id]);
    expect(tit).toMatchObject({ chart: "3.1.1" });
    expect(Number(tit.valor)).toBe(22500);
    // paga com 2 formas (dinheiro + Pix): nada muda na comissão
    expect((await rpc(rep, "acerto_dinheiro_receber", { _installment: f.dados.installment_id, _valor_cents: 12500, _chave: crypto.randomUUID(), _obs: null })).erro).toBeNull();
    expect((await rpc(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: banco, data: hoje, valor_cents: 10000,
      idempotency_key: `ac-pix-${marca}`, alocacoes: [{ installment_id: f.dados.installment_id, valor_cents: 10000 }] } })).erro).toBeNull();
    const r2 = await registro(await pb(m1));
    expect(r2.versao).toBe(r.versao);
    // a comissão da consultora aparece no cockpit/pagar e receber como paga, no 4.3.2, com o código da venda
    const ct = await um<{ descricao: string; documento: string; status: string; sistema_origem: string }>(`select descricao, documento, status::text, sistema_origem from public.financial_titles where id=$1`, [r.comissao_title_id]);
    expect(ct.descricao).toContain("VEN-");
    expect(ct.sistema_origem).toBe("pre_baixa_comissao");
  }, 60000);

  test("balcão com conferência: receita 100, comissão 20 paga", async () => {
    expect((await rpc(master, "acerto_devolucao", { _cycle: mb, _leituras: [{ variant_id: vA, qtd: 1 }] })).erro).toBeNull();
    expect((await rpc(master, "acerto_fechar", { _cycle: mb, _conferir: true })).erro).toBeNull();
    const r = await registro(await pb(mb));
    expect([r.vendido_cents, r.comissao_cents, r.compensado_cents, r.a_pagar_cents].map(Number)).toEqual([10000, 2000, 2000, 0]);
    expect(await dre(bal.partyId!)).toEqual({ "3.1.1": 10000, "4.3.2": 2000 });
  }, 60000);

  test("vendeu tudo pelo app: a comissão vira conta a pagar EM ABERTO para a consultora; pago em dinheiro e o acerto muda → divergência", async () => {
    expect((await rpc(master, "acerto_devolucao", { _cycle: ma, _leituras: [{ variant_id: vA, qtd: 1 }] })).erro).toBeNull();
    expect((await rpc(master, "acerto_fechar", { _cycle: ma })).erro).toBeNull();
    const id = await pb(ma);
    // as clientes pagaram os R$ 100 à Lardan pelo app (título 3.1.1 do pedido, em nome da cliente): o acerto não cobra nada
    await adm.begin(async (tx) => {
      await tx.unsafe(`update public.financial_titles set status='cancelado', cancel_reason='teste: app pagou tudo' where id=(select title_id from public.kit_pre_baixas where id=$1)`, [id]);
      await tx.unsafe(`update public.kit_pre_baixas set recebido_lardan_cents=10000, valor_pagar_cents=-2000, title_id=null, installment_id=null where id=$1`, [id]);
    });
    const r = await registro(id);
    expect(r.situacao).toBe("ok");
    expect([r.vendido_cents, r.comissao_cents, r.retida_cents, r.compensado_cents, r.a_pagar_cents].map(Number)).toEqual([10000, 2000, 0, 0, 2000]);
    expect(await saldoParcela(r.comissao_title_id)).toBe(2000);          // a Lardan deve R$ 20 à consultora
    expect(await dre(app.partyId!)).toEqual({ "4.3.2": 2000 });           // a receita dela entrou pelos pedidos do app
    // o financeiro paga a comissão por Pix; depois a conferência muda o vendido → não mexe, avisa
    expect((await rpc(master, "fin_settlement_create", { _payload: { direction: "payable", financial_account_id: banco, data: hoje, valor_cents: 2000,
      idempotency_key: `ac-paga-com-${marca}`, alocacoes: [{ installment_id: (await um<{ id: string }>(`select id from public.financial_installments where title_id=$1`, [r.comissao_title_id])).id, valor_cents: 2000 }] } })).erro).toBeNull();
    await adm.unsafe(`update public.kit_pre_baixas set vendido_final_cents=15000, valor_final_cents=-3000 where id=$1`, [id]);
    const d = await registro(id);
    expect(d.situacao).toBe("divergente");
    expect(d.erro).toContain("paga em dinheiro");
    expect(d.comissao_title_id).toBe(r.comissao_title_id);
    expect((await um<{ s: string }>(`select status::text s from public.financial_titles where id=$1`, [r.comissao_title_id])).s).toBe("ativo");
  }, 60000);

  test("o acerto muda antes de pagar: estorna, cancela com motivo e refaz (nada apagado); DRE continua batendo", async () => {
    const id = await pb(mb);
    const antes = await registro(id);
    // conferência achou mais uma peça vendida: vendido 200, comissão 20% = 40, final 160
    await adm.unsafe(`update public.kit_pre_baixas set vendido_final_cents=20000, valor_final_cents=16000 where id=$1`, [id]);
    const depois = await registro(id);
    expect(depois.versao).toBe(antes.versao + 1);
    expect([depois.vendido_cents, depois.comissao_cents].map(Number)).toEqual([20000, 4000]);
    const velho = await um<{ s: string; m: string }>(`select status::text s, cancel_reason m from public.financial_titles where id=$1`, [antes.comissao_title_id]);
    expect(velho.s).toBe("cancelado");
    expect(velho.m).toContain("recalculado");
    expect(Number((await um<{ n: string }>(`select count(*) n from public.financial_settlements where reversed_of in (select id from public.financial_settlements where idempotency_key like $1)`,
      [`comp-comissao:${id}%`])).n)).toBe(2);
    // receita = título do acerto (80) + diferença ainda sem título (a conferência real cria) + retida → 3.1.1 soma o que existe; comissão 40
    expect((await dre(bal.partyId!))["4.3.2"]).toBe(4000);
    // rodar de novo não muda nada
    await adm.unsafe(`select public.acerto_contabilizar($1)`, [id]);
    expect((await registro(id)).versao).toBe(depois.versao);
  }, 60000);

  test("comissão manual (Conta Azul) sai do DRE, fica guardada e volta se pedir; caixa não vê a conta de compensação", async () => {
    const com = (await um<{ id: string }>(`select id from public.chart_of_accounts where codigo='4.3.2' limit 1`)).id;
    const t = await rpc<{ id: string } | string>(master, "fin_title_create", { _payload: { direction: "payable", business_entity_id: empresa, party_id: gra.partyId,
      descricao: "COMISSÃO CONSULTORAS (lançada à mão)", emissao: hoje, competencia: hoje, valor_cents: 7500, chart_account_id: com, status: "ativo",
      parcelas: [{ valor_cents: 7500, vencimento: hoje }] } });
    expect(t.erro).toBeNull();
    const tid = typeof t.dados === "string" ? t.dados : (t.dados as { id: string }).id;
    expect((await dre(gra.partyId!))["4.3.2"]).toBe(15000);                  // antes: contada duas vezes
    await adm.unsafe(`select public.comissoes_manuais_guardar()`);
    expect((await dre(gra.partyId!))["4.3.2"]).toBe(7500);                   // depois: só a automática
    expect((await um<{ m: string }>(`select fora_dre_motivo m from public.financial_titles where id=$1`, [tid])).m).toContain("COMISSÃO CONSULTORAS");
    const c = await rpc<{ meses: { mes: string; automatica_cents: number; manual_guardada_cents: number }[]; pendentes: unknown[] }>(master, "comissoes_dre_conferencia", { _de: dia(-1), _ate: dia(1) });
    expect(c.erro).toBeNull();
    const mes = c.dados.meses.find((x) => x.mes === hoje.slice(0, 7))!;
    expect(Number(mes.manual_guardada_cents)).toBeGreaterThanOrEqual(7500);
    expect(c.dados.pendentes.length).toBeGreaterThanOrEqual(1);                 // a divergência do teste anterior aparece para o financeiro
    expect((await rpc(master, "comissao_manual_reincluir", { _title: tid })).erro).toBeNull();
    expect((await dre(gra.partyId!))["4.3.2"]).toBe(15000);
    await adm.unsafe(`select public.comissoes_manuais_guardar()`);
    // conta de compensação existe mas não aparece no resumo das contas (não é caixa)
    const comp = await um<{ id: string }>(`select id from public.financial_accounts where sem_caixa limit 1`);
    const ov = await rpc<unknown>(master, "fin_accounts_overview", {});
    expect(JSON.stringify(ov.dados ?? "")).not.toContain(comp.id);
    // contas antigas do tipo "compensação" (CHEQUES, cartão) têm histórico e continuam aparecendo: só a marcada sem_caixa sai
    const antiga = await um<{ id: string }>(`insert into public.financial_accounts (nome, kind, is_active) values ($1,'compensacao',true) returning id`, [`CHEQUES antiga ${marca}`]);
    const ov2 = await rpc<unknown>(master, "fin_accounts_overview", {});
    expect(JSON.stringify(ov2.dados ?? "")).toContain(antiga.id);
    expect(JSON.stringify(ov2.dados ?? "")).not.toContain(comp.id);
    expect((await rpc(cons, "comissoes_dre_conferencia", { _de: dia(-1), _ate: dia(1) })).ok).toBe(false);
    expect((await rpc(cons, "acerto_contabil_reprocessar", {})).ok).toBe(false);
  }, 60000);

  test("SmallData: comissão = valor do acerto − pago; sem pagamento registrado não inventa comissão", async () => {
    const cod = 900000 + Math.floor(Math.random() * 90000), rem = 800000 + Math.floor(Math.random() * 90000);
    await adm.unsafe(`insert into public.legado_consultoras (codcli, nome) values ($1,$2) on conflict do nothing`, [cod, `SD Fulana ${marca}`]);
    await adm.unsafe(`insert into public.legado_remessas (numero, emissao, status) values ($1,$2,'fechada') on conflict do nothing`, [rem, dia(-30)]);
    await adm.unsafe(`insert into public.legado_acertos_consultora (remessa, codcli, valor_cents, data, tipo, dinheiro_cents, cheque_cents, prazo_cents, boleto_cents, cartao_cents)
                      values ($1,$2,71899,$3,'remessa',46734,0,0,0,0), ($1,$4,50000,$3,'remessa',0,0,0,0,0)`, [rem, cod, dia(-1), cod + 1]);
    await adm.unsafe(`insert into public.legado_consultoras (codcli, nome) values ($1,$2) on conflict do nothing`, [cod + 1, `SD Beltrana ${marca}`]);
    const r = await rpc<{ linhas: { codcli: number; comissao_cents: number | null; vendido_cents: number; confiavel: boolean; dinheiro_cents: number }[];
      totais: Record<string, number> }>(master, "smalldata_acertos", { _de: dia(-3), _ate: dia(1), _remessa: rem, _busca: null });
    expect(r.erro).toBeNull();
    const a = r.dados.linhas.find((x) => x.codcli === cod)!, b = r.dados.linhas.find((x) => x.codcli === cod + 1)!;
    expect([a.vendido_cents, a.comissao_cents, a.dinheiro_cents, a.confiavel]).toEqual([71899, 25165, 46734, true]);   // 35%
    expect([b.comissao_cents, b.confiavel]).toEqual([null, false]);
    expect(Number(r.dados.totais["sem_registro"])).toBe(1);
    expect((await rpc(cons, "smalldata_acertos", { _de: dia(-3), _ate: dia(1) })).ok).toBe(false);
  });
});
