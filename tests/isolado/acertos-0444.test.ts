/**
 * 0444 (Diego, 01/12/2026) — Módulo ACERTOS: equipe e representante fazem o acerto da consultora.
 * Banco ISOLADO, dados sintéticos, transporte Asaas SIMULADO (nada sai para a rede).
 *  - duas maletas da mesma remessa = um acerto; a leitura das peças que voltaram é repartida entre as maletas;
 *  - o que não foi lido conta como vendido; peça paga pelo app nunca volta;
 *  - Conferido mostra as vendas pelo app no Asaas (pagas à Lardan, aguardando e com a consultora) e bate com o motor;
 *  - fechar = UM título; a equipe confere na hora (estoque volta) e o BI enxerga a venda;
 *  - pagamento: dinheiro (equipe → Caixa Acertos; representante → recibo dele), cheque ligado à parcela, cartão 6x com taxa e 3x sem.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, rpcServico, saldo, type Conta } from "./base";
import type { BancoAsaas } from "../../src/lib/asaas/banco";
import { SimuladorAsaas } from "../../src/lib/asaas/simulador";
import { gerarLinkDeCobranca } from "../../src/lib/asaas/cobranca";
import { acrescimoCartaoCents } from "../../src/lib/cartao-parcelas";

function exigir<T>(v: T | null | undefined): T { if (v == null) throw new Error("Dado obrigatório ausente no teste"); return v; }
const um = async <T>(sql: string, p: unknown[] = []) => exigir(((await adm.unsafe(sql, p)) as T[])[0]);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let seq = 0;

let master: Conta, rep: Conta, repOutro: Conta, gra: Conta, bal: Conta;
let deposito = "", praca = "", remessa = "", m1 = "", m2 = "", mb = "", vA = "", vB = "", vC = "";
let empresa = "", contaAsaas = "", clienteExt = "";

type Conferido = {
  grupo: boolean; situacao: string; status: string; escaneado: boolean; origem: string | null;
  calculo: Record<string, number>; pecas: { enviadas: number; devolvidas: number; vendidas: number };
  vendas_app: { pedidos: { pedido: string; tipo: string; valor_cents: number; cliente: string }[]; pago_lardan_cents: number; aguardando_cents: number; com_consultora_cents: number; total_cents: number };
  adiantamentos: { valor_cents: number; usado_neste_cents: number }[];
  pagamento: { installment_id: string; saldo_cents: number; recebimentos: { valor_cents: number; conta: string }[]; cheques: unknown[] } | null;
  itens: { cycle_id: string; variant_id: string; enviada: number; app: number; vendida: number; devolvida: number }[];
  maletas: { cycle_id: string }[]; ciclo: { acerto_em: string; remessa: number }; pode: { escrever: boolean; conferir_aqui: boolean };
};

async function entregarEAceitar(c: Conta, id: string, itens: [string, number][]) {
  for (const [v, q] of itens) { const r = await rpc(master, "kit_item_upsert", { _cycle: id, _variant: v, _qty: q }); if (r.erro) throw new Error(r.erro); }
  for (const f of ["kit_conferir", "kit_expedir"]) {
    const r = await rpc(master, f, f === "kit_conferir" ? { _cycle: id, _note: null } : { _cycle: id, _payload: { rota: "direta" } });
    if (r.erro) throw new Error(`${f}: ${r.erro}`);
  }
  const t = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 order by seq limit 1`, [id])).id;
  const t1 = await rpc(c, "kit_transfer_confirm", { _transfer: t, _payload: {} });
  if (t1.erro) throw new Error(t1.erro);
  const a = await rpc(c, "kit_aceitar", { _cycle: id, _idempotency_key: `ac-${id}`, _itens: itens.map(([v, q]) => ({ variant_id: v, qty_accepted: q, qty_divergent: 0 })) });
  if (a.erro) throw new Error(a.erro);
}

/** pedido do app (vitrine) com peças de uma maleta */
async function novaParcela(party: string) {
  const t = await um<{ id: string }>(`insert into public.financial_titles (direction, party_id, descricao, valor_cents, status) values ('receivable',$1,'pedido app',1,'ativo') returning id`, [party]);
  return (await um<{ id: string }>(`insert into public.financial_installments (title_id, numero, vencimento, valor_cents) values ($1,1,current_date,1) returning id`, [t.id])).id;
}
async function pedido(c: Conta, cycle: string, variant: string, preco: number, tipo: "pago_lardan" | "aguardando" | "dinheiro") {
  seq += 1;
  const instPedido = tipo === "dinheiro" ? null : await novaParcela(exigir(c.partyId));
  const o = await um<{ id: string; code: string }>(
    `insert into public.sales_orders (code, consultora_party_id, customer_name, status, payment_status, pay_method, pay_installment_id, pay_paid_at, subtotal_cents, items_count)
     values ($1,$2,'Maria Aparecida Souza',$3::sales_order_status,$4::sales_payment_status,$5,$6,$7,$8,1) returning id, code`,
    [`AC-${marca}-${seq}`, c.partyId,
     tipo === "aguardando" ? "aguardando_pagamento" : "concluido",
     tipo === "aguardando" ? "pendente" : "pago",
     tipo === "dinheiro" ? "dinheiro" : "pix",
     instPedido,
     tipo === "aguardando" ? null : new Date().toISOString(), preco]);
  await adm.unsafe(`insert into public.sales_order_items (order_id, variant_id, cycle_id, quantity, unit_price_cents, product_name) values ($1,$2,$3,1,$4,'Peça teste')`, [o.id, variant, cycle, preco]);
  return o.code;
}

beforeAll(async () => {
  master = await criarConta({ nome: `ac-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `ac-rep-${marca}`, papeis: ["representante"], comParty: true });
  repOutro = await criarConta({ nome: `ac-rep2-${marca}`, papeis: ["representante"], comParty: true });
  gra = await criarConta({ nome: `ac-gra-${marca}`, papeis: ["consultora"], comParty: true });
  bal = await criarConta({ nome: `ac-balcao-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`ac-${marca}`);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça AC ${marca}`])).linhas.at(0)?.id ?? "";
  for (const c of [gra, bal]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`,
      [c.partyId, praca, c === gra ? rep.partyId : null]);
  }
  vA = await criarVariante(`ac-a-${marca}`, 10000);
  vB = await criarVariante(`ac-b-${marca}`, 5000);
  vC = await criarVariante(`ac-c-${marca}`, 3000);
  for (const v of [vA, vB, vC]) await porEstoque(v, deposito, 50);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`AC ${marca}`])).id;
  empresa = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`AC Emp ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, empresa, fin]);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%'),(20000,25,'25%'),(50000,30,'30%')`);
  // Asaas simulado da empresa da cobrança + cliente = a consultora
  contaAsaas = (await um<{ id: string }>(
    `insert into public.asaas_accounts (label, environment, state, owner_entity_id, opening_balance_strategy, external_account_id, financial_account_id)
     values ($1,'sandbox','simulada',$2,'ignorar_anteriores',$3,$4) returning id`, [`AC ${marca}`, empresa, `acc_${marca}`, fin])).id;
  clienteExt = `cus_ac_${marca}`;
  await adm.unsafe(`insert into public.asaas_customers (account_id, external_id, name, party_id, match_status) values ($1,$2,'ISO',$3,'vinculado')`, [contaAsaas, clienteExt, gra.partyId]);

  remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: dia(7) })).dados.id;
  m1 = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: gra.partyId })).dados.cycle_id;
  m2 = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_segunda_maleta", { _remessa: remessa, _consultora: gra.partyId, _motivo: "Duas maletas para a mesma consultora" })).dados.cycle_id;
  mb = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: bal.partyId })).dados.cycle_id;
  await entregarEAceitar(gra, m1, [[vA, 3], [vB, 2]]);
  await entregarEAceitar(gra, m2, [[vB, 2], [vC, 4]]);
  await entregarEAceitar(bal, mb, [[vA, 2], [vC, 2]]);
  // vendas pelo app dentro do ciclo
  await pedido(gra, m1, vA, 10000, "pago_lardan");   // cliente pagou à Lardan pelo Asaas → abate
  await pedido(gra, m2, vC, 3000, "aguardando");     // link aberto, ainda não pagou
  await pedido(gra, m2, vB, 5000, "dinheiro");       // ficou com a consultora
});

