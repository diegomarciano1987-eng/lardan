/**
 * 0458 — (b) trava de título manual com o mesmo valor de cobrança Asaas aberta sem título; (f) busca por valor.
 * Pedido do Daniel (03/12/2026). Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, ler, rpc, type Conta } from "./base";

let master: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const oficial = async <T>(sql: string, p: unknown[] = []) =>
  (await adm.begin(async (tx) => {
    await tx.unsafe(`select set_config('lardann.asaas_link','on',true)`);
    return (await tx.unsafe(sql, p)) as T[];
  }))[0]!;
let acc = "", emp = "";
const DIA = "2026-12-10";

const pessoa = async () => (await um<{ id: string }>(
  `insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO 0458 ${marca()}`])).id;
const cobranca = async (party: string, valor: number, status = "PENDING") => (await oficial<{ id: string }>(
  `insert into public.asaas_charges (account_id, external_id, value_cents, due_date, billing_type, external_status, party_id, raw)
   values ($1,$2,$3,$4,'UNDEFINED',$5,$6,'{}'::jsonb) returning id`, [acc, `pay_${marca()}`, valor, DIA, status, party])).id;
const titulo = (party: string, valor: number) => rpc<string>(master, "fin_title_create", { _payload: {
  direction: "receivable", party_id: party, descricao: `ISO 0458 ${marca()}`, valor_cents: valor, emissao: DIA, competencia: DIA, business_entity_id: emp,
  parcelas: [{ vencimento: DIA, valor_cents: valor }] } });

beforeAll(async () => {
  master = await criarConta({ nome: `master-0458-${marca()}`, papeis: ["master"], comParty: true });
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`ISO Asaas 0458 ${marca()}`])).id;
  emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`ISO Emp 0458 ${marca()}`])).id;
  acc = (await um<{ id: string }>(
    `insert into public.asaas_accounts (label, environment, financial_account_id, owner_entity_id, is_active) values ($1,'producao',$2,$3,true) returning id`,
    [`ISO 0458 ${marca()}`, fin, emp])).id;
});

describe("0458 trava de título manual x cobrança Asaas aberta", () => {
  test("mesmo valor de cobrança aberta sem título da mesma pessoa é recusado; outro valor e outra pessoa passam", async () => {
    const p = await pessoa(), outra = await pessoa();
    await cobranca(p, 23167);
    const r = await titulo(p, 23167);
    expect(r.ok).toBe(false);
    expect(r.erro).toContain("cobrança aberta no Asaas de R$ 231,67");
    expect((await titulo(p, 23168)).erro).toBeNull();
    expect((await titulo(outra, 23167)).erro).toBeNull();
  });

  test("cobrança já recebida ou já vinculada a um título não trava", async () => {
    const p = await pessoa();
    await cobranca(p, 42020, "RECEIVED");
    const t = await titulo(p, 42020);
    expect(t.erro).toBeNull();
    const q = await pessoa();
    const c = await cobranca(q, 50000);
    const base = await titulo(q, 60000);
    expect(base.erro).toBeNull();
    await oficial(`update public.asaas_charges set title_id=$2 where id=$1 returning id`, [c, base.dados]);
    expect((await titulo(q, 50000)).erro).toBeNull();
  });
});

describe("0458 busca por valor", () => {
  test("o termo vira centavos só quando é um valor", async () => {
    const v = async (t: string) => (await um<{ v: string | null }>(`select public.busca_valor_cents($1)::text v`, [t])).v;
    expect(await v("181,56")).toBe("18156");
    expect(await v("R$ 1.234,56")).toBe("123456");
    expect(await v("1.234")).toBe("123400");
    expect(await v("12.5")).toBe("1250");
    expect(await v("300")).toBe("30000");
    expect(await v("fatima")).toBeNull();
    expect(await v("2026-027143")).toBeNull();
  });

  test("títulos e contas a receber encontram pelo valor digitado", async () => {
    const p = await pessoa();
    const valor = 7_654_321 + Math.floor(Math.random() * 1000);
    const t = await titulo(p, valor);
    expect(t.erro).toBeNull();
    const termo = (valor / 100).toFixed(2).replace(".", ",");
    const l = await ler<{ l: { rows: { id: string }[] } }>(master, `select public.fin_titles_list('receivable', $1) l`, [termo]);
    expect(l.erro).toBeNull();
    expect(l.linhas[0]!.l.rows.map((x) => x.id)).toEqual([t.dados]);
    const pr = await ler<{ r: { rows: { title_id: string }[] } }>(master,
      `select public.fin_pagar_receber('receber', '2026-12-01'::date, '2026-12-31'::date, 'todos', 'todas', $1) r`, [termo]);
    expect(pr.erro).toBeNull();
    expect(pr.linhas[0]!.r.rows.map((x) => x.title_id)).toEqual([t.dados]);
  });
});
