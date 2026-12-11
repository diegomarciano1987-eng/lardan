/**
 * 0530 (Diego, 11/12/2026) — Fechamento do acerto pelo representante.
 * Banco ISOLADO, dados sintéticos, Asaas SIMULADO (nada sai para a rede).
 *  1) Remarcação obrigatória: sem marcar "teve" ou "não teve" o acerto não fecha; "teve" exige as peças e remarca na mesma operação.
 *  2) Boletos em aberto da cliente: valor, multa e juros até hoje (configuração da Cobrança), vencimento e total atualizado.
 *  3) Cenários: (a) só o acerto, o boleto fica como estava; (b) tudo junto em dinheiro, um valor só; (c) parte agora e nova fatura com o restante.
 *  4) Boleto marcado com cobrança aberta no Asaas: o fechamento só segue depois de cancelada lá.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, rpcServico, type Conta } from "./base";
import type { BancoAsaas } from "../../src/lib/asaas/banco";
import { SimuladorAsaas } from "../../src/lib/asaas/simulador";
import { executarIntencao, gerarLinkDeCobranca } from "../../src/lib/asaas/cobranca";

function exigir<T>(v: T | null | undefined): T { if (v == null) throw new Error("Dado obrigatório ausente no teste"); return v; }
const um = async <T>(sql: string, p: unknown[] = []) => exigir(((await adm.unsafe(sql, p)) as T[])[0]);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const dia = (n: number) => new Date(Date.now() - 3 * 3600_000 + n * 864e5).toISOString().slice(0, 10);
const saldoDe = async (inst: string) => Number((await rpcServico<number>("fin_installment_saldo", { _installment: inst })).dados);

let master: Conta, rep: Conta, repOutro: Conta, ana: Conta, bia: Conta, cida: Conta;
let deposito = "", praca = "", remessa = "", empresa = "", contaAsaas = "", vA = "", vB = "";
const maleta: Record<string, string> = {};

type Boleto = { installment_id: string; vencimento: string; saldo_cents: number; dias_atraso: number; multa_cents: number; juros_cents: number; total_cents: number; boleto_asaas: boolean; bloqueio: string | null };
type Leitura = { acerto: { installment_id: string | null; disponivel_cents: number }; boletos: Boleto[]; junto_aberto: boolean;
  juntos: { total_cents: number; dinheiro_cents: number; restante_cents: number; forma: string | null; aberto: boolean; cobranca: { valor_cents: number; vence: string } | null }[] };
type Fechado = { installment_id: string; valor_pagar_cents: number; remarcacao: string; remarcadas: number };
type Junto = { junto_id: string; repetido: boolean; total_cents: number; dinheiro_cents: number; restante_cents: number; forma: string | null; simulacao_id: string | null; intents: string[]; recibo: { numero: number; valor_cents: number } | null };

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
/** boleto antigo da consultora, pelo motor oficial de títulos */
async function boleto(c: Conta, valor: number, vencimento: string) {
  const t = await rpc<string>(master, "fin_title_create", { _payload: { direction: "receivable", business_entity_id: empresa, party_id: c.partyId,
    descricao: "Fatura anterior", emissao: vencimento < dia(0) ? vencimento : dia(0), competencia: vencimento < dia(0) ? vencimento : dia(0), valor_cents: valor, status: "ativo",
    parcelas: [{ valor_cents: valor, vencimento }] } });
  if (t.erro) throw new Error(t.erro);
  return (await um<{ id: string }>(`select id from public.financial_installments where title_id=$1`, [t.dados])).id;
}
/** acerto do representante: voltam 1 de cada; vendidas 2×100 + 1×50 = 250,00 */
async function conferir(c: Conta) {
  const r = await rpc(rep, "acerto_devolucao", { _cycle: exigir(maleta[c.nome]), _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vB, qtd: 1 }] });
  if (r.erro) throw new Error(r.erro);
}