describe("0444 — acerto em grupo pelo representante", () => {
  test("lista do módulo: um acerto só para as duas maletas; o outro representante não vê", async () => {
    const l = await rpc<{ cycle_id: string; n_maletas: number; situacao: string; consultora: string }[]>(rep, "acertos_lista", { _remessa: remessa });
    expect(l.erro).toBeNull();
    const meu = l.dados.filter((x) => x.consultora.includes(`ac-gra-${marca}`));
    expect(meu.length).toBe(1);
    expect(meu[0]).toMatchObject({ n_maletas: 2, situacao: "a_fazer" });
    expect(l.dados.some((x) => x.consultora.includes(`ac-balcao-${marca}`))).toBe(false);   // sem representante → só a equipe
    const outro = await rpc<unknown[]>(repOutro, "acertos_lista", { _remessa: remessa });
    expect(outro.dados.length).toBe(0);
    expect((await rpc(gra, "acertos_lista", { _remessa: remessa })).erro).not.toBeNull();
    const eq = await rpc<{ consultora: string }[]>(master, "acertos_lista", { _remessa: remessa });
    expect(eq.dados.length).toBe(2);
    // equipe olhando o portal de um representante: só a carteira dele
    const espelho = await rpc<{ consultora: string }[]>(master, "acertos_lista", { _remessa: remessa, _rep: rep.partyId });
    expect(espelho.dados.length).toBe(1);
  });

  test("leitura errada é recusada: peça paga no app, a mais, de fora; consultora e outro representante não leem", async () => {
    // vA: 3 enviadas, 1 paga no app → no máximo 2 podem voltar
    const r1 = await rpc(rep, "acerto_devolucao", { _cycle: m1, _leituras: [{ variant_id: vA, qtd: 3 }] });
    expect(r1.erro).toContain("feita(s) pelo app"); // 0491: paga ou fiado
    const r2 = await rpc(rep, "acerto_devolucao", { _cycle: m1, _leituras: [{ variant_id: vC, qtd: 5 }] });
    expect(r2.erro).toContain("mas foram 4");
    const fora = await criarVariante(`ac-fora-${marca}`, 1000);
    expect((await rpc(rep, "acerto_devolucao", { _cycle: m1, _leituras: [{ variant_id: fora, qtd: 1 }] })).erro).toContain("não é deste acerto");
    expect((await rpc(repOutro, "acerto_devolucao", { _cycle: m1, _leituras: [] })).ok).toBe(false);
    expect((await rpc(gra, "acerto_devolucao", { _cycle: m1, _leituras: [] })).ok).toBe(false);
    expect((await rpc(rep, "acerto_fechar", { _cycle: m1 })).erro).toContain("Leia as peças");
  });

  test("0504 — bipagem salva para continuar depois e resetar acerto: nada se perde ao fechar a tela, reset volta ao zero", async () => {
    type Rasc = { leituras: { variant_id: string; qtd: number }[]; pecas: number; salvo_em: string } | null;
    expect((await rpc<Rasc>(rep, "acerto_rascunho_ler", { _cycle: m1 })).dados).toBeNull();
    // salva pela maleta 1, lê pela maleta 2: é o mesmo acerto
    const s1 = await rpc<{ pecas: number }>(rep, "acerto_rascunho_salvar", { _cycle: m1, _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vC, qtd: 2 }] });
    expect(s1.erro).toBeNull(); expect(s1.dados.pecas).toBe(3);
    const l1 = await rpc<Rasc>(rep, "acerto_rascunho_ler", { _cycle: m2 });
    expect(l1.dados?.pecas).toBe(3); expect(l1.dados?.leituras.length).toBe(2);
    expect((await rpc<Rasc>(master, "acerto_rascunho_ler", { _cycle: m1 })).dados?.pecas).toBe(3); // a equipe continua de onde o representante parou
    // guardar a bipagem não confere nada: o acerto segue sem leitura
    expect((await rpc<Conferido>(rep, "acerto_conferido", { _cycle: m1 })).dados.escaneado).toBe(false);
    // quem não é da carteira não salva, não lê e não reseta
    for (const c of [repOutro, gra]) {
      expect((await rpc(c, "acerto_rascunho_salvar", { _cycle: m1, _leituras: [] })).ok).toBe(false);
      expect((await rpc(c, "acerto_rascunho_ler", { _cycle: m1 })).ok).toBe(false);
      expect((await rpc(c, "acerto_resetar", { _cycle: m1 })).ok).toBe(false);
    }
    expect((await rpc(rep, "acerto_rascunho_salvar", { _cycle: m1, _leituras: [{ variant_id: "x", qtd: 1 }] })).erro).toContain("inválidas");
    // conferência mais nova vale mais que a bipagem guardada antes
    const conf = await rpc<Conferido>(rep, "acerto_devolucao", { _cycle: m1, _leituras: [{ variant_id: vA, qtd: 2 }] });
    expect(conf.erro).toBeNull(); expect(conf.dados.escaneado).toBe(true); expect(conf.dados.pecas.devolvidas).toBe(2);
    expect((await rpc<Rasc>(rep, "acerto_rascunho_ler", { _cycle: m1 })).dados).toBeNull();
    // continua bipando depois de conferir, guarda de novo e reseta tudo
    expect((await rpc(rep, "acerto_rascunho_salvar", { _cycle: m2, _leituras: [{ variant_id: vA, qtd: 2 }, { variant_id: vB, qtd: 1 }] })).erro).toBeNull();
    expect((await rpc<Rasc>(rep, "acerto_rascunho_ler", { _cycle: m1 })).dados?.pecas).toBe(3);
    const zero = await rpc<Conferido>(rep, "acerto_resetar", { _cycle: m2 });
    expect(zero.erro).toBeNull();
    expect(zero.dados.escaneado).toBe(false); expect(zero.dados.status).toBe("aberta");
    expect(zero.dados.itens.every((i) => Number(i.vendida) === Number(i.app))).toBe(true); // só as vendas do app continuam contando
    expect((await rpc<Rasc>(rep, "acerto_rascunho_ler", { _cycle: m1 })).dados).toBeNull();
    expect((await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='acerto.resetado' and entity_id=$1`, [m2])).n).toBe(1);
    expect((await rpc(rep, "acerto_fechar", { _cycle: m1 })).erro).toContain("Leia as peças");
  });

  test("lê as peças das duas maletas juntas: repartidas certo; o resto é vendido; Conferido bate com o motor", async () => {
    // voltaram: A 1, B 2, C 2 (sem dizer de qual maleta)
    const r = await rpc<Conferido>(rep, "acerto_devolucao", { _cycle: m2, _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vB, qtd: 1 }, { variant_id: vB, qtd: 1 }, { variant_id: vC, qtd: 2 }] });
    expect(r.erro).toBeNull();
    const c = r.dados;
    expect(c.grupo).toBe(true);
    expect(c.escaneado).toBe(true);
    expect(c.origem).toBe("campo");
    const it = (cy: string, v: string) => exigir(c.itens.find((x) => x.cycle_id === cy && x.variant_id === v));
    // B: m1 pode devolver 2; m2 tem 1 paga em dinheiro pelo app → as 2 lidas vão para m1
    expect([it(m1, vA).vendida, it(m1, vB).vendida, it(m2, vB).vendida, it(m2, vC).vendida]).toEqual([2, 0, 2, 2]);
    expect(it(m2, vB).app).toBe(1);
    expect(c.pecas).toEqual({ enviadas: 11, devolvidas: 5, vendidas: 6 });
    // vendido 2×100 + 2×50 + 2×30 = 360 → faixa 25% (soma das maletas) → comissão 90 → recebido pelo Asaas 100 → paga 170
    expect(c.calculo).toMatchObject({ vendido_cents: 36000, comissao_pct: 25, comissao_cents: 9000, recebido_lardan_cents: 10000, valor_pagar_cents: 17000 });
    expect(c.vendas_app).toMatchObject({ pago_lardan_cents: 10000, aguardando_cents: 3000, com_consultora_cents: 5000, total_cents: 18000 });
    expect(c.vendas_app.pedidos.map((p) => p.tipo).sort()).toEqual(["aguardando", "com_consultora", "pago_lardan"]);
    expect(exigir(c.vendas_app.pedidos[0]).cliente).toBe("Maria A.");
    // o mesmo número que o app da consultora mostra
    const g = await rpc<{ calculo: Record<string, number> }>(gra, "pre_baixa_grupo_ler", { _cycle: m1 });
    expect(Number(g.dados.calculo["valor_pagar_cents"])).toBe(17000);
    expect(Number(g.dados.calculo["recebido_lardan_cents"])).toBe(Number(c.vendas_app.pago_lardan_cents));
    // ler de novo = recontar (substitui)
    const r2 = await rpc<Conferido>(rep, "acerto_devolucao", { _cycle: m1, _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vB, qtd: 2 }, { variant_id: vC, qtd: 2 }] });
    expect(Number(r2.dados.calculo["valor_pagar_cents"])).toBe(17000);
    const l = await rpc<{ consultora: string; situacao: string }[]>(rep, "acertos_lista", { _remessa: remessa });
    expect(exigir(l.dados.find((x) => x.consultora.includes(`ac-gra-${marca}`))).situacao).toBe("conferido");
  });

  test("representante fecha: UM título com o total; não confere na hora; clique duplo devolve o mesmo", async () => {
    expect((await rpc(rep, "acerto_fechar", { _cycle: m1, _conferir: true })).erro).toContain("Só a equipe");
    const f = await rpc<{ installment_id: string; valor_pagar_cents: number; conferido: Conferido }>(rep, "acerto_fechar", { _cycle: m1 });
    expect(f.erro).toBeNull();
    expect(Number(f.dados.valor_pagar_cents)).toBe(17000);
    expect(f.dados.conferido.situacao).toBe("aguardando_pagamento");
    expect(exigir(f.dados.conferido.pagamento).saldo_cents).toBe(17000);
    const t = await um<{ n: number }>(`select count(*)::int n from public.financial_titles where party_id=$1 and sistema_origem='pre_baixa' and status<>'cancelado'`, [gra.partyId]);
    expect(t.n).toBe(1);
    const d = await rpc<{ installment_id: string; repetida: boolean }>(rep, "acerto_fechar", { _cycle: m2 });
    expect(d.dados).toMatchObject({ installment_id: f.dados.installment_id, repetida: true });
    const a = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='acerto.fechado' and actor_id=$1`, [rep.uid]);
    expect(a.n).toBe(2);
  });

  test("pagamento: cartão 6x leva a taxa, 3x não; dinheiro do representante vai para o recibo dele; cheque fica ligado à parcela", async () => {
    const inst = (await um<{ i: string }>(`select installment_id::text i from public.kit_pre_baixas where cycle_id=$1`, [m1])).i;
    // só quem pode cobra
    expect((await rpc(repOutro, "acerto_parcela_cobravel", { _inst: inst })).ok).toBe(false);
    expect((await rpc<{ cycle_id: string }>(rep, "acerto_parcela_cobravel", { _inst: inst })).dados.cycle_id).toBeTruthy();
    const servico: BancoAsaas = { async rpc<T>(fn: string, a: Record<string, unknown>) { const r = await rpcServico<T>(fn, a); if (!r.ok) throw new Error(r.erro ?? "falhou"); return r.dados; } };
    const comoRep: BancoAsaas = { async rpc<T>(fn: string, a: Record<string, unknown>) {
      if (fn !== "asaas_cobranca_preparar") return servico.rpc<T>(fn, a);
      return servico.rpc<T>("acerto_asaas_preparar", { _actor: master.uid, _user: rep.uid, _payload: a["_payload"] });
    } };
    const comoIntruso: BancoAsaas = { async rpc<T>(fn: string, a: Record<string, unknown>) {
      return servico.rpc<T>("acerto_asaas_preparar", { _actor: master.uid, _user: repOutro.uid, _payload: a["_payload"] });
    } };
    const sim = new SimuladorAsaas({ conta: contaAsaas, semente: `ac-${marca}` });
    sim.semearCliente({ id: clienteExt, name: "ISO", cpfCnpj: null, email: null });
    await expect(gerarLinkDeCobranca(comoIntruso, servico, sim, { installmentId: inst, billingType: "CREDIT_CARD", parcelasCartao: 6 }, { actor: master.uid })).rejects.toThrow();
    const r6 = await gerarLinkDeCobranca(comoRep, servico, sim, { installmentId: inst, billingType: "CREDIT_CARD", parcelasCartao: 6 }, { actor: master.uid });
    expect(r6.state).toBe("criada");
    const cs = (await adm.unsafe(`select value_cents::int v, acrescimo_cartao_cents::int a from public.asaas_charges where installment_id=$1`, [inst])) as { v: number; a: number }[];
    expect(cs.length).toBe(6);
    expect(cs.reduce((s, x) => s + x.a, 0)).toBe(acrescimoCartaoCents(17000, 6));
    expect(acrescimoCartaoCents(17000, 3)).toBe(0);
    // dinheiro em parte pelo representante → recibo e conta Retido
    const din = await rpc<{ quem: string; numero: number; saldo_restante_cents: number }>(rep, "acerto_dinheiro_receber",
      { _installment: inst, _valor_cents: 7000, _chave: crypto.randomUUID(), _obs: "parte em dinheiro" });
    expect(din.erro).toBeNull();
    expect(din.dados.quem).toBe("representante");
    expect(Number(din.dados.saldo_restante_cents)).toBe(10000);
    // cheque do resto, ligado à parcela
    const chq = await rpc<string>(rep, "acerto_cheque_registrar", { _installment: inst, _payload: { numero: `C${marca}`, banco: "001", emitente_nome: "Fulana", valor_cents: 10000, bom_para: dia(10) } });
    expect(chq.erro).toBeNull();
    expect((await um<{ i: string }>(`select installment_id::text i from public.fin_cheques where id=$1`, [chq.dados])).i).toBe(inst);
    expect((await rpc(rep, "acerto_cheque_registrar", { _installment: inst, _payload: { numero: "x1", emitente_nome: "F", valor_cents: 500, bom_para: dia(10) } })).erro).toContain("cheques em custódia");
    const c = await rpc<Conferido>(rep, "acerto_conferido", { _cycle: m1 });
    expect(exigir(c.dados.pagamento).saldo_cents).toBe(10000);
    expect(exigir(c.dados.pagamento).cheques.length).toBe(1);
    expect(exigir(c.dados.pagamento).recebimentos.reduce((s, x) => s + Number(x.valor_cents), 0)).toBe(7000);
    // 0448: financeiro deposita; compensar à mão com o acerto em aberto é recusado (não lança dinheiro).
    // A liberação do depósito é conciliada na baixa do acerto e o cheque vira Compensado sozinho.
    const banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`AC Banco ${marca}`])).id;
    expect((await rpc(master, "fin_cheque_mudar", { _id: chq.dados, _para: "depositado", _payload: { account_id: banco } })).erro).toBeNull();
    expect((await rpc(master, "fin_cheque_mudar", { _id: chq.dados, _para: "compensado", _payload: {} })).erro).toContain("Concilie");
    const conc = await rpc(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: banco, data: dia(0), valor_cents: 10000,
      referencia: "LIBERAÇÃO DE DEPÓSITO BLOQUEADO", idempotency_key: `ac-chq-${marca}`, alocacoes: [{ installment_id: inst, valor_cents: 10000 }] } });
    expect(conc.erro).toBeNull();
    expect((await um<{ s: string }>(`select status s from public.fin_cheques where id=$1`, [chq.dados])).s).toBe("compensado");
    expect(Number((await rpcServico<number>("fin_installment_saldo", { _installment: inst })).dados)).toBe(0);
    expect((await rpc<{ situacao: string }>(gra, "pre_baixa_ler", { _cycle: m1 })).dados.situacao).toBe("aguardando_conferencia");
  });
});

