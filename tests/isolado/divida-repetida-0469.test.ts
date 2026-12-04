/**
 * 0469 (Diego/Daniel, 04/12/2026) — fiado antigo que também nasceu como título do Asaas (mesma dívida duas vezes).
 * O sistema só mostra o caso; a decisão é de quem gerencia contas a receber. Banco ISOLADO, dados sintéticos
 * com os valores do caso relatado: fiado R$ 828,64 (R$ 194,00 pagos), repetida R$ 728,64, fatura nova R$ 813,20.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

let master: Conta, estoque: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const ANTIGO = "2026-10-26", NOVO = "2026-12-05", PAGO = "2026-12-01";
let plano = "", acc = "", arq = "", imp = "", linhaNo = 0;

type Caso = {
  antigo: { title_id: string; installment_id: string; saldo_cents: number; pago_cents: number };
  repetido: { title_id: string; saldo_cents: number };
  novo: { title_id: string; installment_id: string; saldo_cents: number } | null;
  outros_abertos_cents: number; pode_abater_no_novo: boolean; porque_nao: string | null;
};

const pessoa = async () => (await um<{ id: string }>(
  `insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO 0469 ${marca()}`])).id;
const titulo = async (party: string, valor: number, venc: string, origem: string | null) => {
  const t = await rpc<string>(master, "fin_title_create", { _payload: {
    direction: "receivable", party_id: party, descricao: `ISO 0469 ${marca()}`, valor_cents: valor, emissao: venc, competencia: venc,
    chart_account_id: plano, parcelas: [{ vencimento: venc, valor_cents: valor }] } });
  if (!t.ok) throw new Error(t.erro!);
  if (origem) await adm.unsafe(`update public.financial_titles set sistema_origem=$2 where id=$1`, [t.dados, origem]);
  const inst = (await um<{ id: string }>(`select id from public.financial_installments where title_id=$1`, [t.dados])).id;
  return { title: t.dados!, inst };
};
const linha = async (valor: number) => (await um<{ id: string }>(
  `insert into public.financial_statement_lines (import_id, file_id, financial_account_id, line_no, data, valor_cents, kind, historico, hash, status)
   values ($1,$2,$3,$4,$5,$6,'entrada','Pix recebido ISO 0469',$7,'pendente') returning id`,
  [imp, arq, acc, ++linhaNo, PAGO, valor, marca()])).id;
const conciliar = async (l: string, inst: string, valor: number) => {
  const alocacoes = [{ installment_id: inst, valor_cents: valor }];
  const r = await rpc<{ id: string }>(master, "fin_reconcile", { _payload: { line_ids: [l], alocacoes, idempotency_key: `${l}:${JSON.stringify(alocacoes)}` } });
  if (!r.ok) throw new Error(r.erro!);
};
const saldo = async (inst: string) => Number((await um<{ s: string }>(`select saldo_cents::text s from public.fin_installment_saldos where installment_id=$1`, [inst])).s);
const pago = async (inst: string) => Number((await um<{ s: string }>(`select coalesce(sum(valor_cents),0)::text s from public.financial_allocations where installment_id=$1`, [inst])).s);
const status = async (title: string) => (await um<{ s: string }>(`select status::text s from public.financial_titles where id=$1`, [title])).s;
const caixa = async () => Number((await um<{ s: string }>(`select coalesce(sum(valor_cents),0)::text s from public.financial_account_movements where financial_account_id=$1`, [acc])).s);

/** O caso completo: fiado com 114,00 + 80,00 conciliados, cobrança repetida e fatura nova. */
const cenario = async (valorNovo = 81320) => {
  const p = await pessoa();
  const f = await titulo(p, 82864, ANTIGO, "fiado_historico");
  const d = await titulo(p, 72864, ANTIGO, "asaas");
  const nv = await titulo(p, valorNovo, NOVO, "asaas");
  await conciliar(await linha(11400), f.inst, 11400);
  await conciliar(await linha(8000), f.inst, 8000);
  return { p, f, d, nv };
};

beforeAll(async () => {
  master = await criarConta({ nome: `master-0469-${marca()}`, papeis: ["master"], comParty: true });
  estoque = await criarConta({ nome: `estoque-0469-${marca()}`, papeis: ["estoque"], comParty: true });
  plano = (await um<{ id: string }>(`insert into public.chart_of_accounts (codigo, nome, natureza) values ($1,$1,'receita') returning id`, [`ISO-0469-${marca()}`])).id;
  acc = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`ISO 0469 ${marca()}`])).id;
  arq = (await um<{ id: string }>(
    `insert into public.financial_statement_files (financial_account_id, storage_path, original_name, format, sha256) values ($1,'iso/0469.csv','0469.csv','csv',$2) returning id`, [acc, marca()])).id;
  imp = (await um<{ id: string }>(`insert into public.financial_statement_imports (file_id, financial_account_id) values ($1,$2) returning id`, [arq, acc])).id;
});

