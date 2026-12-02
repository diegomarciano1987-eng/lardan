/**
 * 0448 (Daniel, 02/12/2026) — Cheques: só a conciliação lança dinheiro no banco.
 * Reproduz o caso S/N-6 (R$ 5.000 entrou 2x no Sicoob) e prova a correção: estorna só a entrada duplicada,
 * o título continua quitado, a baixa/conciliação não muda e a DRE não muda. Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { adm, criarConta, rpc, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta;
let sicoob = "", cliente = "";
const saldo = async (conta: string, ate = "2026-12-02") =>
  Number((await um<{ s: string }>(`select public.fin_saldo_conta($1,$2::date)::text s`, [conta, ate])).s);

async function titulo(valor: number, numero?: string) {
  const t = await um<{ id: string }>(
    `insert into public.financial_titles (direction, party_id, descricao, valor_cents, status, emissao, competencia)
     values ('receivable',$1,$2,$3,'ativo','2026-10-09','2026-10-01') returning id`, [cliente, `Cheque teste ${marca}`, valor]);
  if (numero) await adm.unsafe(`update public.financial_titles set numero=$2 where id=$1`, [t.id, numero]);
  const i = await um<{ id: string }>(`insert into public.financial_installments (title_id, numero, vencimento, valor_cents) values ($1,1,'2026-10-30',$2) returning id`, [t.id, valor]);
  return { titulo: t.id, inst: i.id };
}
async function cheque(numero: string, valor: number, extra: Record<string, unknown> = {}) {
  const r = await rpc<string>(master, "fin_cheque_registrar", { _payload: { numero, emitente_nome: "JUV. PEÇAS - ENTRADA COMISSÃO VENDA", valor_cents: valor, bom_para: "2026-10-30", recebido_em: "2026-10-09", ...extra } });
  if (r.erro) throw new Error(r.erro);
  return r.dados;
}
const baixar = (inst: string, valor: number, data: string) =>
  rpc<{ id: string }>(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: sicoob, data, valor_cents: valor,
    referencia: "LIBERAÇÃO DE DEPÓSITO BLOQUEADO", idempotency_key: `t-${marca}-${inst}`, alocacoes: [{ installment_id: inst, valor_cents: valor }] } });

beforeAll(async () => {
  master = await criarConta({ nome: `chq-master-${marca}`, papeis: ["master"], comParty: true });
  cliente = master.partyId!;
  sicoob = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`SICOOB teste ${marca}`])).id;
  // isola: outros S/N-6 / 2026-022365 de rodadas anteriores saem do caminho da correção
  await adm.unsafe(`update public.fin_cheques set numero = numero || '-old-' || left(id::text,6) where numero = 'S/N-6'`);
  await adm.unsafe(`update public.financial_titles set numero = numero || '-old-' || left(id::text,6) where numero = '2026-022365'`);
});

describe("0448 — o caso S/N-6", () => {
  test("reproduz a duplicidade (regra antiga) e a correção estorna só a entrada duplicada", async () => {
    const { titulo: tit, inst } = await titulo(500000, "2026-022365");
    const ch = await cheque("S/N-6", 500000);
    expect((await rpc(master, "fin_cheque_mudar", { _id: ch, _para: "depositado", _payload: { account_id: sicoob } })).erro).toBeNull();
    // 03/11: a liberação do depósito é conciliada na baixa do título
    const b = await baixar(inst, 500000, "2026-11-03");
    expect(b.erro).toBeNull();
    // o que a regra ANTIGA fazia ao marcar "Compensado" na carteira: outra entrada de R$ 5.000, sem título
    await adm.unsafe(`update public.fin_cheques set status='compensado' where id=$1`, [ch]);
    await adm.unsafe(`insert into public.fin_cheque_eventos (cheque_id,de,para,detalhe) values ($1,'depositado','compensado','{"baixa":null}')`, [ch]);
    await adm.unsafe(`insert into public.financial_account_movements (financial_account_id, kind, data, valor_cents, descricao)
                      values ($1,'entrada','2026-11-03',500000,'Cheque compensado nº S/N-6 · JUV. PEÇAS - ENTRADA COMISSÃO VENDA')`, [sicoob]);
    expect(await saldo(sicoob)).toBe(1000000);   // dobrado, como no Sicoob (R$ 8.941,20 x R$ 3.941,20)
    const lista = await rpc<{ alertas: { entrada_duplicada: number } }>(master, "fin_cheques_lista", { _status: "compensado", _q: null });
    expect(Number(lista.dados.alertas.entrada_duplicada)).toBeGreaterThanOrEqual(1);

    const dreAntes = await adm.unsafe(`select coalesce(sum(valor_cents),0)::bigint v, count(*)::int n from public.fin_dre_base('2026-11-01','2026-11-30',null,null,null)`);
    const baixasAntes = await um<{ n: number }>(`select count(*)::int n from public.financial_allocations where installment_id=$1`, [inst]);
    // roda a correção exatamente como está na migração
    const sql = readFileSync(new URL("../../drizzle/migrations/0449_cheques_so_conciliacao_lanca.sql", import.meta.url), "utf8");
    const bloco = sql.slice(sql.indexOf("DO $fix$"), sql.lastIndexOf("$fix$;") + 6);
    await adm.unsafe(bloco);
    expect(await saldo(sicoob)).toBe(500000);                    // banco = Cloud
    expect(await saldo(sicoob, "2026-11-03")).toBe(500000);       // certo desde 03/11
    expect(Number((await um<{ s: string }>(`select public.fin_installment_saldo($1)::text s`, [inst])).s)).toBe(0);   // título continua quitado
    expect((await um<{ n: number }>(`select count(*)::int n from public.financial_allocations where installment_id=$1`, [inst])).n).toBe(baixasAntes.n);
    expect((await um<{ s: string }>(`select status s from public.financial_titles where id=$1`, [tit])).s).not.toBe("cancelado");
    const dreDepois = await adm.unsafe(`select coalesce(sum(valor_cents),0)::bigint v, count(*)::int n from public.fin_dre_base('2026-11-01','2026-11-30',null,null,null)`);
    expect(dreDepois).toEqual(dreAntes);                          // DRE de novembro não muda
    const c = await um<{ status: string; installment_id: string }>(`select status, installment_id::text from public.fin_cheques where id=$1`, [ch]);
    expect(c).toEqual({ status: "compensado", installment_id: inst });
    expect((await um<{ n: number }>(`select count(*)::int n from public.financial_account_movements where financial_account_id=$1`, [sicoob])).n).toBe(3); // nada apagado
    // rodar de novo não faz nada
    await adm.unsafe(bloco);
    expect(await saldo(sicoob)).toBe(500000);
    const a = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='cheque.estorno_entrada_duplicada' and entity_id=$1`, [ch]);
    expect(a.n).toBe(1);
  });
});

describe("0448 — regra nova: só a conciliação lança dinheiro", () => {
  test("compensar na carteira com título em aberto é recusado e não cria entrada; a conciliação compensa sozinha", async () => {
    const { inst } = await titulo(72000);
    const ch = await cheque(`C${marca}1`, 72000);
    expect((await rpc(master, "fin_cheque_mudar", { _id: ch, _para: "depositado", _payload: { account_id: sicoob, installment_id: inst } })).erro).toBeNull();
    const antes = await saldo(sicoob);
    expect((await rpc(master, "fin_cheque_mudar", { _id: ch, _para: "compensado", _payload: {} })).erro).toContain("Concilie a liberação");
    expect(await saldo(sicoob)).toBe(antes);
    expect((await baixar(inst, 72000, "2026-12-01")).erro).toBeNull();
    expect(await saldo(sicoob)).toBe(antes + 72000);              // entrou UMA vez
    const c = await um<{ status: string }>(`select status from public.fin_cheques where id=$1`, [ch]);
    expect(c.status).toBe("compensado");
    const ev = await um<{ m: string }>(`select motivo m from public.fin_cheque_eventos where cheque_id=$1 order by created_at desc limit 1`, [ch]);
    expect(ev.m).toContain("conciliação");
    // desfazer compensação automática: só o status volta; a baixa conciliada fica
    expect((await rpc(master, "fin_cheque_desfazer", { _id: ch, _motivo: "" })).erro).toContain("motivo");
    const d = await rpc<{ status: string; estorno_movimento: string | null; estorno_baixa: string | null }>(master, "fin_cheque_desfazer", { _id: ch, _motivo: "teste" });
    expect(d.dados).toMatchObject({ status: "depositado", estorno_movimento: null, estorno_baixa: null });
    expect(await saldo(sicoob)).toBe(antes + 72000);
    const d2 = await rpc<{ status: string }>(master, "fin_cheque_desfazer", { _id: ch, _motivo: "depositei errado" });
    expect(d2.dados.status).toBe("em_maos");
    expect((await rpc(master, "fin_cheque_desfazer", { _id: ch, _motivo: "x" })).erro).not.toBeNull();
    const au = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where entity_id=$1 and action in ('cheque.desfazer_compensacao','cheque.desfazer_deposito')`, [ch]);
    expect(au.n).toBe(2);
  });

  test("título já quitado: compensar só muda o status (sem dinheiro); sem título exige motivo", async () => {
    const { inst } = await titulo(30000);
    expect((await baixar(inst, 30000, "2026-12-01")).erro).toBeNull();
    const ch = await cheque(`C${marca}2`, 30000);
    await rpc(master, "fin_cheque_mudar", { _id: ch, _para: "depositado", _payload: { account_id: sicoob } });
    const antes = await saldo(sicoob);
    expect((await rpc(master, "fin_cheque_mudar", { _id: ch, _para: "compensado", _payload: { installment_id: inst } })).erro).toBeNull();
    expect(await saldo(sicoob)).toBe(antes);
    const solto = await cheque(`C${marca}3`, 10000);
    await rpc(master, "fin_cheque_mudar", { _id: solto, _para: "depositado", _payload: { account_id: sicoob } });
    expect((await rpc(master, "fin_cheque_mudar", { _id: solto, _para: "compensado", _payload: {} })).erro).toContain("Cheque sem título");
    expect((await rpc(master, "fin_cheque_mudar", { _id: solto, _para: "compensado", _payload: { motivo: "cheque antigo, conciliado à parte" } })).erro).toBeNull();
    expect(await saldo(sicoob)).toBe(antes);
  });

  test("compensação antiga que lançou dinheiro sem conciliação: desfazer estorna com lançamento contrário", async () => {
    const ch = await cheque(`C${marca}4`, 45000);
    await rpc(master, "fin_cheque_mudar", { _id: ch, _para: "depositado", _payload: { account_id: sicoob } });
    await adm.unsafe(`update public.fin_cheques set status='compensado' where id=$1`, [ch]);
    await adm.unsafe(`insert into public.fin_cheque_eventos (cheque_id,de,para,detalhe) values ($1,'depositado','compensado','{"baixa":null}')`, [ch]);
    await adm.unsafe(`insert into public.financial_account_movements (financial_account_id, kind, data, valor_cents, descricao)
                      values ($1,'entrada','2026-11-20',45000,'Cheque compensado nº C${marca}4 · JUV. PEÇAS - ENTRADA COMISSÃO VENDA')`, [sicoob]);
    const antes = await saldo(sicoob);
    const d = await rpc<{ status: string; estorno_movimento: string }>(master, "fin_cheque_desfazer", { _id: ch, _motivo: "voltou sem fundo" });
    expect(d.erro).toBeNull();
    expect(d.dados.estorno_movimento).toBeTruthy();
    expect(await saldo(sicoob)).toBe(antes - 45000);
    const m = await um<{ data: string }>(`select data::text from public.financial_account_movements where id=$1`, [d.dados.estorno_movimento]);
    expect(m.data).toBe("2026-11-20");
  });

  test("alertas: depositado parado há mais de 3 dias úteis e em mãos com bom para vencido; outro usuário não mexe", async () => {
    const parado = await cheque(`C${marca}5`, 12000);
    await rpc(master, "fin_cheque_mudar", { _id: parado, _para: "depositado", _payload: { account_id: sicoob } });
    await adm.unsafe(`update public.fin_cheque_eventos set created_at = now() - interval '9 days' where cheque_id=$1 and para='depositado'`, [parado]);
    const vencido = await cheque(`C${marca}6`, 13000, { bom_para: "2026-11-01" });
    const l = await rpc<{ alertas: Record<string, number>; linhas: { id: string; alerta: string | null }[] }>(master, "fin_cheques_lista", { _status: null, _q: marca });
    expect(l.erro).toBeNull();
    expect(l.dados.linhas.find((x) => x.id === parado)!.alerta).toContain("dias úteis");
    expect(l.dados.linhas.find((x) => x.id === vencido)!.alerta).toContain("Bom para vencido");
    expect(Number(l.dados.alertas.deposito_parado)).toBeGreaterThanOrEqual(1);
    expect(Number(l.dados.alertas.bom_para_vencido)).toBeGreaterThanOrEqual(1);
    const cons = await criarConta({ nome: `chq-cons-${marca}`, papeis: ["consultora"], comParty: true });
    expect((await rpc(cons, "fin_cheque_desfazer", { _id: parado, _motivo: "x" })).erro).toContain("Sem permissão");
  });
});
