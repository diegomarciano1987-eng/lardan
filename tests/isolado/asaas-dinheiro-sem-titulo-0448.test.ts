/**
 * 0448 — Fatura do Asaas "recebida em dinheiro" SEM título no Lardan vira encerrada (banco ISOLADO, dados sintéticos).
 * Pedido do Daniel (02/12/2026): sai de vencidas/inadimplência, não lança caixa, não mexe em conciliação,
 * continua no histórico e a regra vale para as próximas.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

let master: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const oficial = async <T>(sql: string, p: unknown[] = []) =>
  (await adm.begin(async (tx) => {
    await tx.unsafe(`select set_config('lardann.asaas_link','on',true)`);
    return (await tx.unsafe(sql, p)) as T[];
  }))[0]!;
let acc = "", fin = "", emp = "";

async function pessoa() {
  const nome = `ISO 0448 ${marca()}`;
  return (await um<{ id: string }>(`insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [nome])).id;
}
async function cobranca(status: string, valor = 10000, party?: string) {
  const ext = `pay_${marca()}`;
  const pago = status === "RECEIVED_IN_CASH" || status === "RECEIVED";
  const id = (await oficial<{ id: string }>(
    `insert into public.asaas_charges (account_id, external_id, value_cents, received_cents, due_date, payment_date, billing_type, external_status, party_id, raw)
     values ($1,$2,$3,$4,'2026-01-12',$5,'UNDEFINED',$6,$7,'{}'::jsonb) returning id`,
    [acc, ext, valor, pago ? valor : null, pago ? "2026-04-16" : null, status, party ?? (await pessoa())])).id;
  return { id, ext };
}
const situacao = async (id: string) => (await um<{ s: string }>(`select reconcile_status s from public.asaas_charges where id=$1`, [id])).s;
const registro = async (id: string) =>
  (await adm.unsafe(`select origem, lote, reaberta_em, reaberta_motivo from public.asaas_dinheiro_encerradas where charge_id=$1 order by encerrada_em`, [id])) as
    { origem: string; lote: string | null; reaberta_em: string | null; reaberta_motivo: string | null }[];
const abertas = async (id: string) =>
  Number((await um<{ c: string }>(`select count(*) c from public.fin_asaas_abertas('2026-01-31'::date) where id=$1`, [id])).c);
const financeiro = async () => um<{ s: string; m: string; t: string }>(
  `select (select count(*) from public.financial_settlements)::text s, (select count(*) from public.financial_account_movements)::text m, (select count(*) from public.financial_titles)::text t`);
const mudarStatus = (id: string, st: string) => oficial(`update public.asaas_charges set external_status=$2 where id=$1 returning id`, [id, st]);

beforeAll(async () => {
  master = await criarConta({ nome: "master-0448", papeis: ["master"], comParty: true });
  fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`ISO Asaas 0448 ${marca()}`])).id;
  emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`ISO Emp 0448 ${marca()}`])).id;
  acc = (await um<{ id: string }>(
    `insert into public.asaas_accounts (label, environment, financial_account_id, owner_entity_id, is_active) values ($1,'producao',$2,$3,true) returning id`,
    [`ISO 0448 ${marca()}`, fin, emp])).id;
});

describe("0448 fatura recebida em dinheiro sem título", () => {
  test("a que PASSA a recebida em dinheiro sem título encerra sozinha, sem caixa nem título", async () => {
    const antes = await financeiro();
    const c = await cobranca("OVERDUE");
    expect(await situacao(c.id)).toBe("pendente");
    expect(await abertas(c.id)).toBe(1); // vencida em aberto no corte
    await mudarStatus(c.id, "RECEIVED_IN_CASH");
    expect(await situacao(c.id)).toBe("ignorado");
    expect(await abertas(c.id)).toBe(0);
    const r = await registro(c.id);
    expect(r.length).toBe(1);
    expect(r[0]!.origem).toBe("regra");
    expect(await financeiro()).toEqual(antes);
    // continua no histórico
    expect((await um<{ c: string }>(`select count(*) c from public.asaas_charges where id=$1 and external_status='RECEIVED_IN_CASH'`, [c.id])).c).toBe("1");
  });

  test("a que já chega recebida em dinheiro também encerra", async () => {
    const c = await cobranca("RECEIVED_IN_CASH");
    expect(await situacao(c.id)).toBe("ignorado");
  });

  test("Pix/boleto recebido normal e fatura em aberto não são tocados", async () => {
    const a = await cobranca("RECEIVED"), b = await cobranca("PENDING");
    expect(await situacao(a.id)).toBe("pendente");
    expect(await situacao(b.id)).toBe("pendente");
    expect((await registro(a.id)).length + (await registro(b.id)).length).toBe(0);
  });

  test("se o Asaas desfaz o recebimento, a fatura volta a contar", async () => {
    const c = await cobranca("RECEIVED_IN_CASH");
    await mudarStatus(c.id, "OVERDUE");
    expect(await situacao(c.id)).toBe("pendente");
    expect(await abertas(c.id)).toBe(1);
    expect((await registro(c.id))[0]!.reaberta_motivo).toContain("OVERDUE");
  });

  test("reabrir exige permissão e motivo; reaberta não encerra de novo sozinha", async () => {
    const c = await cobranca("RECEIVED_IN_CASH");
    const visitante = await criarConta({ nome: `cons-0448-${marca()}`, papeis: ["consultora"], comParty: true });
    expect((await rpc(visitante, "asaas_dinheiro_reabrir", { _charge: c.id, _motivo: "quero reabrir" })).erro).toBeTruthy();
    expect((await rpc(master, "asaas_dinheiro_reabrir", { _charge: c.id, _motivo: "" })).erro).toContain("motivo");
    const ok = await rpc(master, "asaas_dinheiro_reabrir", { _charge: c.id, _motivo: "Daniel pediu para conferir" });
    expect(ok.erro).toBeFalsy();
    expect(await situacao(c.id)).toBe("pendente");
    // uma atualização qualquer do espelho, sem mudar a situação, não encerra de novo
    await oficial(`update public.asaas_charges set raw='{"x":1}'::jsonb where id=$1 returning id`, [c.id]);
    expect(await situacao(c.id)).toBe("pendente");
    expect((await rpc(visitante, "asaas_dinheiro_encerrar_lote", { _pays: [c.ext], _lote: "x", _motivo: "x", _qtd: 1, _total_cents: 10000 })).erro).toBeTruthy();
  });

  test("lote é tudo ou nada e confere quantidade e total", async () => {
    // cobranças antigas (já em dinheiro antes da regra): simuladas reabrindo
    const a = await cobranca("RECEIVED_IN_CASH", 4777), b = await cobranca("RECEIVED_IN_CASH", 21847), c = await cobranca("PENDING", 500);
    for (const x of [a, b]) await rpc(master, "asaas_dinheiro_reabrir", { _charge: x.id, _motivo: "preparo do teste" });
    const lote = (pays: string[], qtd: number, total: number) =>
      adm.unsafe(`select public.asaas_dinheiro_encerrar_lote($1::text[], 'iso-lote', 'teste', $2, $3) r`, [`{${pays.join(",")}}`, qtd, total])
        .then((r: unknown) => ({ r: (r as { r: unknown }[])[0]!.r, erro: null as string | null }), (e: Error) => ({ r: null, erro: e.message }));
    expect((await lote([a.ext, b.ext], 2, 1)).erro).toContain("não fechou");
    expect((await lote([a.ext, b.ext, c.ext], 3, 27124)).erro).toContain("nao_e_recebida_em_dinheiro");
    expect(await situacao(a.id)).toBe("pendente");
    const antes = await financeiro();
    const ok = await lote([a.ext, b.ext], 2, 26624);
    expect(ok.erro).toBeNull();
    expect(await situacao(a.id)).toBe("ignorado");
    expect(await situacao(b.id)).toBe("ignorado");
    expect((await registro(a.id)).at(-1)!.lote).toBe("iso-lote");
    expect(await financeiro()).toEqual(antes);
    expect((await lote([a.ext, b.ext], 2, 26624)).erro).toContain("ja_encerrada");
  });
});