describe("0469 aviso: mesma dívida duas vezes", () => {
  test("o caso aparece para o financeiro com os três títulos e os valores certos; quem não gerencia contas a receber não vê", async () => {
    const { p, f, d, nv } = await cenario();
    const r = await rpc<Caso | null>(master, "cob_divida_repetida", { _party: p });
    expect(r.erro).toBeNull();
    const c = r.dados!;
    expect(c.antigo.title_id).toBe(f.title);
    expect(c.antigo.saldo_cents).toBe(63464);
    expect(c.antigo.pago_cents).toBe(19400);
    expect(c.repetido.title_id).toBe(d.title);
    expect(c.repetido.saldo_cents).toBe(72864);
    expect(c.novo!.title_id).toBe(nv.title);
    expect(c.novo!.saldo_cents).toBe(81320);
    expect(c.outros_abertos_cents).toBe(0);
    expect(c.pode_abater_no_novo).toBe(true);
    expect((await rpc<Caso | null>(estoque, "cob_divida_repetida", { _party: p })).dados).toBeNull();
  });

  test("pessoa só com fiado e fatura nova (sem cobrança repetida) não gera aviso", async () => {
    const p = await pessoa();
    await titulo(p, 82864, ANTIGO, "fiado_historico");
    await titulo(p, 81320, NOVO, "asaas");
    await titulo(p, 72864, "2026-11-10", "asaas"); // outro vencimento: não é a mesma dívida
    expect((await rpc<Caso | null>(master, "cob_divida_repetida", { _party: p })).dados).toBeNull();
  });

  test("abater da fatura nova: os R$ 194,00 passam para ela (fica R$ 619,20), o caixa não muda e os antigos saem", async () => {
    const { p, f, d, nv } = await cenario();
    const antes = await caixa();
    const semPermissao = await rpc(estoque, "cob_divida_repetida_mover_pagamento", { _party: p, _motivo: "tentativa sem acesso" });
    expect(semPermissao.ok).toBe(false);
    const m = await rpc<{ movido_cents: number; pagamentos: number }>(master, "cob_divida_repetida_mover_pagamento", { _party: p, _motivo: "Decisão do financeiro no aviso da ficha" });
    expect(m.erro).toBeNull();
    expect(m.dados!.movido_cents).toBe(19400);
    expect(m.dados!.pagamentos).toBe(2);
    expect(await pago(f.inst)).toBe(0);
    expect(await pago(nv.inst)).toBe(19400);
    expect(await saldo(nv.inst)).toBe(61920);
    expect(await caixa()).toBe(antes); // o dinheiro já estava na conta: nada entra de novo

    const lf = await rpc<{ modo: string }>(master, "fin_divida_liquidar", { _title: f.title, _installment: null, _motivo: "Fiado substituído pela fatura nova" });
    const ld = await rpc<{ modo: string }>(master, "fin_divida_liquidar", { _title: d.title, _installment: null, _motivo: "Fiado substituído pela fatura nova" });
    expect(lf.dados!.modo).toBe("cancelado");
    expect(ld.dados!.modo).toBe("cancelado");
    expect(await status(f.title)).toBe("cancelado");
    expect(await status(d.title)).toBe("cancelado");
    expect((await rpc<Caso | null>(master, "cob_divida_repetida", { _party: p })).dados).toBeNull();
    const ev = await um<{ n: string }>(`select count(*)::text n from public.audit_logs where action='cobranca.divida_repetida.pagamento_movido' and entity_id=$1`, [p]);
    expect(ev.n).toBe("1");
    // repetir depois de resolvido é recusado, sem mexer em nada
    const de_novo = await rpc(master, "cob_divida_repetida_mover_pagamento", { _party: p, _motivo: "clique repetido no aviso" });
    expect(de_novo.ok).toBe(false);
    expect(await pago(nv.inst)).toBe(19400);
  });

  test("pagamento fica no fiado antigo: os R$ 194,00 continuam lá, o saldo sai e ela deve só a fatura nova de R$ 813,20", async () => {
    const { p, f, d, nv } = await cenario();
    const antes = await caixa();
    const lf = await rpc<{ modo: string; valor_cents: number }>(master, "fin_divida_liquidar", { _title: f.title, _installment: null, _motivo: "Fiado substituído pela fatura nova" });
    const ld = await rpc<{ modo: string }>(master, "fin_divida_liquidar", { _title: d.title, _installment: null, _motivo: "Fiado substituído pela fatura nova" });
    expect(lf.dados!.modo).toBe("abatido");
    expect(lf.dados!.valor_cents).toBe(63464);
    expect(ld.dados!.modo).toBe("cancelado");
    expect(await pago(f.inst)).toBe(19400);
    expect(await saldo(f.inst)).toBe(0);
    expect(await saldo(nv.inst)).toBe(81320);
    expect(await caixa()).toBe(antes);
    expect((await rpc<Caso | null>(master, "cob_divida_repetida", { _party: p })).dados).toBeNull();
  });

  test("fatura nova menor que o valor pago: mover é recusado com o motivo e nada muda", async () => {
    const { p, f, nv } = await cenario(10000);
    const c = (await rpc<Caso | null>(master, "cob_divida_repetida", { _party: p })).dados!;
    expect(c.pode_abater_no_novo).toBe(false);
    expect(c.porque_nao).toContain("menor que o valor já pago");
    const m = await rpc(master, "cob_divida_repetida_mover_pagamento", { _party: p, _motivo: "tentativa com fatura menor" });
    expect(m.ok).toBe(false);
    expect(await pago(f.inst)).toBe(19400);
    expect(await pago(nv.inst)).toBe(0);
  });
});