describe("0444 — acerto no balcão pela equipe (peças na mão)", () => {
  test("equipe lê, fecha e confere na hora: estoque volta, maleta encerra, dinheiro no Caixa Acertos, BI vê a venda", async () => {
    // voltaram A 1 e C 2 → vendeu 1 A = 100 → 20% → paga 80
    const r = await rpc<Conferido>(master, "acerto_devolucao", { _cycle: mb, _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vC, qtd: 2 }] });
    expect(r.erro).toBeNull();
    expect(r.dados.grupo).toBe(false);
    expect(r.dados.origem).toBe("balcao");
    expect(r.dados.calculo).toMatchObject({ vendido_cents: 10000, comissao_pct: 20, valor_pagar_cents: 8000 });
    const estoqueAntes = Number(await saldo(vC, deposito));
    const f = await rpc<{ installment_id: string; conferencia: { status: string; diferenca_cents: number }[]; conferido: Conferido }>(master, "acerto_fechar", { _cycle: mb, _conferir: true });
    expect(f.erro).toBeNull();
    expect(f.dados.conferencia).toEqual([{ cycle_id: mb, status: "encerrada", diferenca_cents: 0 } as never]);
    expect((await um<{ s: string }>(`select status s from public.kit_cycles where id=$1`, [mb])).s).toBe("encerrada");
    const estoqueDepois = Number(await saldo(vC, deposito));
    expect(estoqueDepois - estoqueAntes).toBe(2);
    // dinheiro recebido pela equipe → conta Caixa Acertos, parcela liquidada; clique duplo não recebe de novo
    const chave = crypto.randomUUID();
    const d = await rpc<{ quem: string; saldo_restante_cents: number }>(master, "acerto_dinheiro_receber", { _installment: f.dados.installment_id, _valor_cents: 8000, _chave: chave, _obs: null });
    expect(d.erro).toBeNull();
    expect(d.dados).toMatchObject({ quem: "equipe" });
    expect(Number(d.dados.saldo_restante_cents)).toBe(0);
    expect((await rpc<{ repetido: boolean }>(master, "acerto_dinheiro_receber", { _installment: f.dados.installment_id, _valor_cents: 8000, _chave: chave, _obs: null })).dados.repetido).toBe(true);
    const c = await rpc<Conferido>(master, "acerto_conferido", { _cycle: mb });
    expect(exigir(c.dados.pagamento).recebimentos.at(0)?.conta).toContain("Caixa Acertos");
    expect(c.dados.situacao).toBe("encerrada");
    // BI / cockpit leem o acerto
    const rel = await rpcServico<{ vendido_cents: number; pecas: number }>("consultora_vendido_ciclo", { _cycle: mb });
    expect(rel.erro).toBeNull();
    expect(Number(rel.dados.vendido_cents)).toBe(10000);
    expect(Number(rel.dados.pecas)).toBe(1);
    const relat = await rpc<unknown>(master, "acertos_relatorio", { _de: dia(-1), _ate: dia(30) });
    expect(relat.erro).toBeNull();
    const lst = await rpc<{ consultora: string; situacao: string }[]>(master, "acertos_lista", { _remessa: remessa });
    expect(exigir(lst.dados.find((x) => x.consultora.includes(`ac-balcao-${marca}`))).situacao).toBe("encerrado");
  });

  test("leitura do representante não pode ser 'conferida na hora' pela equipe", async () => {
    const r = await rpc(master, "acerto_fechar", { _cycle: m1, _conferir: true });
    expect(r.erro).toContain("não foi lida pela equipe");
    // e nada mudou: continua fechada aguardando o retorno
    expect((await um<{ s: string }>(`select status s from public.kit_pre_baixas where cycle_id=$1`, [m1])).s).toBe("fechada");
  });
});


