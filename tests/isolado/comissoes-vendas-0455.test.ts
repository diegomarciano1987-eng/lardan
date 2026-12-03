/**
 * 0455 — Central de Comissões (Comissões · Acertos · Vendas) e Contabilidade. Banco ISOLADO, dados sintéticos.
 *  - todo acerto é uma venda: MAL-xxxxx → VEN-xxxxx; vendido, comissão, líquido, app Asaas, valor fiscal (1/3 do varejo);
 *  - acertos: dinheiro, cheque (custódia → compensado pela conciliação), Pix Asaas; quem bipou, fechou e recebeu;
 *  - comissões: paga (acerto quitado) × a liberar; contabilidade: notas com o código da venda e o pacote do contador.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

function exigir<T>(v: T | null | undefined): T { if (v == null) throw new Error("Dado obrigatório ausente no teste"); return v; }
const um = async <T>(sql: string, p: unknown[] = []) => exigir(((await adm.unsafe(sql, p)) as T[])[0]);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const dia = (n: number) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const DE = dia(-2), ATE = dia(1);
let master: Conta, rep: Conta, gra: Conta, bal: Conta;
let deposito = "", praca = "", remessa = "", m1 = "", m2 = "", mb = "", vA = "", vB = "", banco = "", contaAsaas = "";
let instGra = "", instBal = "", numRemessa = 0;

async function entregarEAceitar(c: Conta, id: string, itens: [string, number][]) {
  for (const [v, q] of itens) { const r = await rpc(master, "kit_item_upsert", { _cycle: id, _variant: v, _qty: q }); if (r.erro) throw new Error(r.erro); }
  for (const f of ["kit_conferir", "kit_expedir"]) {
    const r = await rpc(master, f, f === "kit_conferir" ? { _cycle: id, _note: null } : { _cycle: id, _payload: { rota: "direta" } });
    if (r.erro) throw new Error(`${f}: ${r.erro}`);
  }
  const t = (await um<{ id: string }>(`select id from public.kit_transfers where cycle_id=$1 order by seq limit 1`, [id])).id;
  const t1 = await rpc(c, "kit_transfer_confirm", { _transfer: t, _payload: {} }); if (t1.erro) throw new Error(t1.erro);
  const a = await rpc(c, "kit_aceitar", { _cycle: id, _idempotency_key: `ac-${id}`, _itens: itens.map(([v, q]) => ({ variant_id: v, qty_accepted: q, qty_divergent: 0 })) });
  if (a.erro) throw new Error(a.erro);
}
const maleta = async (cycle: string) => (await um<{ code: string }>(`select k.code from public.kit_cycles c join public.kits k on k.id=c.kit_id where c.id=$1`, [cycle])).code;

type Venda = { venda: string; maleta: string; fonte: string; vendido_cents: number; comissao_cents: number; liquido_cents: number; valor_fiscal_cents: number;
  saldo_cents: number; pre_baixa_id: string; nf: { numero: string; status: string } | null; consultora: string };
type Acerto = { vendas: string; consultora: string; vendido_cents: number; comissao_cents: number; dinheiro_cents: number; cheque_compensado_cents: number;
  cheque_custodia_cents: number; pix_cents: number; saldo_cents: number; situacao: string; bipado_por: string | null; fechado_por: string | null; recebido_por: string | null; origem: string };

beforeAll(async () => {
  master = await criarConta({ nome: `cv-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `cv-rep-${marca}`, papeis: ["representante"], comParty: true });
  gra = await criarConta({ nome: `cv-gra-${marca}`, papeis: ["consultora"], comParty: true });
  bal = await criarConta({ nome: `cv-bal-${marca}`, papeis: ["consultora"], comParty: true });
  deposito = await criarDeposito(`cv-${marca}`);
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça CV ${marca}`])).linhas.at(0)?.id ?? "";
  for (const c of [gra, bal]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`,
      [c.partyId, praca, c === gra ? rep.partyId : null]);
  }
  vA = await criarVariante(`cv-a-${marca}`, 10000);   // R$ 100 → fiscal R$ 33,33
  vB = await criarVariante(`cv-b-${marca}`, 5000);    // R$ 50  → fiscal R$ 16,67
  for (const v of [vA, vB]) await porEstoque(v, deposito, 50);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`CV ${marca}`])).id;
  banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`CV Banco ${marca}`])).id;
  const empresa = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`CV Emp ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, empresa, fin]);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%'),(30000,25,'25%')`);
  contaAsaas = (await um<{ id: string }>(`insert into public.asaas_accounts (label, environment, state, owner_entity_id, opening_balance_strategy, external_account_id, financial_account_id)
     values ($1,'sandbox','simulada',$2,'ignorar_anteriores',$3,$4) returning id`, [`CV ${marca}`, empresa, `acc_cv_${marca}`, fin])).id;

  const rr = await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: dia(7) });
  remessa = rr.dados.id;
  numRemessa = (await um<{ n: number }>(`select numero n from public.remessas where id=$1`, [remessa])).n;
  m1 = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: gra.partyId })).dados.cycle_id;
  m2 = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_segunda_maleta", { _remessa: remessa, _consultora: gra.partyId, _motivo: "Duas maletas" })).dados.cycle_id;
  mb = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: bal.partyId })).dados.cycle_id;
  await entregarEAceitar(gra, m1, [[vA, 3]]);
  await entregarEAceitar(gra, m2, [[vB, 4]]);
  await entregarEAceitar(bal, mb, [[vA, 2]]);
  // Graziela (grupo, pelo representante): voltaram 1 A e 2 B → vendeu 2×100 + 2×50 = 300 → 25% = 75 → paga 225
  const d1 = await rpc(rep, "acerto_devolucao", { _cycle: m1, _leituras: [{ variant_id: vA, qtd: 1 }, { variant_id: vB, qtd: 2 }] });
  if (d1.erro) throw new Error(d1.erro);
  const f1 = await rpc<{ installment_id: string }>(rep, "acerto_fechar", { _cycle: m1 });
  if (f1.erro) throw new Error(f1.erro);
  instGra = f1.dados.installment_id;
  // Balcão (equipe): voltou 1 A → vendeu 100 → 20% = 20 → paga 80
  const d2 = await rpc(master, "acerto_devolucao", { _cycle: mb, _leituras: [{ variant_id: vA, qtd: 1 }] });
  if (d2.erro) throw new Error(d2.erro);
  const f2 = await rpc<{ installment_id: string }>(master, "acerto_fechar", { _cycle: mb, _conferir: true });
  if (f2.erro) throw new Error(f2.erro);
  instBal = f2.dados.installment_id;
  // pagamentos da Graziela: R$ 70 dinheiro (representante), R$ 100 cheque (depositado e conciliado), R$ 55 Pix Asaas
  const din = await rpc(rep, "acerto_dinheiro_receber", { _installment: instGra, _valor_cents: 7000, _chave: crypto.randomUUID(), _obs: null });
  if (din.erro) throw new Error(din.erro);
  const chq = await rpc<string>(rep, "acerto_cheque_registrar", { _installment: instGra, _payload: { numero: `CV${marca}`, emitente_nome: "Fulana", valor_cents: 10000, bom_para: dia(1) } });
  if (chq.erro) throw new Error(chq.erro);
  expect((await rpc(master, "fin_cheque_mudar", { _id: chq.dados, _para: "depositado", _payload: { account_id: banco } })).erro).toBeNull();
  expect((await rpc(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: banco, data: hoje, valor_cents: 10000,
    referencia: "LIBERAÇÃO DE DEPÓSITO BLOQUEADO", idempotency_key: `cv-chq-${marca}`, alocacoes: [{ installment_id: instGra, valor_cents: 10000 }] } })).erro).toBeNull();
  // cobrança Pix do acerto (simula o vínculo da rotina oficial)
  await adm.begin(async (tx) => {
    await tx.unsafe(`select set_config('lardann.asaas_link','on',true)`);
    await tx.unsafe(`insert into public.asaas_charges (account_id, external_id, customer_external_id, value_cents, due_date, billing_type, external_status, installment_id, title_id, party_id)
                     values ($1,$2,'cus_cv',5500,$3,'PIX','RECEIVED',$4,(select title_id from public.financial_installments where id=$4),$5)`, [contaAsaas, `pay_cv_${marca}`, hoje, instGra, gra.partyId]);
  });
  expect((await rpc(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: fin, data: hoje, valor_cents: 5500,
    idempotency_key: `asaas:baixa:${contaAsaas}:pay_cv_${marca}`, alocacoes: [{ installment_id: instGra, valor_cents: 5500 }] } })).erro).toBeNull();
}, 120000);

describe("0455 — Vendas, Acertos, Comissões e Contabilidade", () => {
  test("vendas: cada maleta acertada é uma VEN com o número da maleta; valor fiscal = 1/3 do varejo", async () => {
    const r = await rpc<{ linhas: Venda[]; totais: { vendas: number; sem_nf: number } }>(master, "vendas_lista", { _de: DE, _ate: ATE, _remessa: numRemessa, _busca: null, _fonte: "cloud", _situacao: null });
    expect(r.erro).toBeNull();
    const cod1 = await maleta(m1), cod2 = await maleta(m2), codb = await maleta(mb);
    const v1 = r.dados.linhas.find((x) => x.maleta === cod1)!, v2 = r.dados.linhas.find((x) => x.maleta === cod2)!, vb = r.dados.linhas.find((x) => x.maleta === codb)!;
    expect(v1.venda).toBe(cod1.replace("MAL-", "VEN-"));
    expect(vb.venda).toBe(codb.replace("MAL-", "VEN-"));
    expect([Number(v1.vendido_cents), Number(v2.vendido_cents), Number(vb.vendido_cents)]).toEqual([20000, 10000, 10000]);
    expect(Number(v1.comissao_cents) + Number(v2.comissao_cents)).toBe(7500);              // 25% pela remessa inteira
    expect(Number(vb.comissao_cents)).toBe(2000);
    expect(Number(vb.liquido_cents)).toBe(8000);
    expect(Number(v1.valor_fiscal_cents)).toBe(6666);                                       // 2 × R$ 33,33
    expect(Number(v2.valor_fiscal_cents)).toBe(3334);                                       // 2 × R$ 16,67
    expect(Number(r.dados.totais.vendas)).toBe(3);
    expect(Number(r.dados.totais.sem_nf)).toBe(3);
    // cockpit da consultora: o fechamento Lardan traz o código da venda
    const ck = await rpc<{ fechamentos: { origem: string; id: string; venda?: string | null }[] }>(master, "consultora_notas_e_fechamentos", { _party: gra.partyId });
    expect(ck.erro).toBeNull();
    expect(ck.dados.fechamentos.find((x) => x.origem === "lardan" && x.id === m1)?.venda).toBe(v1.venda);
    // busca pelo código da venda
    const b = await rpc<{ linhas: Venda[] }>(master, "vendas_lista", { _de: DE, _ate: ATE, _remessa: null, _busca: vb.venda, _fonte: "todas", _situacao: null });
    expect(b.dados.linhas.map((x) => x.venda)).toEqual([vb.venda]);
    const d = await rpc<{ itens: { qtd: number; fiscal_unit_cents: number }[]; recebimentos: { forma: string; valor_cents: number }[] }>(master, "venda_detalhe", { _pre_baixa: vb.pre_baixa_id });
    expect(d.erro).toBeNull();
    expect(d.dados.itens).toEqual([expect.objectContaining({ qtd: 1, fiscal_unit_cents: 3333 })]);
  }, 60000);

  test("acertos: um item para as duas maletas; dinheiro, cheque compensado e Pix separados; quem bipou, fechou e recebeu", async () => {
    const r = await rpc<{ linhas: Acerto[]; totais: Record<string, number> }>(master, "acertos_resultado", { _de: DE, _ate: ATE, _remessa: numRemessa, _busca: null });
    expect(r.erro).toBeNull();
    expect(r.dados.linhas.length).toBe(2);
    const g = r.dados.linhas.find((x) => x.consultora.includes(`cv-gra-${marca}`))!;
    expect(g.vendas).toContain(" + ");
    expect(g).toMatchObject({ situacao: "quitado", origem: "campo" });
    expect([g.vendido_cents, g.comissao_cents, g.dinheiro_cents, g.cheque_compensado_cents, g.pix_cents, g.saldo_cents].map(Number)).toEqual([30000, 7500, 7000, 10000, 5500, 0]);
    expect(g.bipado_por).toContain(`cv-rep-${marca}`);
    expect(g.recebido_por).toContain(`cv-rep-${marca}`);
    const b = r.dados.linhas.find((x) => x.consultora.includes(`cv-bal-${marca}`))!;
    expect(b).toMatchObject({ situacao: "em_aberto", origem: "balcao" });
    expect(Number(b.saldo_cents)).toBe(8000);
    expect(b.fechado_por).toContain(`cv-master-${marca}`);
    expect(Number(r.dados.totais.dinheiro_cents)).toBe(7000);
    // busca pelo nome
    const s = await rpc<{ linhas: Acerto[] }>(master, "acertos_resultado", { _de: DE, _ate: ATE, _remessa: null, _busca: `cv-bal-${marca}` });
    expect(s.dados.linhas.length).toBe(1);
  }, 60000);

  test("comissões (0466): a comissão retida no acerto já conta como paga; a pagar = conta a pagar em aberto", async () => {
    const r = await rpc<{ linhas: { consultora: string; comissao_cents: number; comissao_paga_cents: number; comissao_a_liberar_cents: number; pct_medio: number }[];
      totais: { comissao_cents: number } }>(master, "comissoes_consultoras", { _de: DE, _ate: ATE, _remessa: numRemessa, _busca: null });
    expect(r.erro).toBeNull();
    const g = r.dados.linhas.find((x) => x.consultora.includes(`cv-gra-${marca}`))!;
    const b = r.dados.linhas.find((x) => x.consultora.includes(`cv-bal-${marca}`))!;
    expect([g.comissao_cents, g.comissao_paga_cents, g.comissao_a_liberar_cents].map(Number)).toEqual([7500, 7500, 0]);
    expect([b.comissao_cents, b.comissao_paga_cents, b.comissao_a_liberar_cents].map(Number)).toEqual([2000, 2000, 0]);   // ela reteve no acerto
    expect(Number(g.pct_medio)).toBe(25);
    expect(Number(r.dados.totais.comissao_cents)).toBe(9500);
  }, 60000);

  test("contabilidade: nota de venda autorizada aparece com o código da venda e entra nos totais; pacote do contador", async () => {
    await adm.unsafe(`insert into public.fiscal_focus_envios (ref, ambiente, operacao, teste, party_id, payload, status, numero, serie, chave_nfe, cycle_id, caminho_xml)
                      values ($1,'producao','venda',false,$2,($3::text)::jsonb,'autorizado',$4,3,$5,$6,'/arquivos/x.xml')`,
      [`cv${marca}`, bal.partyId, JSON.stringify({ items: [{ cfop: "5114", quantidade_comercial: 1, valor_bruto: 33.33 }] }), Math.floor(Math.random() * 1e6), ("4126" + String(Date.now()) + String(Math.floor(Math.random() * 1e9))).padEnd(44, "7").slice(0, 44), mb]);
    const r = await rpc<{ linhas: { venda: string; valor_cents: number; tem_xml: boolean; operacao: string }[]; totais: { por_operacao: { operacao: string; valor_cents: number }[] } }>(
      master, "contab_notas", { _de: DE, _ate: ATE, _operacao: "venda", _busca: `cv-bal-${marca}`, _fonte: "cloud" });
    expect(r.erro).toBeNull();
    expect(r.dados.linhas.length).toBe(1);
    expect(r.dados.linhas[0]).toMatchObject({ venda: (await maleta(mb)).replace("MAL-", "VEN-"), tem_xml: true, operacao: "venda" });
    expect(Number(r.dados.linhas[0]!.valor_cents)).toBe(3333);
    const v = await rpc<{ linhas: Venda[] }>(master, "vendas_lista", { _de: DE, _ate: ATE, _remessa: numRemessa, _busca: `cv-bal-${marca}`, _fonte: "cloud", _situacao: null });
    expect(v.dados.linhas[0]!.nf).toMatchObject({ status: "autorizado" });
    const m = await rpc<{ tipo: string; valor_cents: number; titulo: string }[]>(master, "contab_movimentos", { _de: DE, _ate: ATE });
    expect(m.erro).toBeNull();
    expect(m.dados.filter((x) => x.tipo === "recebimento").length).toBeGreaterThanOrEqual(3);
  }, 60000);

  test("SmallData (0462): a nota de venda é a do tipo V; autorizada/cancelada entram certo na Contabilidade", async () => {
    const rem = 700000 + Math.floor(Math.random() * 90000), cod = 800000 + Math.floor(Math.random() * 90000), nf = 9000000 + Math.floor(Math.random() * 900000);
    await adm.unsafe(`insert into public.legado_remessas (numero, status, emissao) values ($1,'fechada','2020-02-01')`, [rem]);
    await adm.unsafe(`insert into public.legado_consultoras (codcli, nome) values ($1,$2)`, [cod, `SD ${marca}`]);
    await adm.unsafe(`insert into public.legado_maletas (remessa, codcli, kit, emissao, fechamento, pecas_enviadas, pecas_devolvidas, valor_enviado_cents, valor_devolvido_cents, nf_venda)
                      values ($1,$2,1,'2020-02-01','2020-03-10',60,40,600000,400000,'1301')`, [rem, cod]);
    // formato real do histórico: movimento em "tipo", situação no feminino, operacao = entrada/saida
    await adm.unsafe(`insert into public.legado_notas (nf_id, numero, serie, emitida_em, natureza, tipo, codcli, remessa, kit, valor_cents, pecas, cfop, situacao, operacao) values
      ($1,1001,1,'2020-02-01 10:00','Remessa em consignação','R',$2,$3,1,600000,60,'5917','autorizada','saida'),
      ($1+1,1201,1,'2020-03-10 09:00','Devolução de consignação','D',$2,$3,1,400000,40,'1918','autorizada','entrada'),
      ($1+2,1301,1,'2020-03-10 09:05','Venda','V',$2,$3,1,66667,20,'5114','autorizada','saida'),
      ($1+3,1302,1,'2020-03-10 09:01','Venda','V',$2,$3,1,99999,20,'5114','cancelada','saida'),
      ($1+4,1401,1,'2020-03-11 09:00','Remessa em consignação',null,$2,$3,null,50000,5,'6917','autorizada','saida')`, [nf, cod, rem]);
    const v = await rpc<{ linhas: Venda[]; totais: { smalldata: number; valor_fiscal_cents: number } }>(
      master, "vendas_lista", { _de: "2020-03-01", _ate: "2020-03-31", _remessa: rem, _busca: null, _fonte: "smalldata", _situacao: null });
    expect(v.erro).toBeNull();
    expect(v.dados.linhas).toHaveLength(1);
    expect(v.dados.linhas[0]).toMatchObject({ fonte: "smalldata", venda: `SD-${rem}-${cod}-1`, valor_fiscal_cents: 66667 });   // cancelada não soma
    expect(v.dados.linhas[0]?.nf).toMatchObject({ numero: 1301, status: "autorizado" });
    const c = await rpc<{ linhas: { numero: string; operacao: string; status: string }[];
      totais: { notas: number; autorizadas: number; canceladas: number; com_problema: number; por_operacao: { operacao: string; notas: number; valor_cents: number }[] } }>(
      master, "contab_notas", { _de: "2020-02-01", _ate: "2020-03-31", _operacao: null, _busca: String(rem), _fonte: "smalldata" });
    expect(c.erro).toBeNull();
    expect(c.dados.totais).toMatchObject({ notas: 5, autorizadas: 4, canceladas: 1, com_problema: 0 });
    const op = (o: string) => c.dados.totais.por_operacao.find((x) => x.operacao === o);
    expect(op("remessa")).toMatchObject({ notas: 2, valor_cents: 650000 });   // a sem tipo entra pelo CFOP 6917
    expect(op("devolucao")).toMatchObject({ notas: 1, valor_cents: 400000 });
    expect(op("venda")).toMatchObject({ notas: 1, valor_cents: 66667 });
    const sv = await rpc<{ linhas: { numero: string }[] }>(master, "contab_notas", { _de: "2020-02-01", _ate: "2020-03-31", _operacao: "venda", _busca: String(rem), _fonte: "smalldata" });
    expect(sv.dados.linhas.map((l) => l.numero).sort()).toEqual(["1301", "1302"]);
  }, 60000);

  test("só o financeiro vê", async () => {
    for (const [f, a] of [["vendas_lista", { _de: DE, _ate: ATE }], ["acertos_resultado", { _de: DE, _ate: ATE }], ["comissoes_consultoras", { _de: DE, _ate: ATE }],
                          ["contab_notas", { _de: DE, _ate: ATE }], ["contab_movimentos", { _de: DE, _ate: ATE }]] as const) {
      expect((await rpc(rep, f, a)).erro).toContain("permissão");
      expect((await rpc(gra, f, a)).erro).toContain("permissão");
    }
  }, 60000);
});