beforeAll(async () => {
  master = await criarConta({ nome: `fa-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `fa-rep-${marca}`, papeis: ["representante"], comParty: true });
  repOutro = await criarConta({ nome: `fa-rep2-${marca}`, papeis: ["representante"], comParty: true });
  ana = await criarConta({ nome: `fa-ana-${marca}`, papeis: ["consultora"], comParty: true });
  bia = await criarConta({ nome: `fa-bia-${marca}`, papeis: ["consultora"], comParty: true });
  cida = await criarConta({ nome: `fa-cida-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`fa-${marca}`);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça FA ${marca}`])).linhas.at(0)?.id ?? "";
  vA = await criarVariante(`fa-a-${marca}`, 10000);
  vB = await criarVariante(`fa-b-${marca}`, 5000);
  for (const v of [vA, vB]) await porEstoque(v, deposito, 50);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`FA ${marca}`])).id;
  empresa = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`FA Emp ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, empresa, fin]);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%'),(20000,25,'25%'),(50000,30,'30%')`);
  await adm.unsafe(`insert into public.cob_config (id, multa_pct, juros_mes_pct, carencia_dias) values (true,2,1,0)
                    on conflict (id) do update set multa_pct=2, juros_mes_pct=1, carencia_dias=0`);
  contaAsaas = (await um<{ id: string }>(
    `insert into public.asaas_accounts (label, environment, state, owner_entity_id, opening_balance_strategy, external_account_id, financial_account_id)
     values ($1,'sandbox','simulada',$2,'ignorar_anteriores',$3,$4) returning id`, [`FA ${marca}`, empresa, `acc_fa_${marca}`, fin])).id;
  remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: dia(7) })).dados.id;
  for (const c of [ana, bia, cida]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [c.partyId, praca, rep.partyId]);
    await adm.unsafe(`insert into public.asaas_customers (account_id, external_id, name, party_id, match_status) values ($1,$2,'ISO',$3,'vinculado')`, [contaAsaas, `cus_${c.nome}`, c.partyId]);
    const m = await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: c.partyId });
    if (m.erro) throw new Error(m.erro);
    maleta[c.nome] = m.dados.cycle_id;
    await entregarEAceitar(c, m.dados.cycle_id, [[vA, 3], [vB, 2]]);
  }
});

describe("0530 — remarcação obrigatória no fechamento", () => {
  test("sem resposta não fecha; 'teve' exige peças válidas e nada fica pela metade; 'teve' fecha e remarca junto", async () => {
    const c = exigir(maleta[ana.nome]);
    await conferir(ana);
    expect((await rpc(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: null })).erro).toContain("teve ou não teve");
    expect((await rpc(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "talvez" })).erro).toContain("teve ou não teve");
    expect((await rpc(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "teve", _itens: [] })).erro).toContain("escolha as peças");
    expect((await rpc(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "nao_teve", _itens: [{ variant_id: vB, qtd: 1 }] })).erro).toContain("Não teve remarcação");
    // pede mais do que voltou: recusa e o acerto continua ABERTO (não fecha pela metade)
    const demais = await rpc(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "teve", _itens: [{ variant_id: vB, qtd: 5 }] });
    expect(demais.erro).toContain("voltaram neste acerto");
    expect((await um<{ status: string }>(`select status from public.kit_pre_baixas where cycle_id=$1`, [c])).status).toBe("aberta");
    expect((await rpc(repOutro, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "nao_teve" })).ok).toBe(false);
    const ok = await rpc<Fechado>(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "teve", _itens: [{ variant_id: vB, qtd: 1 }] });
    expect(ok.erro).toBeNull();
    expect(ok.dados).toMatchObject({ remarcacao: "teve", remarcadas: 1, valor_pagar_cents: 18750 });
    expect(await um<{ resposta: string; pecas: number }>(`select resposta, pecas from public.acerto_remarcacao_respostas where cycle_id=$1`, [c])).toMatchObject({ resposta: "teve", pecas: 1 });
    expect((await um<{ n: number }>(`select coalesce(sum(quantidade),0)::int n from public.kit_remarcacoes where origem_cycle_id=$1 and status<>'cancelada'`, [c])).n).toBe(1);
  });

  test("'não teve' fecha sem remarcar e deixa a resposta registrada", async () => {
    const c = exigir(maleta[bia.nome]);
    await conferir(bia);
    const ok = await rpc<Fechado>(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "nao_teve" });
    expect(ok.erro).toBeNull();
    expect(ok.dados).toMatchObject({ remarcacao: "nao_teve", remarcadas: 0, valor_pagar_cents: 18750 });
    expect((await um<{ resposta: string }>(`select resposta from public.acerto_remarcacao_respostas where cycle_id=$1`, [c])).resposta).toBe("nao_teve");
    expect((await um<{ n: number }>(`select count(*)::int n from public.kit_remarcacoes where origem_cycle_id=$1`, [c])).n).toBe(0);
  });
});

