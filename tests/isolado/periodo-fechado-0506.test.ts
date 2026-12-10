/**
 * 0506 (Daniel, 10/12/2026) — Banco ISOLADO, dados sintéticos.
 * Fechar o mês trava só o que acontece DENTRO dele:
 *  - fatura do Asaas emitida em mês fechado vira dívida no mês aberto, com o vencimento original e a emissão original no histórico;
 *  - "pago por outra forma" vale pela data do pagamento;
 *  - título de mês fechado continua recebendo baixa em mês aberto, mas não pode ser cancelado;
 *  - a mensagem diz qual data travou e qual título.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

let financeiro: Conta, master: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let fin: string, emp: string, acc: string, banco: string, hoje: string;
const saldo = async (inst: string) => Number((await um<{ s: string }>(`select public.fin_installment_saldo($1) s`, [inst])).s);

async function pessoa(nome = "ISO 0506") {
  return (await um<{ id: string }>(`insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`${nome} ${marca()}`])).id;
}
async function cobranca(party: string, valor: number, criada: string, vence: string, status = "PENDING") {
  return (await adm.begin(async (tx) => {
    await tx.unsafe(`select set_config('lardann.asaas_link','on',true)`);
    return (await tx.unsafe(
      `insert into public.asaas_charges (account_id, external_id, customer_external_id, value_cents, due_date, billing_type, external_status, party_id, raw, reconcile_status)
       values ($1,$2,'cus_iso',$3,$4::date,'BOLETO',$5,$6,$7::text::jsonb,'pendente') returning id`,
      [acc, `pay_${marca()}`, valor, vence, status, party, JSON.stringify({ dateCreated: criada })])) as { id: string }[];
  }))[0]!.id;
}
type Tit = { emissao: string; competencia: string; observacao: string; numero: string; vencimento: string };
const lerTitulo = (id: string) => um<Tit>(
  `select t.emissao::text, t.competencia::text, t.observacao, t.numero,
          (select i.vencimento::text from public.financial_installments i where i.title_id=t.id order by numero limit 1) vencimento
     from public.financial_titles t where t.id=$1`, [id]);

beforeAll(async () => {
  financeiro = await criarConta({ nome: "fin-0506", papeis: ["financeiro"], comParty: true });
  master = await criarConta({ nome: "master-0506", papeis: ["master"], comParty: true });
  await adm.unsafe(`insert into public.user_financial_access (user_id, nivel) values ($1,'completo') on conflict do nothing`, [financeiro.uid]).catch(() => undefined);
  fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`ISO Asaas 0506 ${marca()}`])).id;
  banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`ISO Banco 0506 ${marca()}`])).id;
  emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`ISO Emp 0506 ${marca()}`])).id;
  acc = (await um<{ id: string }>(
    `insert into public.asaas_accounts (label, environment, financial_account_id, owner_entity_id, is_active) values ($1,'sandbox',$2,$3,true) returning id`, [`ISO 0506 ${marca()}`, fin, emp])).id;
  hoje = (await um<{ d: string }>(`select (now() at time zone 'America/Sao_Paulo')::date::text d`)).d;
});

describe("0506 — mês fechado trava só o que acontece dentro dele", () => {
  let antigo: { id: string; inst: string; numero: string };

  test("prepara: título de novembro e novembro fechado para a empresa", async () => {
    const p = await pessoa("ISO 0506 Antiga");
    const t = await rpc<string>(financeiro, "fin_title_create", { _payload: {
      direction: "receivable", party_id: p, descricao: "ISO 0506 título de novembro", valor_cents: 30000,
      emissao: "2026-11-05", competencia: "2026-11-05", business_entity_id: emp, status: "ativo",
      parcelas: [{ vencimento: "2026-12-20", valor_cents: 30000 }] } });
    expect(t.erro).toBeNull();
    const i = await um<{ id: string }>(`select id from public.financial_installments where title_id=$1`, [t.dados]);
    antigo = { id: t.dados, inst: i.id, numero: (await lerTitulo(t.dados)).numero };
    expect((await rpc(master, "fin_periodo_fechar", { _mes: "2026-11-01", _ent: emp, _motivo: "Fechamento de novembro" })).erro).toBeNull();
  });

  test("Criar dívida no Lardan (caso Lidia): fatura emitida em 27/11 nasce no mês aberto, vence em 01/01/2027 e guarda a emissão original", async () => {
    const p = await pessoa();
    const c = await cobranca(p, 42020, "2026-11-27", "2027-01-01");
    const r = await rpc<{ title_id: string; installment_id: string }>(financeiro, "asaas_cobranca_titulo_criar", { _charge: c, _motivo: "recebeu parte por Pix no banco", _confirmo_divida_nova: false });
    expect(r.erro).toBeNull();
    const t = await lerTitulo(r.dados.title_id);
    expect(t.emissao).toBe(hoje);
    expect(t.competencia).toBe(hoje);
    expect(t.vencimento).toBe("2027-01-01");
    expect(t.observacao).toContain("Emissão original 27/11/2026, criada em mês aberto porque 11/2026 estava fechado.");
    const ev = (await adm.unsafe(`select motivo, payload->>'emissao_original' orig from public.financial_title_events where title_id=$1 and evento='emissao_mes_aberto'`, [r.dados.title_id])) as { motivo: string; orig: string }[];
    expect(ev.length).toBe(1);
    expect(ev[0]!.orig).toBe("2026-11-27");
    // abate o Pix de R$ 66,00 na data em que entrou: sobra R$ 354,20
    const b = await rpc(financeiro, "fin_settlement_create_ajustes", { _payload: { direction: "receivable", financial_account_id: banco, data: "2026-12-07", valor_cents: 6600,
      idempotency_key: `iso-0506-${marca()}`, alocacoes: [{ installment_id: r.dados.installment_id, valor_cents: 6600 }] } });
    expect(b.erro).toBeNull();
    expect(await saldo(r.dados.installment_id)).toBe(35420);
  });

  test("Pago por outra forma (caso Juliana): fatura de novembro, Pix em dezembro — a baixa vale pela data do pagamento", async () => {
    const p = await pessoa();
    const c = await cobranca(p, 20000, "2026-11-27", "2026-11-30", "OVERDUE");
    const r = await rpc<{ title_id: string; installment_id: string; saldo_restante_cents: number; criou_titulo: boolean }>(financeiro, "asaas_pago_outra_forma", {
      _charge: c, _conta: banco, _data: "2026-12-09", _valor: 20000, _forma: "pix", _comprovante: null, _obs: "Pix no Santander" });
    expect(r.erro).toBeNull();
    expect(r.dados).toMatchObject({ criou_titulo: true, saldo_restante_cents: 0 });
    const t = await lerTitulo(r.dados.title_id);
    expect(t.emissao).toBe(hoje);
    expect(t.vencimento).toBe("2026-11-30");
    expect(t.observacao).toContain("criada em mês aberto porque 11/2026 estava fechado");
    const s = await um<{ data: string }>(`select data::text from public.financial_settlements where id=(select settlement_id from public.asaas_baixas_outra_forma where charge_id=$1)`, [c]);
    expect(s.data).toBe("2026-12-09");
  });

  test("mês aberto não muda nada: fatura de dezembro mantém a emissão dela e não ganha aviso", async () => {
    const p = await pessoa();
    const c = await cobranca(p, 15000, "2026-12-04", "2026-12-20");
    const r = await rpc<{ title_id: string }>(financeiro, "asaas_cobranca_titulo_criar", { _charge: c, _motivo: "fatura lançada no Asaas", _confirmo_divida_nova: false });
    expect(r.erro).toBeNull();
    const t = await lerTitulo(r.dados.title_id);
    expect(t.emissao).toBe("2026-12-04");
    expect(t.observacao).not.toContain("Emissão original");
    const ev = await um<{ n: number }>(`select count(*)::int n from public.financial_title_events where title_id=$1 and evento='emissao_mes_aberto'`, [r.dados.title_id]);
    expect(ev.n).toBe(0);
  });

  test("título de mês fechado: recebe baixa em mês aberto, mas cancelar é bloqueado dizendo o título, a data e o que foi tentado", async () => {
    const b = await rpc(financeiro, "fin_settlement_create_ajustes", { _payload: { direction: "receivable", financial_account_id: banco, data: "2026-12-09", valor_cents: 10000,
      idempotency_key: `iso-0506-${marca()}`, alocacoes: [{ installment_id: antigo.inst, valor_cents: 10000 }] } });
    expect(b.erro).toBeNull();
    expect(await saldo(antigo.inst)).toBe(20000);
    let erro = "";
    try { await adm.unsafe(`update public.financial_titles set status='cancelado' where id=$1`, [antigo.id]); } catch (e) { erro = (e as Error).message; }
    expect(erro).toContain("Período fechado");
    expect(erro).toContain(`título ${antigo.numero}`);
    expect(erro).toContain("ISO 0506 Antiga");
    expect(erro).toContain("competência em 05/11/2026");
    expect(erro).toContain("cancelamento");
  });

  test("lançar título novo dentro do mês fechado é recusado dizendo qual data travou", async () => {
    const p = await pessoa();
    const t = await rpc<string>(financeiro, "fin_title_create", { _payload: {
      direction: "receivable", party_id: p, descricao: "ISO 0506 lançamento atrasado", valor_cents: 5000,
      emissao: "2026-11-20", competencia: "2026-11-20", business_entity_id: emp, status: "ativo",
      parcelas: [{ vencimento: "2026-12-20", valor_cents: 5000 }] } });
    expect(t.erro).toContain("Período fechado: 11/2026 não aceita novos lançamentos");
    expect(t.erro).toContain("competência (20/11/2026)");
    expect(t.erro).toContain("ISO 0506 lançamento atrasado");
  });

  test("baixa com data dentro de mês fechado é recusada dizendo que travou a data do pagamento", async () => {
    expect((await rpc(master, "fin_periodo_fechar", { _mes: "2019-03-01", _ent: null, _motivo: "Fechamento antigo de teste" })).erro).toBeNull();
    try {
      const b = await rpc(financeiro, "fin_settlement_create_ajustes", { _payload: { direction: "receivable", financial_account_id: banco, data: "2019-03-10", valor_cents: 1000,
        idempotency_key: `iso-0506-${marca()}`, alocacoes: [{ installment_id: antigo.inst, valor_cents: 1000 }] } });
      expect(b.erro).toContain("Período fechado");
      expect(b.erro).toContain("data do pagamento (10/03/2019)");
      expect(await saldo(antigo.inst)).toBe(20000);
    } finally {
      await rpc(master, "fin_periodo_reabrir", { _mes: "2019-03-01", _ent: null, _motivo: "Fim do teste isolado 0506" });
    }
  });
});
