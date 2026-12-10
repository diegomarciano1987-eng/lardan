/**
 * 0498 (Diego, 10/12/2026) — Asaas em tempo real, dívidas da pessoa e várias entradas do extrato. Banco ISOLADO.
 *  - cobrança lançada direto no Asaas entra no espelho pelo próprio aviso (com a pessoa da cliente);
 *  - cobrança sem título só vira dívida por decisão de uma pessoa, com motivo;
 *  - três entradas do extrato abatem a dívida e o saldo fica em aberto, sem cobrança nova;
 *  - a rotina da manhã anda em passos e termina.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

/** Rotina automática do servidor (service_role), como o webhook e os agendamentos chamam. */
async function rpcServico<T = unknown>(fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; dados: T; erro: string | null }> {
  const sig = ((await adm.unsafe(`select pg_get_function_identity_arguments(p.oid) a from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=$1`, [fn])) as { a: string }[])[0]!.a;
  const tipos = new Map(sig.split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const [nome, ...t] = x.split(/\s+/); return [nome!, t.join(" ")] as const; }));
  const valores: unknown[] = [];
  const chamada = Object.entries(args).map(([k, v]) => {
    valores.push(v !== null && typeof v === "object" ? JSON.stringify(v) : v);
    return `${k} => $${valores.length}::text::${tipos.get(k)}`;
  }).join(", ");
  const c = await adm.reserve();
  try {
    await c.unsafe(`set role service_role`);
    await c.unsafe(`select set_config('lardan.test_role','service_role',false), set_config('lardan.test_uid','',false)`);
    const r = (await c.unsafe(`select public.${fn}(${chamada}) as r`, valores)) as { r: T }[];
    return { ok: true, dados: r[0]!.r, erro: null };
  } catch (e) {
    return { ok: false, dados: null as T, erro: (e as Error).message };
  } finally {
    try { await c.unsafe(`reset role`); await c.unsafe(`select set_config('lardan.test_role','',false)`); } catch { /* */ }
    c.release();
  }
}

let financeiro: Conta, estoque: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let emp: string, banco: string, acc: string, plano311: string;

const saldo = async (inst: string) => Number((await um<{ s: string }>(`select public.fin_installment_saldo($1) s`, [inst])).s);
async function pessoa() {
  return (await um<{ id: string }>(`insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO 0498 ${marca()}`])).id;
}
async function cliente(party: string | null) {
  const ext = `cus_${marca()}`;
  await adm.unsafe(`insert into public.asaas_customers (account_id, external_id, name, party_id, match_status) values ($1,$2,'ISO',$3,$4)`,
    [acc, ext, party, party ? "vinculado" : "pendente"]);
  return ext;
}
async function titulo(party: string, parcelas: number[], extra: Record<string, unknown> = {}) {
  const t = await rpc<string>(financeiro, "fin_title_create", { _payload: {
    direction: "receivable", party_id: party, descricao: "ISO 0498 fatura", valor_cents: parcelas.reduce((a, b) => a + b, 0),
    emissao: "2026-11-01", competencia: "2026-11-01", business_entity_id: emp, chart_account_id: plano311,
    parcelas: parcelas.map((v, i) => ({ vencimento: `2026-12-${String(10 + i).padStart(2, "0")}`, valor_cents: v })), ...extra } });
  if (!t.ok) throw new Error(t.erro!);
  const insts = (await adm.unsafe(`select id from public.financial_installments where title_id=$1 order by numero`, [t.dados])) as { id: string }[];
  return { id: t.dados, insts: insts.map((x) => x.id) };
}
const pagamento = (ext: string, cus: string, valor: number, status = "PENDING", mais: Record<string, unknown> = {}) => ({
  object: "payment", id: ext, customer: cus, value: valor / 100, netValue: (valor - 199) / 100, dueDate: "2027-01-10", billingType: "BOLETO",
  status, description: "FATURA - CONSULTORA LARDAN", dateCreated: "2026-12-10", invoiceUrl: `https://www.asaas.com/i/${ext}`, deleted: false, ...mais });