describe("0530 — boletos em aberto no acerto", () => {
  let vencido = "", aVencer = "", instAcerto = "";

  test("mostra valor, multa e juros até hoje, vencimento e total atualizado; o acerto atual não entra na lista", async () => {
    const c = exigir(maleta[ana.nome]);
    vencido = await boleto(ana, 10000, dia(-30));
    aVencer = await boleto(ana, 5000, dia(10));
    const l = await rpc<Leitura>(rep, "acerto_boletos_ler", { _cycle: c });
    expect(l.erro).toBeNull();
    instAcerto = exigir(l.dados.acerto.installment_id);
    expect(l.dados.acerto.disponivel_cents).toBe(18750);
    expect(l.dados.boletos.map((b) => b.installment_id)).toEqual([vencido, aVencer]);
    // 30 dias de atraso: multa 2% = 2,00; juros 1% ao mês pro rata = 1,00
    expect(l.dados.boletos[0]).toMatchObject({ saldo_cents: 10000, dias_atraso: 30, multa_cents: 200, juros_cents: 100, total_cents: 10300, bloqueio: null });
    expect(l.dados.boletos[1]).toMatchObject({ saldo_cents: 5000, dias_atraso: 0, multa_cents: 0, juros_cents: 0, total_cents: 5000 });
    expect((await rpc(repOutro, "acerto_boletos_ler", { _cycle: c })).ok).toBe(false);
    expect((await rpc(ana, "acerto_boletos_ler", { _cycle: c })).ok).toBe(false);
  });

  test("cenário (c): parte em dinheiro agora e UMA fatura nova com o restante; boleto aberto no Asaas precisa ser cancelado antes; o não marcado fica intacto", async () => {
    const c = exigir(maleta[ana.nome]);
    const servico: BancoAsaas = { async rpc<T>(fn: string, a: Record<string, unknown>) { const x = await rpcServico<T>(fn, a); if (!x.ok) throw new Error(x.erro ?? "falhou"); return x.dados; } };
    const comoFinanceiro: BancoAsaas = { async rpc<T>(fn: string, a: Record<string, unknown>) { const x = await rpc<T>(master, fn, a); if (!x.ok) throw new Error(x.erro ?? "falhou"); return x.dados; } };
    const sim = new SimuladorAsaas({ conta: contaAsaas, semente: `fa-${marca}` });
    sim.semearCliente({ id: `cus_${ana.nome}`, name: "ISO", cpfCnpj: null, email: null });
    // o boleto antigo já tinha cobrança aberta no Asaas (gerada pelo caminho oficial)
    const antiga = await gerarLinkDeCobranca(comoFinanceiro, servico, sim, { installmentId: vencido, billingType: "BOLETO", dueDate: dia(1) }, { actor: exigir(master.uid) });
    expect(antiga.state).toBe("criada");
    const cobranca = await um<{ id: string; external_id: string }>(`select id, external_id from public.asaas_charges where installment_id=$1`, [vencido]);
    const args = { _cycle: c, _installments: [vencido], _dinheiro_cents: 15000, _forma: "BOLETO", _vencimento: dia(30) };
    expect((await rpc(rep, "acerto_junto_preparar", { ...args, _installments: [] })).erro).toContain("Marque pelo menos um boleto");
    expect((await rpc(rep, "acerto_junto_preparar", { ...args, _dinheiro_cents: 99999999 })).erro).toContain("não pode passar do total");
    expect((await rpc(rep, "acerto_junto_preparar", { ...args, _forma: null })).erro).toContain("Escolha como ela paga o restante");
    expect((await rpc(rep, "acerto_junto_preparar", { ...args, _vencimento: dia(120) })).erro).toContain("90 dias");
    expect((await rpc(repOutro, "acerto_junto_preparar", args)).ok).toBe(false);
    const plano = await rpc<{ total_cents: number; restante_cents: number; cobrancas: { id: string }[] }>(rep, "acerto_junto_preparar", args);
    expect(plano.erro).toBeNull();
    // soma exata dos itens marcados: acerto 187,50 + boleto 100,00 + multa e juros 3,00 (o boleto a vencer ficou de fora)
    expect(plano.dados).toMatchObject({ total_cents: 29050, restante_cents: 14050 });
    expect(plano.dados.cobrancas.map((x) => x.id)).toEqual([cobranca.id]);
    const chave = crypto.randomUUID();
    expect((await rpc(rep, "acerto_junto_executar", { ...args, _chave: chave })).erro).toContain("Ainda há boleto aberto no Asaas");
    expect(await saldoDe(vencido)).toBe(10000);
    // o servidor cancela no Asaas e registra (rotina oficial); aqui o resultado do cancelamento
    const canc = await rpcServico("asaas_cobranca_cancelar_registrar", { _charge: cobranca.id, _actor: master.uid, _motivo: "Boleto juntado ao acerto", _resultado: "cancelada", _status_remoto: "PENDING", _erro: null });
    expect(canc.erro).toBeNull();
    expect((await um<{ s: string }>(`select external_status s from public.asaas_charges where id=$1`, [cobranca.id])).s).toBe("DELETED");

    const r = await rpc<Junto>(rep, "acerto_junto_executar", { ...args, _chave: chave, _canceladas: [{ external_id: cobranca.external_id }] });
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ repetido: false, total_cents: 29050, dinheiro_cents: 15000, restante_cents: 14050, forma: "BOLETO" });
    expect(r.dados.recibo).toMatchObject({ valor_cents: 15000 });
    expect(r.dados.intents.length).toBe(1);
    // dinheiro: primeiro o boleto antigo (100,00), depois o acerto (50,00)
    expect(await saldoDe(vencido)).toBe(0);
    expect(await saldoDe(instAcerto)).toBe(13750);
    expect(await saldoDe(aVencer)).toBe(5000);
    const mov = await um<{ valor: number; conta: string }>(
      `select s.valor_cents::int valor, a.nome conta from public.financial_settlements s join public.financial_accounts a on a.id=s.financial_account_id where s.idempotency_key=$1`, [`acerto-junto:${chave}`]);
    expect(mov.valor).toBe(15000);
    expect(mov.conta).toContain("Retido Representante");
    // UMA fatura nova, com o restante exato e a data escolhida
    const it = await um<{ id: string; value_cents: number; due_date: string; billing_type: string }>(
      `select id, value_cents, due_date::text, billing_type from public.asaas_charge_intents where acordo_simulacao_id=$1`, [r.dados.simulacao_id]);
    expect({ v: Number(it.value_cents), d: it.due_date, f: it.billing_type }).toEqual({ v: 14050, d: dia(30), f: "BOLETO" });
    // repetir o mesmo clique não lança de novo
    const de_novo = await rpc<Junto>(rep, "acerto_junto_executar", { ...args, _chave: chave });
    expect(de_novo.dados.repetido).toBe(true);
    expect((await um<{ n: number }>(`select count(*)::int n from public.financial_settlements where idempotency_key like 'acerto-junto:%' and idempotency_key=$1`, [`acerto-junto:${chave}`])).n).toBe(1);
    // enquanto a fatura conjunta está aberta, nada entra por fora no acerto
    expect((await rpc(rep, "acerto_dinheiro_receber", { _installment: instAcerto, _valor_cents: 1000, _chave: crypto.randomUUID(), _obs: null })).erro).toContain("fatura conjunta");
    expect((await rpc(rep, "acerto_junto_preparar", { ...args, _installments: [aVencer], _dinheiro_cents: 0 })).erro).toContain("fatura conjunta em aberto");
    const l = await rpc<Leitura>(rep, "acerto_boletos_ler", { _cycle: c });
    expect(l.dados.junto_aberto).toBe(true);
    expect(l.dados.boletos.map((b) => b.installment_id)).toEqual([aVencer]);            // (a) o não marcado segue em aberto, igual
    expect(l.dados.boletos[0]).toMatchObject({ saldo_cents: 5000, vencimento: dia(10), bloqueio: null });
    expect(l.dados.juntos[0]).toMatchObject({ total_cents: 29050, dinheiro_cents: 15000, restante_cents: 14050, forma: "BOLETO", aberto: true });

    // a cliente paga a fatura nova: o Asaas confirma e o restante do acerto baixa, com a multa e os juros do boleto antigo
    const ex = await executarIntencao(servico, sim, it.id, { actor: exigir(master.uid) });
    expect(ex.state).toBe("criada");
    const ch = await um<{ external_id: string; value_cents: number }>(`select c.external_id, c.value_cents from public.asaas_charges c join public.asaas_charge_intents i on i.charge_id=c.id where i.id=$1`, [it.id]);
    expect(Number(ch.value_cents)).toBe(14050);
    const ev = await um<{ id: string }>(`insert into asaas_events(account_id,external_id,event,charge_external_id,event_at,payload) values ($1,$2,'PAYMENT_RECEIVED',$3,now(),$4::text::jsonb) returning id`,
      [contaAsaas, `evt_fa_${marca}`, ch.external_id, JSON.stringify({ valuePaidCents: 14050, feeCents: 0, netValueCents: 14050, paymentDate: dia(0) })]);
    await adm.begin(async (tx) => { await tx.unsafe("set local role service_role"); await tx.unsafe("select set_config('lardan.test_role','service_role',true),set_config('lardan.test_uid','',true)"); return tx.unsafe("select public.asaas_evento_processar($1::uuid) r", [ev.id]); });
    expect(await saldoDe(instAcerto)).toBe(0);
    expect((await um<{ j: number }>(`select coalesce(sum(valor_cents),0)::int j from public.financial_adjustments where installment_id=$1 and kind='juros'`, [instAcerto])).j).toBe(300);
    expect((await rpc<Leitura>(rep, "acerto_boletos_ler", { _cycle: c })).dados.junto_aberto).toBe(false);
  });

  test("cenário (b): tudo junto em dinheiro, um valor só (acerto + boleto + multa e juros), sem fatura nova", async () => {
    const c = exigir(maleta[bia.nome]);
    const antigo = await boleto(bia, 20000, dia(-60));
    const l = await rpc<Leitura>(rep, "acerto_boletos_ler", { _cycle: c });
    // 60 dias: multa 2% = 4,00; juros 1% ao mês = 4,00
    expect(l.dados.boletos[0]).toMatchObject({ saldo_cents: 20000, multa_cents: 400, juros_cents: 400, total_cents: 20800 });
    const acerto = exigir(l.dados.acerto.installment_id);
    const total = 18750 + 20800;
    const chave = crypto.randomUUID();
    const r = await rpc<Junto>(rep, "acerto_junto_executar", { _cycle: c, _installments: [antigo], _dinheiro_cents: total, _forma: null, _vencimento: null, _chave: chave });
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ total_cents: total, dinheiro_cents: total, restante_cents: 0, forma: null, simulacao_id: null });
    expect(r.dados.intents.length).toBe(0);
    expect(await saldoDe(antigo)).toBe(0);
    expect(await saldoDe(acerto)).toBe(0);
    expect((await um<{ j: number }>(`select coalesce(sum(valor_cents),0)::int j from public.financial_adjustments where installment_id=$1 and kind='juros'`, [antigo])).j).toBe(800);
    expect((await um<{ v: number }>(`select valor_cents::int v from public.financial_settlements where idempotency_key=$1`, [`acerto-junto:${chave}`])).v).toBe(total);
  });

  test("cenário (a): só o acerto — o boleto não marcado continua em aberto, com o mesmo vencimento, e o acerto recebe pelo caminho de sempre", async () => {
    const c = exigir(maleta[cida.nome]);
    await conferir(cida);
    expect((await rpc<Fechado>(rep, "acerto_fechar_remarcacao", { _cycle: c, _conferir: false, _remarcacao: "nao_teve" })).erro).toBeNull();
    const antigo = await boleto(cida, 8000, dia(-10));
    const l = await rpc<Leitura>(rep, "acerto_boletos_ler", { _cycle: c });
    const acerto = exigir(l.dados.acerto.installment_id);
    const d = await rpc<{ saldo_restante_cents: number }>(rep, "acerto_dinheiro_receber", { _installment: acerto, _valor_cents: 18750, _chave: crypto.randomUUID(), _obs: null });
    expect(d.erro).toBeNull();
    expect(await saldoDe(acerto)).toBe(0);
    expect(await saldoDe(antigo)).toBe(8000);
    const depois = await rpc<Leitura>(rep, "acerto_boletos_ler", { _cycle: c });
    expect(depois.dados.boletos[0]).toMatchObject({ installment_id: antigo, saldo_cents: 8000, vencimento: dia(-10), bloqueio: null });
    expect(depois.dados.juntos.length).toBe(0);
  });
});
