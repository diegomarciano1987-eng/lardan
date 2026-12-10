/**
 * 0501 (Diego, 10/12/2026) — Banco ISOLADO, dados sintéticos.
 *  - a trava "cliente judicial" só vale com acordo judicial vigente ou dívida que já existia no encaminhamento;
 *  - processo pode ser encerrado/quitado (com motivo) e reaberto;
 *  - Pix com CPF no extrato: a lista diz de quem é e traz as cobranças do Asaas sem título da pessoa.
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
  return (await um<{ id: string }>(`insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO 0501 ${marca()}`])).id;
}
async function cliente(party: string | null) {
  const ext = `cus_${marca()}`;
  await adm.unsafe(`insert into public.asaas_customers (account_id, external_id, name, party_id, match_status) values ($1,$2,'ISO',$3,$4)`,
    [acc, ext, party, party ? "vinculado" : "pendente"]);
  return ext;
}
async function titulo(party: string, parcelas: number[], extra: Record<string, unknown> = {}) {
  const t = await rpc<string>(financeiro, "fin_title_create", { _payload: {
    direction: "receivable", party_id: party, descricao: "ISO 0501 fatura", valor_cents: parcelas.reduce((a, b) => a + b, 0),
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
    file = (await um<{ id: string }>(`insert into public.financial_statement_files (financial_account_id, storage_path, original_name, format, sha256) values ($1,$2,'ISO OFX','ofx',$2) returning id`, [banco, `iso-0501-${marca()}`])).id;
    imp = (await um<{ id: string }>(`insert into public.financial_statement_imports (file_id, financial_account_id) values ($1,$2) returning id`, [file, banco])).id;
  }
  return (await um<{ id: string }>(`insert into public.financial_statement_lines (financial_account_id, file_id, import_id, line_no, data, valor_cents, kind, historico, documento, bank_id, raw, status)
     values ($1,$2,$3,$4,'2026-12-09',$5,'entrada',$6,'00000000',$7,'{}'::jsonb,'pendente') returning id`, [banco, file, imp, ++linhaNo, valor, historico, `bk_${marca()}`])).id;
}

beforeAll(async () => {
  financeiro = await criarConta({ nome: "fin-0501", papeis: ["financeiro"], comParty: true });
  estoque = await criarConta({ nome: "estoque-0501", papeis: ["estoque"], comParty: true });
  await adm.unsafe(`insert into public.user_financial_access (user_id, nivel) values ($1,'completo') on conflict do nothing`, [financeiro.uid]).catch(() => undefined);
  emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`ISO Emp 0501 ${marca()}`])).id;
  banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`ISO Banco 0501 ${marca()}`])).id;
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`ISO Asaas 0501 ${marca()}`])).id;
  acc = await adm.begin(async (tx) => {
    await tx.unsafe(`set local session_replication_role = replica`);
    return ((await tx.unsafe(
      `insert into public.asaas_accounts (label, environment, financial_account_id, owner_entity_id, is_active, state, modo_execucao, ambiente_provedor, secret_ref, config_status)
       values ($1,'producao',$2,$3,true,'producao_conectada','conectado','producao','ASAAS_PRODUCAO_ISO','producao_configurada') returning id`,
      [`ISO 0501 ${marca()}`, fin, emp])) as { id: string }[])[0]!.id;
  });
  const r = await um<{ id: string } | undefined>(`select id from public.chart_of_accounts where codigo='3.1.1' limit 1`);
  plano311 = r?.id ?? (await um<{ id: string }>(`insert into public.chart_of_accounts (codigo, nome, natureza) values ('3.1.1','3.1.1','receita') returning id`)).id;
});


let cobrador: Conta;
const cpfNovo = () => { const b = String(100000000 + Math.floor(Math.random() * 899999999)); const d = (s: string) => { let t = 0; for (let k = 0; k < s.length; k++) t += Number(s[k]) * (s.length + 1 - k); const r = (t * 10) % 11; return r === 10 ? 0 : r; }; const d1 = d(b); return `${b}${d1}${d(b + d1)}`; };
const encaminhar = (party: string, quando: string) =>
  adm.unsafe(`insert into public.cob_judicial (party_id, processo, encaminhado_em) values ($1,'0000001-11.2025.8.16.0001', now() + $2::interval)`, [party, quando]);
type Estado = { tem_processo: boolean; encerrado: boolean; acordo_vigente: boolean; divida_judicial_cents: number; trava: boolean; encerrado_tipo?: string };

describe("0501 — trava judicial só com acordo ou dívida judicial em aberto", () => {
  beforeAll(async () => { cobrador = await criarConta({ nome: "cob-0501", papeis: ["cobranca"], comParty: true }); });

  test("processo cadastrado, sem acordo e sem dívida: a fatura comum do Asaas vira dívida normalmente (caso Juliana)", async () => {
    const p = await pessoa(); const cus = await cliente(p);
    await encaminhar(p, "-30 days");
    const c = await cobrancaSolta(p, cus, 20000);
    const est = await rpc<Estado>(financeiro, "cob_judicial_situacao", { _party: p });
    expect(est.dados).toMatchObject({ tem_processo: true, encerrado: false, acordo_vigente: false, divida_judicial_cents: 0, trava: false });
    const r = await rpc<{ installment_id: string }>(financeiro, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "fatura comum paga por fora", _confirmo_divida_nova: false });
    expect(r.erro).toBeNull();
    // a dívida nova nasceu depois do encaminhamento: é dívida comum e não liga a trava
    expect((await rpc<Estado>(financeiro, "cob_judicial_situacao", { _party: p })).dados.trava).toBe(false);
    expect(await saldo(r.dados.installment_id)).toBe(20000);
  });

  test("dívida que já existia no encaminhamento trava; encerrar o processo libera e reabrir volta a travar", async () => {
    const p = await pessoa(); const cus = await cliente(p);
    await titulo(p, [50000]);
    await encaminhar(p, "5 seconds");
    const c = await cobrancaSolta(p, cus, 12000);
    expect((await rpc<Estado>(financeiro, "cob_judicial_situacao", { _party: p })).dados).toMatchObject({ divida_judicial_cents: 50000, trava: true });
    const criar = () => rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "fatura comum paga por fora", _confirmo_divida_nova: true });
    expect((await criar()).erro).toContain("judicial");

    expect((await rpc(estoque, "cob_judicial_encerrar", { _party: p, _tipo: "quitado", _motivo: "sem permissão" })).erro).toContain("permissão");
    expect((await rpc(cobrador, "cob_judicial_encerrar", { _party: p, _tipo: "quitado", _motivo: "ok" })).erro).toContain("motivo");
    expect((await rpc(cobrador, "cob_judicial_encerrar", { _party: p, _tipo: "outro", _motivo: "processo arquivado" })).erro).toContain("quitado ou encerrado");
    const enc = await rpc<Estado>(cobrador, "cob_judicial_encerrar", { _party: p, _tipo: "encerrado", _motivo: "processo arquivado pelo juiz" });
    expect(enc.erro).toBeNull();
    expect(enc.dados).toMatchObject({ encerrado: true, encerrado_tipo: "encerrado", trava: false });
    expect((await rpc(cobrador, "cob_judicial_encerrar", { _party: p, _tipo: "encerrado", _motivo: "de novo, repetido" })).erro).toContain("já está encerrado");
    const aud = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='cob_judicial.encerrado' and entity_id=$1`, [p]);
    expect(aud.n).toBe(1);

    const reab = await rpc<Estado>(cobrador, "cob_judicial_reabrir", { _party: p, _motivo: "encerrado por engano" });
    expect(reab.dados).toMatchObject({ encerrado: false, trava: true });
    expect((await criar()).erro).toContain("judicial");
    await rpc(cobrador, "cob_judicial_encerrar", { _party: p, _tipo: "quitado", _motivo: "pagou tudo ao advogado" });
    expect((await criar()).erro).toBeNull();
  });

  test("acordo judicial vigente trava e impede encerrar o processo", async () => {
    const p = await pessoa(); const cus = await cliente(p);
    await encaminhar(p, "-30 days");
    await adm.unsafe(`insert into public.cob_judicial_acordos (party_id, data_acordo, total_cents, plano, status, autor_id)
                      values ($1, current_date, 30000, '[]'::jsonb, 'vigente', $2)`, [p, cobrador.uid]);
    const c = await cobrancaSolta(p, cus, 9000);
    expect((await rpc<Estado>(financeiro, "cob_judicial_situacao", { _party: p })).dados).toMatchObject({ acordo_vigente: true, trava: true });
    expect((await rpc(financeiro, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "fatura comum paga por fora", _confirmo_divida_nova: false })).erro).toContain("judicial");
    expect((await rpc(cobrador, "cob_judicial_encerrar", { _party: p, _tipo: "quitado", _motivo: "pagou tudo ao advogado" })).erro).toContain("acordo judicial vigente");
  });

  test("pessoa sem processo: nada a encerrar e nenhuma trava", async () => {
    const p = await pessoa();
    expect((await rpc<Estado>(financeiro, "cob_judicial_situacao", { _party: p })).dados).toMatchObject({ tem_processo: false, trava: false });
    expect((await rpc(cobrador, "cob_judicial_encerrar", { _party: p, _tipo: "quitado", _motivo: "não tem processo" })).erro).toContain("não tem processo");
  });
});

describe("0501 — Pix com CPF no extrato mostra a pessoa e as cobranças dela", () => {
  test("a lista diz de quem é o Pix e o plano traz a cobrança do Asaas sem título", async () => {
    const p = await pessoa(); const cus = await cliente(p); const cpf = cpfNovo();
    await adm.unsafe(`update public.parties set doc=$2, doc_digits=$2 where id=$1`, [p, cpf]);
    const c = await cobrancaSolta(p, cus, 42020);
    const l1 = await linha(6600, `PIX RECEBIDO     ${cpf}`);
    const l2 = await linha(5000, "TED RECEBIDA SEM DOCUMENTO");
    const quem = await rpc<Record<string, { cadastros: number; party_id: string | null; nome: string | null }>>(financeiro, "fin_extrato_pessoas", { _lines: [l1, l2] });
    expect(quem.erro).toBeNull();
    expect(quem.dados[l1]).toMatchObject({ cadastros: 1, party_id: p });
    expect(quem.dados[l1]!.nome).toContain("ISO 0501");
    expect(quem.dados[l2]).toBeUndefined();
    expect((await rpc(estoque, "fin_extrato_pessoas", { _lines: [l1] })).erro).toContain("permissão");

    const plano = await rpc<{ situacao: string; party_id: string; sem_titulo: { charge_id: string; valor_cents: number }[] }>(financeiro, "fin_mesa_por_documento", { _line: l1 });
    expect(plano.dados).toMatchObject({ situacao: "sem_aberto", party_id: p });
    expect(plano.dados.sem_titulo).toEqual([expect.objectContaining({ charge_id: c.id, valor_cents: 42020 })]);

    // cria a dívida, abate o Pix: sobra o saldo em aberto
    const t = await rpc<{ installment_id: string }>(financeiro, "asaas_cobranca_titulo_criar", { _charge: c.id, _motivo: "recebeu parte por Pix no banco", _confirmo_divida_nova: false });
    expect(t.erro).toBeNull();
    const depois = await rpc<{ situacao: string; sem_titulo: unknown[]; parcelas: { installment_id: string; aloc_cents: number }[] }>(financeiro, "fin_mesa_por_documento", { _line: l1 });
    expect(depois.dados.situacao).toBe("ok");
    expect(depois.dados.sem_titulo).toEqual([]);
    expect(depois.dados.parcelas[0]).toMatchObject({ installment_id: t.dados.installment_id, aloc_cents: 6600 });
    const rec = await rpc(financeiro, "fin_reconcile", { _payload: { line_ids: [l1], alocacoes: [{ installment_id: t.dados.installment_id, valor_cents: 6600 }], idempotency_key: `t0501:${l1}` } });
    expect(rec.erro).toBeNull();
    expect(await saldo(t.dados.installment_id)).toBe(42020 - 6600);
  });
});