async function aviso(tipo: string, ext: string, original: unknown | null) {
  return (await um<{ id: string }>(
    `insert into public.asaas_events (account_id, external_id, event, charge_external_id, event_at, payload)
     values ($1,$2,$3,$4,now(),$5::text::jsonb) returning id`,
    [acc, `evt_${marca()}`, tipo, ext, JSON.stringify(original ? { original: { event: tipo, payment: original } } : { valuePaidCents: 100 })])).id;
}
const cobranca = async (ext: string) =>
  (await adm.unsafe(`select id, external_status, value_cents::int v, party_id, installment_id, title_id, due_date::text from public.asaas_charges where account_id=$1 and external_id=$2`, [acc, ext])) as
    { id: string; external_status: string; v: number; party_id: string | null; installment_id: string | null; title_id: string | null; due_date: string }[];
async function cobrancaSolta(party: string | null, cus: string, valor: number, status = "PENDING") {
  const ext = `pay_${marca()}`;
  const r = await rpcServico("asaas_espelho_upsert", { _account_id: acc, _rows: [pagamento(ext, cus, valor, status)] });
  if (!r.ok) throw new Error(r.erro!);
  const [c] = await cobranca(ext);
  if (party && c!.party_id !== party) throw new Error("cobrança sem a pessoa esperada");
  return { ext, id: c!.id };
}
let file = "", imp = "", linhaNo = 0;
async function linha(valor: number, historico: string) {
  if (!file) {
    file = (await um<{ id: string }>(`insert into public.financial_statement_files (financial_account_id, storage_path, original_name, format, sha256) values ($1,$2,'ISO OFX','ofx',$2) returning id`, [banco, `iso-0498-${marca()}`])).id;
    imp = (await um<{ id: string }>(`insert into public.financial_statement_imports (file_id, financial_account_id) values ($1,$2) returning id`, [file, banco])).id;
  }
  return (await um<{ id: string }>(`insert into public.financial_statement_lines (financial_account_id, file_id, import_id, line_no, data, valor_cents, kind, historico, documento, bank_id, raw, status)
     values ($1,$2,$3,$4,'2026-12-09',$5,'entrada',$6,'00000000',$7,'{}'::jsonb,'pendente') returning id`, [banco, file, imp, ++linhaNo, valor, historico, `bk_${marca()}`])).id;
}

beforeAll(async () => {
  financeiro = await criarConta({ nome: "fin-0498", papeis: ["financeiro"], comParty: true });
  estoque = await criarConta({ nome: "estoque-0498", papeis: ["estoque"], comParty: true });
  await adm.unsafe(`insert into public.user_financial_access (user_id, nivel) values ($1,'completo') on conflict do nothing`, [financeiro.uid]).catch(() => undefined);
  emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`ISO Emp 0498 ${marca()}`])).id;
  banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`ISO Banco 0498 ${marca()}`])).id;
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`ISO Asaas 0498 ${marca()}`])).id;
  acc = await adm.begin(async (tx) => {
    await tx.unsafe(`set local session_replication_role = replica`);
    return ((await tx.unsafe(
      `insert into public.asaas_accounts (label, environment, financial_account_id, owner_entity_id, is_active, state, modo_execucao, ambiente_provedor, secret_ref, config_status)
       values ($1,'producao',$2,$3,true,'producao_conectada','conectado','producao','ASAAS_PRODUCAO_ISO','producao_configurada') returning id`,
      [`ISO 0498 ${marca()}`, fin, emp])) as { id: string }[])[0]!.id;
  });
  const r = await um<{ id: string } | undefined>(`select id from public.chart_of_accounts where codigo='3.1.1' limit 1`);
  plano311 = r?.id ?? (await um<{ id: string }>(`insert into public.chart_of_accounts (codigo, nome, natureza) values ('3.1.1','3.1.1','receita') returning id`)).id;
});