describe("0444 — proteção adicional da carteira e busca", () => {
  test("colaboradora com kit.manage não vê nem opera a carteira de outro representante", async () => {
    const colab = await criarConta({ nome: `ac-colab-${marca}`, papeis: [], comParty: true });
    await adm.unsafe("insert into party_roles(party_id,role) values ($1,'colaborador')", [colab.partyId]);
    await adm.unsafe("insert into consultant_profiles(party_id,representative_party_id) values ($1,$2) on conflict(party_id) do update set representative_party_id=excluded.representative_party_id", [colab.partyId, repOutro.partyId]);
    expect((await rpcServico("colab_acesso_registrar", { _user_id: colab.uid, _party_id: colab.partyId, _codigo: String(91000000 + Math.floor(Math.random() * 1000000)), _actor: master.uid })).erro).toBeNull();
    expect((await rpcServico("colab_modulos_definir", { _user_id: colab.uid, _caps: ["registry.view", "kit.view", "kit.manage"], _financeiro: false, _actor: master.uid })).erro).toBeNull();
    const lista = await rpc<{ cycle_id: string }[]>(colab, "acertos_lista", { _remessa: remessa });
    expect(lista.erro).toBeNull();
    expect(lista.dados.some((i) => i.cycle_id === m1 || i.cycle_id === m2)).toBe(false);
    expect((await rpc(colab, "acerto_conferido", { _cycle: m1 })).ok).toBe(false);
    expect((await rpc(colab, "acerto_devolucao", { _cycle: m1, _leituras: [] })).ok).toBe(false);
    const inst = (await um<{ i: string }>("select installment_id::text i from kit_pre_baixas where cycle_id=$1", [m1])).i;
    expect((await rpcServico("acerto_asaas_preparar", { _actor: master.uid, _user: colab.uid, _payload: { installment_id: inst, billing_type: "PIX" } })).ok).toBe(false);
  });
  test("busca por partes e código preserva o acerto agrupado", async () => {
    const porParte = await rpc<unknown[]>(rep, "acertos_lista", { _remessa: remessa, _busca: `GRA AC`, _situacao: "" });
    expect(porParte.erro).toBeNull();
    expect(porParte.dados.length).toBe(1);
    const codigo = (await um<{ c: string }>("select code c from parties where id=$1", [gra.partyId])).c;
    const porCodigo = await rpc<unknown[]>(rep, "acertos_lista", { _remessa: remessa, _busca: codigo, _situacao: "" });
    expect(porCodigo.erro).toBeNull();
    expect(porCodigo.dados.length).toBe(1);
  });
});

