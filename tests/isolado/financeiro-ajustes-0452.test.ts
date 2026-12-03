/**
 * 0452–0454 — Ajustes do financeiro pedidos pelo Daniel (03/12/2026). Banco ISOLADO, dados sintéticos.
 *  - Controle geral da Cobrança e carteira vencida sem maletas perdidas (informadas à parte);
 *  - Relatório 13a só com quem tem excesso, mostrando o que ainda não tem título no Cloud;
 *  - Fatura apagada no Asaas e nunca paga cancela só o título nascido dela;
 *  - Conta pode dizer a atividade do fluxo de caixa; natureza "resultado" aceita título a receber.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, ler, rpc, type Conta } from "./base";

function presente<T>(value: T | undefined): T { if (value === undefined) throw new Error("Resultado esperado ausente"); return value; }
const um = async <T>(sql: string, p: unknown[] = []) => presente(((await adm.unsafe(sql, p)) as T[])[0]);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const dia = (n: number) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
let master: Conta, mista: Conta, soPerdida: Conta, semTitulo: Conta, coberta: Conta, apagada: Conta;
let conta = "";

const titulo = async (c: Conta, valor: number, venc: string, sistema: string | null, externo: string | null = null) => {
  const t = await um<{ id: string }>(`insert into public.financial_titles (direction, party_id, descricao, valor_cents, status, emissao, sistema_origem, id_externo)
                                      values ('receivable',$1,$2,$3,'ativo',$4,$5,$6) returning id`, [c.partyId, `AJ ${marca}`, valor, venc, sistema, externo]);
  const i = await um<{ id: string }>(`insert into public.financial_installments (title_id, numero, vencimento, valor_cents) values ($1,1,$2,$3) returning id`, [t.id, venc, valor]);
  return { title: t.id, inst: i.id };
};
const cobranca = (c: Conta, ext: string, valor: number) =>
  adm.unsafe(`insert into public.asaas_charges (account_id, external_id, customer_external_id, value_cents, due_date, billing_type, external_status, party_id)
              values ($1,$2,'cus_aj',$3,$4,'BOLETO','PENDING',$5)`, [conta, ext, valor, dia(10), c.partyId]);

beforeAll(async () => {
  master = await criarConta({ nome: `aj-master-${marca}`, papeis: ["master"], comParty: true });
  for (const n of ["mista", "soPerdida", "semTitulo", "coberta", "apagada"] as const) {
    const c = await criarConta({ nome: `aj-${n}-${marca}`, papeis: ["consultora"], comParty: true });
    if (n === "mista") mista = c; else if (n === "soPerdida") soPerdida = c; else if (n === "semTitulo") semTitulo = c; else if (n === "coberta") coberta = c; else apagada = c;
  }
  conta = (await um<{ id: string }>(`insert into public.asaas_accounts (label, environment, state, opening_balance_strategy, external_account_id, is_active, modo_execucao, ambiente_provedor, secret_ref, config_status)
     values ($1,'producao','producao_conectada','ignorar_anteriores',$2,true,'conectado','producao','ASAAS_PRODUCAO_AJ','producao_configurada') returning id`, [`AJ ${marca}`, `acc_aj_${marca}`])).id;
});

describe("0452–0454 ajustes do financeiro", () => {
  test("Cobrança geral e carteira vencida não somam maletas perdidas; o valor aparece à parte", async () => {
    type Cart = { vencido_cents: number; maletas_perdidas_cents: number };
    const antes = await rpc<Cart>(master, "painel_carteira_vencida", {});
    expect(antes.erro).toBeNull();
    await titulo(mista, 500000, dia(-90), "maleta_perdida");
    await titulo(mista, 12300, dia(-40), null);
    await titulo(soPerdida, 300000, dia(-60), "maleta_perdida");
    const depois = await rpc<Cart>(master, "painel_carteira_vencida", {});
    expect(Number(depois.dados.vencido_cents) - Number(antes.dados.vencido_cents)).toBe(12300);
    expect(Number(depois.dados.maletas_perdidas_cents) - Number(antes.dados.maletas_perdidas_cents)).toBe(800000);
    const l = await ler<{ party_id: string; vencido_cents: string }>(master, `select party_id, vencido_cents from public.cob_carteira2() where party_id = any($1::uuid[])`, [[mista.partyId, soPerdida.partyId]]);
    expect(l.linhas.length).toBe(1);                                   // quem só deve maleta perdida sai do controle geral
    expect(Number(presente(l.linhas[0]).vencido_cents)).toBe(12300);
    // …e continua cobrável na ficha dela (parcelas em aberto completas)
    const ab = await um<{ s: string }>(`select coalesce(sum(saldo_cents),0) s from public.cob_parcelas_abertas() where party_id=$1`, [soPerdida.partyId]);
    expect(Number(ab.s)).toBe(300000);
  }, 60000);

  test("13a: só quem tem excesso; mostra a fatura do Asaas que ainda não tem título no Cloud", async () => {
    await cobranca(semTitulo, `pay_aj_${marca}_1`, 30000);              // fatura sem título e sem dívida no Cloud
    await titulo(coberta, 50000, dia(20), null);
    await cobranca(coberta, `pay_aj_${marca}_2`, 10000);         // duas cobranças, soma 200,00 ≤ dívida 500,00
    await cobranca(coberta, `pay_aj_${marca}_3`, 10000);
    type S = { party_id: string; excesso_cents: number; sem_titulo_cents: number; cobrancas: number };
    const r = await rpc<{ asaas_suspeitas: S[] }>(master, "rel_cobranca", { _de: dia(-10), _ate: dia(0) });
    expect(r.erro).toBeNull();
    const a = presente(r.dados.asaas_suspeitas.find((x) => x.party_id === semTitulo.partyId));
    expect(Number(a.excesso_cents)).toBe(30000);
    expect(Number(a.sem_titulo_cents)).toBe(30000);
    expect(r.dados.asaas_suspeitas.some((x) => x.party_id === coberta.partyId)).toBe(false);
    expect(r.dados.asaas_suspeitas.every((x) => Number(x.excesso_cents) > 0)).toBe(true);
  }, 60000);

  test("fatura apagada no Asaas e nunca paga cancela só o título nascido dela", async () => {
    const nascido = await titulo(apagada, 18156, dia(-28), "asaas", `asaas:pay_aj_${marca}_del`);
    const outro = await titulo(apagada, 40000, dia(-28), null);
    await cobranca(apagada, `pay_aj_${marca}_del`, 18156);
    await cobranca(apagada, `pay_aj_${marca}_out`, 40000);
    const apagar = (ids: string[]) => adm.begin(async (tx) => {          // como a rotina de aviso do Asaas faz
      await tx.unsafe(`select set_config('lardann.asaas_link','on',true)`);
      await tx.unsafe(`update public.asaas_charges set external_status='DELETED', updated_at=now() where external_id = any($1::text[])`, [ids]);
    });
    await apagar([`pay_aj_${marca}_del`, `pay_aj_${marca}_out`]);
    const a = await um<{ status: string; cancel_reason: string; ev: string }>(
      `select t.status::text, t.cancel_reason, (select count(*) from public.financial_title_events e where e.title_id=t.id and e.evento='cancelado')::text ev from public.financial_titles t where t.id=$1`, [nascido.title]);
    expect(a.status).toBe("cancelado");
    expect(a.cancel_reason).toContain("apagada no Asaas e nunca paga");
    expect(a.ev).toBe("1");
    const b = await um<{ status: string }>(`select status::text from public.financial_titles where id=$1`, [outro.title]);
    expect(b.status).toBe("ativo");                                     // dívida de outra origem continua como decisão
    // repetir o aviso não cria segundo evento
    await apagar([`pay_aj_${marca}_del`]);
    const c = await um<{ n: string }>(`select count(*)::text n from public.financial_title_events where title_id=$1 and evento='cancelado'`, [nascido.title]);
    expect(c.n).toBe("1");
    // ninguém logado chama a rotina direto
    const direto = await rpc(master, "asaas_titulo_fatura_apagada_cancelar", { _charge: conta });
    expect(direto.erro).not.toBeNull();
  }, 60000);

  test("conta fora do resultado aceita título a receber e diz a atividade do fluxo de caixa", async () => {
    const ch = await um<{ id: string }>(`insert into public.chart_of_accounts (codigo, nome, natureza, dfc_atividade) values ($1,'Empréstimo teste','resultado','financiamento') returning id`, [`AJ-${marca}`]);
    const ok = await ler(master, `select public.fin_validar_classificacao('receivable'::public.fin_direction, null, $1, null, null, null)`, [ch.id]);
    expect(ok.erro).toBeNull();
    let recusou = false;
    try { await adm.unsafe(`update public.chart_of_accounts set dfc_atividade='qualquer' where id=$1`, [ch.id]); } catch { recusou = true; }
    expect(recusou).toBe(true);
  }, 60000);
});