describe("0498 — cobrança lançada direto no Asaas entra pelo aviso", () => {
  test("aviso de cobrança criada sem espelho: a cobrança nasce na hora, já com a pessoa da cliente", async () => {
    const p = await pessoa();
    const cus = await cliente(p);
    const ext = `pay_${marca()}`;
    const ev = await aviso("PAYMENT_CREATED", ext, pagamento(ext, cus, 34023));
    const r = await rpcServico("asaas_evento_processar", { _evento: ev });
    expect(r.erro).toBeNull();
    const [c] = await cobranca(ext);
    expect(c).toMatchObject({ external_status: "PENDING", v: 34023, party_id: p, due_date: "2027-01-10", installment_id: null });
    const e = await um<{ status: string; processed_at: string | null }>(`select status, processed_at from public.asaas_events where id=$1`, [ev]);
    expect(e.status).toBe("processado");
    expect(e.processed_at).not.toBeNull();
    // repetir o mesmo aviso não cria outra cobrança
    await rpcServico("asaas_evento_processar", { _evento: ev });
    expect((await cobranca(ext)).length).toBe(1);
  });

  test("aviso de pagamento de cobrança que não estava no espelho: entra como recebida", async () => {
    const p = await pessoa();
    const cus = await cliente(p);
    const ext = `pay_${marca()}`;
    const ev = await aviso("PAYMENT_RECEIVED", ext, pagamento(ext, cus, 6000, "RECEIVED", { paymentDate: "2026-12-09" }));
    expect((await rpcServico("asaas_evento_processar", { _evento: ev })).erro).toBeNull();
    expect((await cobranca(ext))[0]).toMatchObject({ external_status: "RECEIVED", v: 6000, party_id: p });
  });

  test("aviso sem os dados da cobrança continua na fila, sem inventar cobrança", async () => {
    const ext = `pay_${marca()}`;
    const ev = await aviso("PAYMENT_CREATED", ext, null);
    const r = await rpcServico<{ motivo: string }>("asaas_evento_processar", { _evento: ev });
    expect(r.dados.motivo).toBe("sem_cobranca");
    expect((await cobranca(ext)).length).toBe(0);
    // aviso de uma cobrança com o código de outra também não espelha
    const ev2 = await aviso("PAYMENT_CREATED", ext, pagamento(`pay_outra${marca()}`, "cus_x", 1000));
    expect((await rpcServico<{ motivo: string }>("asaas_evento_processar", { _evento: ev2 })).dados.motivo).toBe("sem_cobranca");
    expect((await cobranca(ext)).length).toBe(0);
  });

  test("o que falta no espelho: cliente desconhecida é listada; depois de ligada, a cobrança herda a pessoa", async () => {
    const cus = `cus_${marca()}`;
    const c = await cobrancaSolta(null, cus, 4200);
    const f1 = await rpcServico<{ clientes: string[] }>("asaas_espelho_faltas", { _account: acc, _limite: 50 });
    expect(f1.erro).toBeNull();
    expect(f1.dados.clientes).toContain(cus);
    const p = await pessoa();
    await adm.unsafe(`insert into public.asaas_customers (account_id, external_id, name, party_id, match_status) values ($1,$2,'ISO',$3,'vinculado')`, [acc, cus, p]);
    const f2 = await rpcServico<{ clientes: string[]; herdaram_pessoa: number }>("asaas_espelho_faltas", { _account: acc, _limite: 50 });
    expect(f2.dados.clientes).not.toContain(cus);
    expect(f2.dados.herdaram_pessoa).toBeGreaterThanOrEqual(1);
    expect((await cobranca(c.ext))[0]!.party_id).toBe(p);
    // só a rotina automática chama
    expect((await rpc(financeiro, "asaas_espelho_faltas", { _account: acc, _limite: 5 })).ok).toBe(false);
  });
});

describe("0498 — várias entradas do extrato contra a dívida de uma pessoa", () => {
  test("três Pix de valores diferentes abatem a dívida mais antiga; o saldo fica em aberto e nada é cobrado sozinho", async () => {
    const p = await pessoa();
    const cus = await cliente(p);
    const t = await titulo(p, [10000, 40000]);
    const solta = await cobrancaSolta(p, cus, 42020);
    const d = await rpc<{ party_id: string; parcelas: { installment_id: string; aberto_cents: number }[]; sem_titulo: { charge_id: string; valor_cents: number }[] }>(
      financeiro, "fin_mesa_dividas_pessoa", { _party: p });
    expect(d.erro).toBeNull();
    expect(d.dados.parcelas.map((x) => [x.installment_id, x.aberto_cents])).toEqual([[t.insts[0], 10000], [t.insts[1], 40000]]);
    expect(d.dados.sem_titulo.map((x) => [x.charge_id, x.valor_cents])).toEqual([[solta.id, 42020]]);
    const ls = [await linha(5000, "PIX RECEBIDO FULANA"), await linha(6000, "TED RECEBIDA FULANA"), await linha(9000, "PIX RECEBIDO FULANA")];
    const antes = Number((await um<{ c: string }>(`select count(*) c from public.asaas_charge_intents`)).c);
    const c = await rpc(financeiro, "fin_reconcile", { _payload: { line_ids: ls, idempotency_key: `iso0498:${marca()}`,
      alocacoes: [{ installment_id: t.insts[0], valor_cents: 10000 }, { installment_id: t.insts[1], valor_cents: 10000 }] } });
    expect(c.erro).toBeNull();
    expect(await saldo(t.insts[0]!)).toBe(0);
    expect(await saldo(t.insts[1]!)).toBe(30000);
    const st = (await adm.unsafe(`select status from public.financial_statement_lines where id = any($1::uuid[])`, [`{${ls.join(",")}}`])) as { status: string }[];
    expect(st.map((x) => x.status)).toEqual(["conciliada", "conciliada", "conciliada"]);
    expect(Number((await um<{ c: string }>(`select count(*) c from public.asaas_charge_intents`)).c)).toBe(antes);
    // quem não vê extrato não lista dívidas
    expect((await rpc(estoque, "fin_mesa_dividas_pessoa", { _party: p })).ok).toBe(false);
  });
});