describe("pagamento combinado do acerto", () => {
  async function novoAcerto() {
    const cons = await criarConta({ nome: `ac-misto-${marca}-${++seq}`, papeis: ["consultora"], comParty: true });
    await adm.unsafe("insert into party_roles(party_id,role) values ($1,'consultora') on conflict do nothing", [cons.partyId]);
    await adm.unsafe("insert into consultant_profiles(party_id,praca_id,representative_party_id) values ($1,$2,$3) on conflict(party_id) do update set praca_id=excluded.praca_id,representative_party_id=excluded.representative_party_id", [cons.partyId,praca,rep.partyId]);
    await adm.unsafe("insert into asaas_customers(account_id,external_id,name,party_id,match_status) values ($1,$2,'ISO',$3,'vinculado')", [contaAsaas,`cus_misto_${marca}_${seq}`,cons.partyId]);
    const ciclo = (await rpc<{ cycle_id: string }>(master,"remessa_abrir_maleta",{ _remessa:remessa,_consultora:cons.partyId })).dados.cycle_id;
    await entregarEAceitar(cons,ciclo,[[vA,3]]);
    expect((await rpc(rep,"acerto_devolucao",{ _cycle:ciclo,_leituras:[] })).erro).toBeNull();
    const fechado = await rpc<{ installment_id: string; valor_pagar_cents: number }>(rep,"acerto_fechar",{ _cycle:ciclo });
    expect(fechado.erro).toBeNull();
    expect(Number(fechado.dados.valor_pagar_cents)).toBe(22500);
    return fechado.dados.installment_id;
  }
  test("Pix + dinheiro: 70 recebidos e 155 no Pix; um título, repetição sem dinheiro duplicado", async () => {
    const inst=await novoAcerto(), chave=crypto.randomUUID();
    const parte=await rpc<{ pix_cents:number }>(rep,"acerto_parte_registrar",{ _installment:inst,_forma:"dinheiro",_valor_cents:7000,_chave:chave,_payload:{} });
    expect(parte.erro).toBeNull();expect(Number(parte.dados.pix_cents)).toBe(15500);
    const prep=await rpcServico<{ id:string }>("acerto_asaas_preparar",{ _actor:master.uid,_user:rep.uid,_payload:{ installment_id:inst,billing_type:"PIX" } });
    expect(prep.erro).toBeNull();
    expect(Number((await um<{ v:number }>("select value_cents v from asaas_charge_intents where id=$1",[prep.dados.id])).v)).toBe(15500);
    expect((await rpc(rep,"acerto_parte_registrar",{ _installment:inst,_forma:"dinheiro",_valor_cents:7000,_chave:chave,_payload:{} })).erro).toBeNull();
    expect(Number((await rpcServico<number>("fin_installment_saldo",{ _installment:inst })).dados)).toBe(15500);
    expect((await rpc(rep,"acerto_parte_registrar",{ _installment:inst,_forma:"dinheiro",_valor_cents:1000,_chave:crypto.randomUUID(),_payload:{} })).erro).toContain("cobrança Asaas");
  });
  test("Pix + cheque: cheque de 70 não baixa a dívida; Pix cobra 155; equipe e representante usam o mesmo acerto", async () => {
    const inst=await novoAcerto(), payload={ numero:`M${marca}`,banco:"001",emitente_nome:"Pessoa de teste",bom_para:dia(10) };
    const parte=await rpc<{ pix_cents:number }>(master,"acerto_parte_registrar",{ _installment:inst,_forma:"cheque",_valor_cents:7000,_chave:crypto.randomUUID(),_payload:payload });
    expect(parte.erro).toBeNull();expect(Number(parte.dados.pix_cents)).toBe(15500);
    expect(Number((await rpcServico<number>("fin_installment_saldo",{ _installment:inst })).dados)).toBe(22500);
    const s=await rpc<{ saldo_cents:number; cheques_cents:number; pix_cents:number }>(rep,"acerto_pagamento_saldos",{ _installment:inst });
    expect(s.dados).toMatchObject({saldo_cents:22500,cheques_cents:7000,pix_cents:15500});
    const prep=await rpcServico<{ id:string }>("acerto_asaas_preparar",{ _actor:master.uid,_user:rep.uid,_payload:{ installment_id:inst,billing_type:"PIX" } });
    expect(prep.erro).toBeNull();expect(Number((await um<{ v:number }>("select value_cents v from asaas_charge_intents where id=$1",[prep.dados.id])).v)).toBe(15500);
    expect((await rpc<{repetido:boolean}>(master,"acerto_parte_registrar",{ _installment:inst,_forma:"cheque",_valor_cents:7000,_chave:crypto.randomUUID(),_payload:payload })).dados.repetido).toBe(true);
    expect((await um<{ n:number }>("select count(*)::int n from fin_cheques where installment_id=$1",[inst])).n).toBe(1);
    const cliente=await um<{ external_id:string }>("select c.external_id from asaas_customers c join financial_installments i on i.id=$1 join financial_titles t on t.id=i.title_id where c.party_id=t.party_id and c.account_id=$2",[inst,contaAsaas]);
    const banco:BancoAsaas={async rpc<T>(fn:string,a:Record<string,unknown>){const r=await rpcServico<T>(fn,a);if(r.erro)throw new Error(r.erro);return r.dados;}};
    const usuario:BancoAsaas={async rpc<T>(fn:string,a:Record<string,unknown>){return banco.rpc<T>(fn==="asaas_cobranca_preparar"?"acerto_asaas_preparar":fn,fn==="asaas_cobranca_preparar"?{_actor:master.uid,_user:rep.uid,_payload:a["_payload"]}:a);}};
    const sim=new SimuladorAsaas({conta:contaAsaas,semente:`misto-${marca}`});sim.semearCliente({id:cliente.external_id,name:"ISO",cpfCnpj:null,email:null});
    const link=await gerarLinkDeCobranca(usuario,banco,sim,{installmentId:inst,billingType:"PIX"},{actor:master.uid});
    expect(link.state).toBe("criada");
    const charge=await um<{id:string;external_id:string;value_cents:number}>("select id,external_id,value_cents from asaas_charges where installment_id=$1",[inst]);
    expect(Number(charge.value_cents)).toBe(15500);
    const ev=await um<{id:string}>("insert into asaas_events(account_id,external_id,event,charge_external_id,event_at,payload) values ($1,$2,'PAYMENT_RECEIVED',$3,now(),$4::text::jsonb) returning id",[contaAsaas,`evt_misto_${marca}`,charge.external_id,JSON.stringify({valuePaidCents:15500,feeCents:0,netValueCents:15500,paymentDate:dia(0)})]);
    const processarEvento=()=>adm.begin(async(tx)=>{await tx.unsafe("set local role service_role");await tx.unsafe("select set_config('lardan.test_role','service_role',true),set_config('lardan.test_uid','',true)");return tx.unsafe("select public.asaas_evento_processar($1::uuid) r",[ev.id]);});
    expect((await processarEvento()).length).toBe(1);
    expect(Number((await rpcServico<number>("fin_installment_saldo",{_installment:inst})).dados)).toBe(7000);
    expect((await processarEvento()).length).toBe(1);
    expect(Number((await rpcServico<number>("fin_installment_saldo",{_installment:inst})).dados)).toBe(7000);
  });
  test("0504 — Pix a prazo: o saldo vence na data escolhida e o boleto com Pix sai com essa data; acerto fechado não reseta", async () => {
    const inst = await novoAcerto(), prazo = dia(20);
    expect((await rpc(rep, "acerto_prazo_definir", { _installment: inst, _vencimento: dia(-1) })).erro).toContain("depois de hoje");
    expect((await rpc(rep, "acerto_prazo_definir", { _installment: inst, _vencimento: dia(93) })).erro).toContain("90 dias"); // Diego 10/12: até 90 dias
    expect((await rpc(repOutro, "acerto_prazo_definir", { _installment: inst, _vencimento: prazo })).ok).toBe(false);
    const d = await rpc<{ vencimento: string; cycle_id: string }>(rep, "acerto_prazo_definir", { _installment: inst, _vencimento: prazo });
    expect(d.erro).toBeNull();
    const parc = await um<{ v: string; st: string; saldo: number }>(`select vencimento::text v, settlement_status st, public.fin_installment_saldo(id)::int saldo from public.financial_installments where id=$1`, [inst]);
    expect(parc.v).toBe(prazo); expect(parc.saldo).toBe(22500); // continua devendo tudo, agora com vencimento futuro
    expect((await rpc(rep, "acerto_resetar", { _cycle: d.dados.cycle_id })).erro).toContain("já foi fechado");
    expect((await rpc(rep, "acerto_rascunho_salvar", { _cycle: d.dados.cycle_id, _leituras: [] })).erro).toContain("já foi fechado");
    const cliente = await um<{ external_id: string }>("select c.external_id from asaas_customers c join financial_installments i on i.id=$1 join financial_titles t on t.id=i.title_id where c.party_id=t.party_id and c.account_id=$2", [inst, contaAsaas]);
    const banco: BancoAsaas = { async rpc<T>(fn: string, a: Record<string, unknown>) { const r = await rpcServico<T>(fn, a); if (r.erro) throw new Error(r.erro); return r.dados; } };
    const usuario: BancoAsaas = { async rpc<T>(fn: string, a: Record<string, unknown>) { return banco.rpc<T>(fn === "asaas_cobranca_preparar" ? "acerto_asaas_preparar" : fn, fn === "asaas_cobranca_preparar" ? { _actor: master.uid, _user: rep.uid, _payload: a["_payload"] } : a); } };
    const sim = new SimuladorAsaas({ conta: contaAsaas, semente: `prazo-${marca}` }); sim.semearCliente({ id: cliente.external_id, name: "ISO", cpfCnpj: null, email: null });
    const link = await gerarLinkDeCobranca(usuario, banco, sim, { installmentId: inst, billingType: "BOLETO", dueDate: prazo }, { actor: master.uid });
    expect(link.state).toBe("criada");
    const ch = await um<{ billing_type: string; due: string; value_cents: number }>("select billing_type, due_date::text due, value_cents from asaas_charges where installment_id=$1", [inst]);
    expect(ch).toMatchObject({ billing_type: "BOLETO", due: prazo }); expect(Number(ch.value_cents)).toBe(22500);
    // com a cobrança aberta, a data só muda depois de o financeiro cancelar
    expect((await rpc(rep, "acerto_prazo_definir", { _installment: inst, _vencimento: dia(30) })).erro).toContain("Já existe cobrança aberta");
  });
  test("0506 — várias formas no mesmo acerto: dinheiro + dois cheques + Pix a prazo pelo que sobra", async () => {
    const inst = await novoAcerto(), prazo = dia(15); // total 225,00
    const din = await rpc<{ saldo_restante_cents: number }>(rep, "acerto_dinheiro_receber", { _installment: inst, _valor_cents: 5000, _chave: crypto.randomUUID(), _obs: null });
    expect(din.erro).toBeNull(); expect(Number(din.dados.saldo_restante_cents)).toBe(17500);
    for (const [n, v] of [[`V1${marca}`, 7000], [`V2${marca}`, 3000]] as const)
      expect((await rpc(rep, "acerto_cheque_registrar", { _installment: inst, _payload: { numero: n, banco: "001", emitente_nome: "Pessoa de teste", valor_cents: v, bom_para: dia(10) } })).erro).toBeNull();
    // cheque acima do que falta lançar é recusado
    expect((await rpc(rep, "acerto_cheque_registrar", { _installment: inst, _payload: { numero: `V3${marca}`, banco: "001", emitente_nome: "Pessoa de teste", valor_cents: 7600, bom_para: dia(10) } })).erro).toContain("passa do saldo");
    const s = await rpc<{ saldo_cents: number; cheques_cents: number; pix_cents: number }>(rep, "acerto_pagamento_saldos", { _installment: inst });
    expect(s.dados).toMatchObject({ saldo_cents: 17500, cheques_cents: 10000, pix_cents: 7500 });
    expect((await rpc(rep, "acerto_prazo_definir", { _installment: inst, _vencimento: prazo })).erro).toBeNull();
    const prep = await rpcServico<{ id: string }>("acerto_asaas_preparar", { _actor: master.uid, _user: rep.uid, _payload: { installment_id: inst, billing_type: "BOLETO", due_date: prazo } });
    expect(prep.erro).toBeNull();
    const it = await um<{ v: number; due: string; f: string }>("select value_cents v, due_date::text due, billing_type f from asaas_charge_intents where id=$1", [prep.dados.id]);
    expect(Number(it.v)).toBe(7500); expect(it.due).toBe(prazo); expect(it.f).toBe("BOLETO"); // o Pix a prazo cobra só o que sobrou
  });
  test("0507 — cartão na maquininha: reserva sem entrar dinheiro, conciliação libera, estorno devolve, retirada com motivo", async () => {
    const inst = await novoAcerto(), chave = crypto.randomUUID(); // total 225,00
    type Saldos = { saldo_cents: number; cheques_cents: number; cartao_cents: number; pix_cents: number };
    const saldos = async () => (await rpc<Saldos>(rep, "acerto_pagamento_saldos", { _installment: inst })).dados;
    const args = { _installment: inst, _valor_cents: 10000, _parcelas: 3, _chave: chave, _payload: { comprovante: "NSU 123" } };
    expect((await rpc(repOutro, "acerto_cartao_registrar", args)).ok).toBe(false); // outra carteira
    expect((await rpc(rep, "acerto_cartao_registrar", { ...args, _parcelas: 13 })).erro).toContain("1 a 12");
    expect((await rpc(rep, "acerto_cartao_registrar", { ...args, _valor_cents: 22600 })).erro).toContain("passa do que falta");
    const r1 = await rpc<{ id: string; repetido: boolean; falta_cents: number }>(rep, "acerto_cartao_registrar", args);
    expect(r1.erro).toBeNull(); expect(r1.dados.repetido).toBe(false); expect(Number(r1.dados.falta_cents)).toBe(12500);
    const r2 = await rpc<{ id: string; repetido: boolean }>(rep, "acerto_cartao_registrar", args); // duplo clique
    expect(r2.dados.repetido).toBe(true); expect(r2.dados.id).toBe(r1.dados.id);
    // nada entrou como recebido: a dívida continua inteira, só o que falta lançar cai
    expect(await saldos()).toMatchObject({ saldo_cents: 22500, cartao_cents: 10000, pix_cents: 12500 });
    expect(Number((await um<{ n: number }>("select count(*)::int n from financial_allocations where installment_id=$1", [inst])).n)).toBe(0);
    // segundo cartão não passa do que falta; o Asaas cobra só o que sobrou
    expect((await rpc(rep, "acerto_cartao_registrar", { ...args, _chave: crypto.randomUUID(), _valor_cents: 12600 })).erro).toContain("passa do que falta");
    expect(Number((await rpcServico<number>("asaas_saldo_cobravel", { _inst: inst })).dados)).toBe(12500);
    // financeiro concilia o extrato da Rede: a baixa entra e a reserva sai
    const conta = (await um<{ id: string }>("select financial_account_id id from consultora_cobranca_config limit 1")).id;
    const hoje = dia(0);
    const baixa = await rpc<{ id: string }>(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: conta, data: hoje, valor_cents: 10000,
      referencia: "Conciliação bancária", idempotency_key: `conc:${chave}`, alocacoes: [{ installment_id: inst, valor_cents: 10000 }] } });
    expect(baixa.erro).toBeNull();
    await adm.unsafe("insert into financial_reconciliations (financial_account_id, settlement_id, status, created_by) values ($1,$2,'conciliada',$3)", [conta, baixa.dados.id, master.uid]);
    expect(await um<{ status: string; c: number }>("select status, conciliado_cents::int c from acerto_cartoes where id=$1", [r1.dados.id])).toMatchObject({ status: "conciliado", c: 10000 });
    expect(await saldos()).toMatchObject({ saldo_cents: 12500, cartao_cents: 0, pix_cents: 12500 });
    expect((await um<{ f: string }>("select public.acerto_forma_recebimento($1,$2,10000) f", [baixa.dados.id, inst])).f).toBe("cartao");
    expect((await rpc(rep, "acerto_cartao_cancelar", { _id: r1.dados.id, _motivo: "errei" })).erro).toContain("já foi conciliado");
    // estorno da conciliação devolve a reserva
    const est = await rpc(master, "fin_settlement_reverse", { _settlement: baixa.dados.id, _motivo: "Conciliação errada no teste" });
    expect(est.erro).toBeNull();
    expect(await saldos()).toMatchObject({ saldo_cents: 22500, cartao_cents: 10000, pix_cents: 12500 });
    // valor digitado errado: retira com motivo e o valor volta para "falta lançar"
    expect((await rpc(rep, "acerto_cartao_cancelar", { _id: r1.dados.id, _motivo: " " })).erro).toContain("motivo");
    expect((await rpc(rep, "acerto_cartao_cancelar", { _id: r1.dados.id, _motivo: "Valor digitado errado" })).erro).toBeNull();
    expect(await saldos()).toMatchObject({ saldo_cents: 22500, cartao_cents: 0, pix_cents: 22500 });
  });
  test("divisão recusa outra carteira, valor acima do saldo e Pix abaixo de R$5", async () => {
    const inst=await novoAcerto();
    const args={ _installment:inst,_forma:"dinheiro",_valor_cents:7000,_chave:crypto.randomUUID(),_payload:{} };
    expect((await rpc(repOutro,"acerto_parte_registrar",args)).ok).toBe(false);
    expect((await rpc(rep,"acerto_parte_registrar",{...args,_valor_cents:22501})).ok).toBe(false);
    expect((await rpc(rep,"acerto_parte_registrar",{...args,_valor_cents:22100})).erro).toContain("R$ 5,00");
    expect(Number((await rpcServico<number>("fin_installment_saldo",{ _installment:inst })).dados)).toBe(22500);
  });
  test("0509 — acerto finalizado: formas de pagamento não mudam mais; conferência e remarcar continuam", async () => {
    const inst = await novoAcerto(); // total 225,00
    const ciclo = (await um<{ c: string }>("select cycle_id c from kit_pre_baixas where installment_id=$1", [inst])).c;
    expect((await rpc(rep, "acerto_dinheiro_receber", { _installment: inst, _valor_cents: 5000, _chave: crypto.randomUUID(), _obs: null })).erro).toBeNull();
    const cart = await rpc<{ id: string }>(rep, "acerto_cartao_registrar", { _installment: inst, _valor_cents: 4000, _parcelas: 2, _chave: crypto.randomUUID(), _payload: {} });
    expect(cart.erro).toBeNull();
    // outra carteira não finaliza; acerto ainda aberto não finaliza
    expect((await rpc(repOutro, "acerto_finalizar", { _cycle: ciclo })).ok).toBe(false);
    type Fin = { finalizado_em: string | null; pagamento: { saldo_cents: number; recebimentos: unknown[]; cartoes: unknown[] } };
    expect((await rpc<Fin>(rep, "acerto_conferido", { _cycle: ciclo })).dados.finalizado_em).toBeNull();
    const fim = await rpc<Fin>(rep, "acerto_finalizar", { _cycle: ciclo });
    expect(fim.erro).toBeNull(); expect(fim.dados.finalizado_em).not.toBeNull();
    // a conferência mostra tudo que foi lançado, e o que faltou segue em aberto no débito dela
    expect(fim.dados.pagamento.recebimentos.length).toBe(1); expect(fim.dados.pagamento.cartoes.length).toBe(1);
    expect(Number(fim.dados.pagamento.saldo_cents)).toBe(17500);
    // nenhuma forma de pagamento entra, sai ou muda pela tela do acerto
    const trava = "já foi finalizado";
    expect((await rpc(rep, "acerto_dinheiro_receber", { _installment: inst, _valor_cents: 1000, _chave: crypto.randomUUID(), _obs: null })).erro).toContain(trava);
    expect((await rpc(rep, "acerto_parte_registrar", { _installment: inst, _forma: "dinheiro", _valor_cents: 1000, _chave: crypto.randomUUID(), _payload: {} })).erro).toContain(trava);
    expect((await rpc(rep, "acerto_cheque_registrar", { _installment: inst, _payload: { numero: `F${marca}`, banco: "001", emitente_nome: "Pessoa de teste", valor_cents: 1000, bom_para: dia(10) } })).erro).toContain(trava);
    expect((await rpc(rep, "acerto_cartao_registrar", { _installment: inst, _valor_cents: 1000, _parcelas: 1, _chave: crypto.randomUUID(), _payload: {} })).erro).toContain(trava);
    expect((await rpc(rep, "acerto_cartao_cancelar", { _id: cart.dados.id, _motivo: "teste" })).erro).toContain(trava);
    expect((await rpc(rep, "acerto_prazo_definir", { _installment: inst, _vencimento: dia(20) })).erro).toContain(trava);
    expect((await rpc(rep, "acerto_parcela_cobravel", { _inst: inst })).erro).toContain(trava);
    expect(Number((await rpcServico<number>("fin_installment_saldo", { _installment: inst })).dados)).toBe(17500);
    // finalizar de novo não muda a data nem repete o histórico; remarcar peça continua disponível
    const de_novo = await rpc<Fin>(rep, "acerto_finalizar", { _cycle: ciclo });
    expect(de_novo.dados.finalizado_em).toBe(fim.dados.finalizado_em);
    expect((await um<{ n: number }>("select count(*)::int n from audit_logs where action='acerto.finalizado' and entity_id=$1", [ciclo])).n).toBe(1);
    expect((await rpc<{ fechado: boolean }>(rep, "acerto_remarcadas", { _cycle: ciclo })).dados.fechado).toBe(true);
    // só o Master reabre, com motivo; depois disso as formas de pagamento voltam a aceitar lançamento
    expect((await rpc(rep, "acerto_reabrir", { _cycle: ciclo, _motivo: "valor errado" })).erro).toContain("Somente o Master");
    expect((await rpc(master, "acerto_reabrir", { _cycle: ciclo, _motivo: " " })).erro).toContain("motivo");
    const reab = await rpc<Fin>(master, "acerto_reabrir", { _cycle: ciclo, _motivo: "cartão lançado com valor errado" });
    expect(reab.erro).toBeNull(); expect(reab.dados.finalizado_em).toBeNull();
    expect((await rpc(master, "acerto_reabrir", { _cycle: ciclo, _motivo: "de novo sem estar finalizado" })).erro).toContain("não está finalizado");
    expect((await um<{ m: string }>("select payload->>'motivo' m from audit_logs where action='acerto.reaberto' and entity_id=$1", [ciclo])).m).toBe("cartão lançado com valor errado");
    expect((await rpc(rep, "acerto_cartao_cancelar", { _id: cart.dados.id, _motivo: "valor errado" })).erro).toBeNull();
    // 0514: o representante da carteira vê o Reabrir, mas com login e senha (conferidos no servidor)
    expect((await rpc<boolean>(rep, "acerto_reabrir_com_senha_pode", { _cycle: ciclo })).dados).toBe(true);
    expect((await rpc<boolean>(repOutro, "acerto_reabrir_com_senha_pode", { _cycle: ciclo })).dados).toBe(false);
    expect((await rpc<boolean>(master, "acerto_reabrir_com_senha_pode", { _cycle: ciclo })).dados).toBe(false);
    expect((await rpc<{ pode: { reabrir: boolean } }>(rep, "acerto_conferido", { _cycle: ciclo })).dados.pode.reabrir).toBe(false);
    // 0514: reabre só pela rotina do servidor (chamada depois da senha), nunca direto pela sessão dele
    const fim2 = await rpc<Fin>(rep, "acerto_finalizar", { _cycle: ciclo });
    expect(fim2.erro).toBeNull(); expect(fim2.dados.finalizado_em).not.toBeNull();
    // direto pela sessão dele: a rotina do Master recusa e a do representante nem é alcançável
    expect((await rpc(rep, "acerto_reabrir", { _cycle: ciclo, _motivo: "valor errado" })).erro).toContain("Somente o Master");
    expect((await rpc(rep, "acerto_reabrir_representante", { _cycle: ciclo, _motivo: "valor errado", _actor: rep.uid })).ok).toBe(false);
    expect((await rpc(rep, "acerto_rep_do_ciclo", { _cycle: ciclo, _user: rep.uid })).ok).toBe(false);
    // pelo servidor: outro representante e quem não é representante ficam fora; motivo é obrigatório
    expect((await rpcServico("acerto_reabrir_representante", { _cycle: ciclo, _motivo: "valor errado", _actor: repOutro.uid })).erro).toContain("Só o representante desta consultora");
    expect((await rpcServico("acerto_reabrir_representante", { _cycle: ciclo, _motivo: "valor errado", _actor: master.uid })).erro).toContain("Só o representante desta consultora");
    expect((await rpcServico("acerto_reabrir_representante", { _cycle: ciclo, _motivo: "  ", _actor: rep.uid })).erro).toContain("motivo");
    expect((await um<{ f: string | null }>("select finalizado_em::text f from kit_pre_baixas where cycle_id=$1", [ciclo])).f).not.toBeNull();
    const r = await rpcServico<{ reaberto: boolean }>("acerto_reabrir_representante", { _cycle: ciclo, _motivo: "cheque lançado no valor errado", _actor: rep.uid });
    expect(r.erro).toBeNull(); expect(r.dados.reaberto).toBe(true);
    expect((await rpc<Fin>(rep, "acerto_conferido", { _cycle: ciclo })).dados.finalizado_em).toBeNull();
    const h = await um<{ a: string; m: string; por: string }>("select actor_id::text a, payload->>'motivo' m, payload->>'por' por from audit_logs where action='acerto.reaberto' and entity_id=$1 order by created_at desc limit 1", [ciclo]);
    expect(h).toEqual({ a: rep.uid!, m: "cheque lançado no valor errado", por: "representante" });
    expect((await rpcServico("acerto_reabrir_representante", { _cycle: ciclo, _motivo: "de novo", _actor: rep.uid })).erro).toContain("não está finalizado");
  });
});