describe("0498 — cobrança do Asaas sem título vira dívida só por decisão", () => {
  test("financeiro cria o título com motivo; a cobrança fica ligada e a dívida aceita abatimento", async () => {
    const p = await pessoa();
    const cus = await cliente(p);
    const c = await cobrancaSolta(p, cus, 42020);
    expect((await rpc(estoque, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "dívida nova", _confirmo_divida_nova: false })).ok).toBe(false);
    expect((await rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "ok", _confirmo_divida_nova: false })).erro).toContain("motivo");
    const r = await rpc<{ title_id: string; installment_id: string }>(financeiro, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "Fatura lançada no Asaas pela equipe", _confirmo_divida_nova: false });
    expect(r.erro).toBeNull();
    const [ch] = await cobranca(c.ext);
    expect(ch).toMatchObject({ installment_id: r.dados.installment_id, title_id: r.dados.title_id });
    expect(await saldo(r.dados.installment_id)).toBe(42020);
    const tit = await um<{ party_id: string; sistema_origem: string; status: string }>(`select party_id, sistema_origem, status::text from public.financial_titles where id=$1`, [r.dados.title_id]);
    expect(tit).toMatchObject({ party_id: p, sistema_origem: "asaas", status: "ativo" });
    expect((await rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "de novo, sem querer", _confirmo_divida_nova: false })).erro).toContain("já está ligada");
    // recebeu R$ 60,00 no banco: abate e sobra R$ 360,20 (a cobrança de R$ 420,20 passa a exceder o saldo → espelho 0299 troca)
    const l = await linha(6000, "PIX RECEBIDO FULANA");
    expect((await rpc(financeiro, "fin_reconcile", { _payload: { line_ids: [l], idempotency_key: `iso0498:${marca()}`,
      alocacoes: [{ installment_id: r.dados.installment_id, valor_cents: 6000 }] } })).erro).toBeNull();
    expect(await saldo(r.dados.installment_id)).toBe(36020);
    const log = await um<{ c: string }>(`select count(*) c from public.audit_logs where action='asaas.cobranca.titulo_criado' and entity_id=$1`, [c.id]);
    expect(Number(log.c)).toBe(1);
  });

  test("recusa cobrança paga, pessoa com cobrança judicial e dívida antiga sem confirmação", async () => {
    const p = await pessoa();
    const cus = await cliente(p);
    const paga = await cobrancaSolta(p, cus, 5000, "RECEIVED");
    expect((await rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: paga.id, _motivo: "tentativa em paga", _confirmo_divida_nova: false })).erro).toContain("em aberto");
    // dívida antiga do SmallData em aberto: só com confirmação de que é dívida nova
    await titulo(p, [7000], { origem: "importacao", sistema_origem: "fiado_historico", id_externo: `fiado:${marca()}` });
    const antiga = await um<{ c: string }>(`select count(*) c from public.financial_titles where party_id=$1 and sistema_origem='fiado_historico' and status='ativo'`, [p]);
    const aberta = await cobrancaSolta(p, cus, 8000);
    if (Number(antiga.c) > 0) {
      expect((await rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: aberta.id, _motivo: "sem confirmar", _confirmo_divida_nova: false })).erro).toContain("dívida antiga");
      expect((await cobranca(aberta.ext))[0]!.installment_id).toBeNull();
    }
    expect((await rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: aberta.id, _motivo: "é dívida nova, conferido", _confirmo_divida_nova: true })).erro).toBeNull();
    const j = await pessoa();
    const cusJ = await cliente(j);
    await adm.unsafe(`insert into public.cob_judicial (party_id) values ($1)`, [j]).catch(async () => {
      await adm.unsafe(`insert into public.cob_judicial_processos (party_id, numero) values ($1,$2)`, [j, `ISO-${marca()}`]);
    });
    const cj = await cobrancaSolta(j, cusJ, 9000);
    // 0501: só o processo cadastrado não trava mais; com acordo judicial vigente continua travando
    await adm.unsafe(`insert into public.cob_judicial_acordos (party_id, data_acordo, total_cents, plano, status, autor_id) values ($1, current_date, 10000, '[]'::jsonb, 'vigente', $2)`, [j, financeiro.uid]);
    expect((await rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: cj.id, _motivo: "tentativa judicial", _confirmo_divida_nova: true })).erro).toContain("judicial");
  });
});

describe("0498 — rotina da manhã em passos", () => {
  test("abre, grava página a página, confere as abertas que não vieram e termina", async () => {
    const velha = (await um<{ id: string }>(`insert into public.asaas_charge_sync_runs (account_id, filtro, de, ate, iniciado_em) values ($1,'janela','2026-10-01','2026-11-01', now() - interval '2 days') returning id`, [acc])).id;
    const p = await pessoa();
    const cus = await cliente(p);
    const sumida = await cobrancaSolta(p, cus, 1500);
    const a = await rpcServico<{ id: string; ja_aberta: boolean }>("asaas_sync_abrir", { _account: acc, _actor: financeiro.uid, _de: "2026-10-21", _ate: "2026-12-10", _modo: "diario" });
    expect(a.erro).toBeNull();
    expect(a.dados.ja_aberta).toBe(false);
    expect((await um<{ status: string }>(`select status from public.asaas_charge_sync_runs where id=$1`, [velha])).status).toBe("falhou");
    // abrir de novo devolve a mesma, sem duplicar
    expect((await rpcServico<{ id: string; ja_aberta: boolean }>("asaas_sync_abrir", { _account: acc, _actor: financeiro.uid, _de: "2026-10-21", _ate: "2026-12-10", _modo: "diario" })).dados).toEqual({ id: a.dados.id, ja_aberta: true });
    const e1 = `pay_${marca()}`, e2 = `pay_${marca()}`;
    const pg = await rpcServico("asaas_sync_pagina", { _run: a.dados.id, _rows: [pagamento(e1, cus, 1000), pagamento(e2, cus, 2000)], _cursor: { passo: 0, offset: 2, conferidas: 0 }, _paginas: 1 });
    expect(pg.erro).toBeNull();
    const est = await rpcServico<{ id: string; cursor: { offset: number } }>("asaas_sync_estado", { _account: acc });
    expect(est.dados).toMatchObject({ id: a.dados.id, cursor: { passo: 0, offset: 2 } });
    const conf = await rpcServico<string[]>("asaas_sync_conferir", { _run: a.dados.id, _limite: 50 });
    expect(conf.dados).toContain(sumida.ext);
    expect(conf.dados).not.toContain(e1);
    // o mesmo lote não volta na conferência seguinte
    expect((await rpcServico<string[]>("asaas_sync_conferir", { _run: a.dados.id, _limite: 50 })).dados).not.toContain(sumida.ext);
    const fim = await rpcServico<{ fechada: boolean; recebidas: number; inseridas: number; paginas: number }>("asaas_sync_concluir", { _run: a.dados.id, _erro: null });
    expect(fim.dados).toMatchObject({ fechada: true, recebidas: 2, inseridas: 2, paginas: 1 });
    expect((await um<{ status: string }>(`select status from public.asaas_charge_sync_runs where id=$1`, [a.dados.id])).status).toBe("concluida");
    expect(Number((await um<{ c: string }>(`select count(*) c from public.asaas_sync_vistas where run_id=$1`, [a.dados.id])).c)).toBe(0);
    expect((await rpcServico("asaas_sync_estado", { _account: acc })).dados).toBeNull();
    expect((await rpc(financeiro, "asaas_sync_abrir", { _account: acc, _actor: financeiro.uid, _de: "2026-10-21", _ate: "2026-12-10", _modo: "diario" })).ok).toBe(false);
  });
});
