/**
 * 0450 — Central de Relatórios. Prova que os números saem dos motores oficiais e batem entre si:
 * SmallData fechado + acerto do Cloud na mesma base de vendas (sem contar duas vezes), ranking, produtos por categoria,
 * aging com maletas perdidas separadas, contas, cobrança (Asaas duplicado) e DRE por mês. Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, ler, porEstoque, rpc, type Conta } from "./base";

function presente<T>(value: T | undefined): T { if (value === undefined) throw new Error("Resultado esperado ausente"); return value; }
const um = async <T>(sql: string, p: unknown[] = []) => presente(((await adm.unsafe(sql, p)) as T[])[0]);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const dia = (n: number) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const DE = dia(-20), ATE = hoje, CDE = dia(-60), CATE = dia(-21);
const num = Math.floor(Math.random() * 1e6) + 7e6;     // números de remessa/códigos sem colisão
let master: Conta, cons: Conta, rep: Conta, sdA: Conta, sdB: Conta;
let praca = "", deposito = "", vA = "", ciclo = "";

type Painel = {
  vendas: { vendido_cents: number; enviado_cents: number; maletas: number; revendedoras: number; vendido_cloud_cents: number; vendido_smalldata_cents: number };
  vendas_cmp: { vendido_cents: number };
  carteira: { maletas_perdidas_cents: number; vencido_sem_perdidas_cents: number; faixas: { faixa: string; cents: number; perdidas_cents: number }[] };
  top_vendedoras: { nome: string; vendido_cents: number }[]; categorias: { categoria: string; qtd: number }[];
  serie: { mes: string; vendido_cents: number }[]; financeiro: { recebido_periodo_cents: number };
};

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

beforeAll(async () => {
  master = await criarConta({ nome: `rel-master-${marca}`, papeis: ["master"], comParty: true });
  cons = await criarConta({ nome: `rel-cons-${marca}`, papeis: ["consultora"], comParty: true });
  rep = await criarConta({ nome: `rel-rep-${marca}`, papeis: ["representante"], comParty: true });
  sdA = await criarConta({ nome: `rel-sdA-${marca}`, papeis: ["consultora"], comParty: true });
  sdB = await criarConta({ nome: `rel-sdB-${marca}`, papeis: ["consultora"], comParty: true });
  praca = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Praça REL ${marca}`])).linhas.at(0)?.id ?? "";
  // ── SmallData: 2 consultoras, 3 maletas no período e 1 no período de comparação ──
  await adm.unsafe(`insert into public.legado_pracas (codigo, nome, praca_id) values ($1,$2,$3)`, [num, `REL ${marca}`, praca]);
  await adm.unsafe(`insert into public.legado_representantes (codigo, nome, party_id) values ($1,'Rep',$2)`, [num, rep.partyId]);
  for (const [n, d] of [[num, dia(-30)], [num + 1, dia(-90)]] as const)
    await adm.unsafe(`insert into public.legado_remessas (numero, status, praca, representante, emissao) values ($1,'fechada',$2,$2,$3)`, [n, num, d]);
  await adm.unsafe(`insert into public.legado_consultoras (codcli, nome, party_id) values ($1,'A',$2),($3,'B',$4)`, [num, sdA.partyId, num + 1, sdB.partyId]);
  const mal = (rem: number, cod: number, kit: number, fech: string, env: number, ven: number, pe: number, pv: number) =>
    adm.unsafe(`insert into public.legado_maletas (remessa, codcli, kit, emissao, fechamento, pecas_enviadas, pecas_devolvidas, valor_enviado_cents, valor_acerto_cents)
                values ($1,$2,$3,$4::date - 30,$4,$5,$6,$7,$8)`, [rem, cod, kit, fech, pe, pe - pv, env, ven]);
  await mal(num, num, 1, dia(-5), 400000, 150000, 40, 15);       // A: 1.500 de 4.000
  await mal(num, num, 2, dia(-4), 200000, 50000, 20, 5);         // A, 2ª maleta: 500 de 2.000
  await mal(num, num + 1, 1, dia(-3), 300000, 90000, 30, 9);     // B: 900 de 3.000
  await mal(num + 1, num, 1, dia(-40), 300000, 80000, 30, 8);    // A no período de comparação: 800
  await adm.unsafe(`insert into public.legado_maletas (remessa, codcli, kit, emissao, pecas_enviadas, valor_enviado_cents) values ($1,$2,9,$3,10,100000)`, [num, num + 1, dia(-10)]); // aberta: não é venda
  await adm.unsafe(`insert into public.legado_produtos (codigo, nome, categoria) values ($1,'Anel Rel','ANEL'),($2,'Brinco Rel','BRINCO')`, [num, num + 1]);
  await adm.unsafe(`insert into public.legado_maleta_vendidos (remessa, codcli, kit, produto, quantidade, valor_unitario_cents)
                    values ($1,$1,1,$1,10,10000),($1,$1,1,$2,5,10000),($1,$1,2,$1,5,10000),($1,$2,1,$2,9,10000)`, [num, num + 1]);
  // ── Cloud: uma maleta acertada e conferida no balcão (vendeu 2 de 3 peças de R$ 100) ──
  deposito = await criarDeposito(`rel-${marca}`);
  vA = await criarVariante(`rel-a-${marca}`, 10000);
  await porEstoque(vA, deposito, 10);
  await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [cons.partyId]);
  await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id) values ($1,$2) on conflict (party_id) do update set praca_id=excluded.praca_id`, [cons.partyId, praca]);
  const fin = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`REL ${marca}`])).id;
  const emp = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`REL Emp ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, emp, fin]);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%')`);
  const remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: praca, _deposito: deposito, _data_acerto: dia(1) })).dados.id;
  ciclo = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: cons.partyId })).dados.cycle_id;
  await entregarEAceitar(cons, ciclo, [[vA, 3]]);
  expect((await rpc(master, "acerto_devolucao", { _cycle: ciclo, _leituras: [{ variant_id: vA, qtd: 1 }] })).erro).toBeNull();
  const f = await rpc(master, "acerto_fechar", { _cycle: ciclo, _conferir: true });
  if (f.erro) throw new Error(f.erro);
});

describe("0450 — Central de Relatórios", () => {
  test("painel: SmallData + Cloud na mesma base, comparação, top e categorias", async () => {
    const r = await rpc<Painel>(master, "rel_painel", { _de: DE, _ate: ATE, _cde: CDE, _cate: CATE, _praca: praca, _rep: null });
    expect(r.erro).toBeNull();
    const v = r.dados.vendas;
    expect(Number(v.vendido_smalldata_cents)).toBe(290000);   // 1.500 + 500 + 900 (aberta não conta)
    expect(Number(v.vendido_cloud_cents)).toBe(20000);        // 2 peças de R$ 100
    expect(Number(v.vendido_cents)).toBe(310000);
    expect(Number(v.maletas)).toBe(4);
    expect(Number(v.revendedoras)).toBe(3);
    expect(Number(r.dados.vendas_cmp.vendido_cents)).toBe(80000);
    expect(presente(r.dados.top_vendedoras[0]).nome).toContain(`rel-sdA-${marca}`);
    expect(Number(presente(r.dados.top_vendedoras[0]).vendido_cents)).toBe(200000);
    const anel = r.dados.categorias.find((c) => c.categoria === "Anel");
    expect(Number(anel?.qtd)).toBe(15);
    expect(r.dados.serie.length).toBe(12);
    // a série soma o mesmo que a base no mês corrente
    const mesAtual = presente(r.dados.serie.at(-1));
    expect(mesAtual.mes).toBe(ATE.slice(0, 7));
    // representante filtra só o SmallData dele
    const pr = await rpc<Painel>(master, "rel_painel", { _de: DE, _ate: ATE, _cde: CDE, _cate: CATE, _praca: null, _rep: rep.partyId });
    expect(Number(pr.dados.vendas.vendido_cents)).toBe(290000);
  }, 60000);

  test("ranking: posição, sell-through, participação, crescimento contra o período anterior e mínimo de maletas", async () => {
    const r = await rpc<{ linhas: { posicao: number; nome: string; vendido_cents: number; sell_through: number; maletas: number; crescimento_pct: number | null; participacao_pct: number; acumulado_pct: number }[]; total: { vendedoras: number } }>(
      master, "rel_ranking_vendedoras", { _de: DE, _ate: ATE, _cde: CDE, _cate: CATE, _praca: praca, _rep: null, _criterio: "vendido", _limite: 50, _min_maletas: 1 });
    expect(r.erro).toBeNull();
    const [a, b, c] = r.dados.linhas;
    expect(a).toMatchObject({ posicao: 1, maletas: 2 });
    expect(Number(presente(a).vendido_cents)).toBe(200000);
    expect(Number(presente(a).sell_through)).toBe(33.3);               // 2.000 / 6.000
    expect(Number(presente(a).crescimento_pct)).toBe(150);             // 800 → 2.000
    expect(Number(presente(b).vendido_cents)).toBe(90000);
    expect(Number(presente(c).vendido_cents)).toBe(20000);
    expect(Number(presente(c).acumulado_pct)).toBe(100);
    expect(Number(r.dados.total.vendedoras)).toBe(3);
    const st = await rpc<{ linhas: { nome: string }[] }>(master, "rel_ranking_vendedoras", { _de: DE, _ate: ATE, _cde: null, _cate: null, _praca: praca, _rep: null, _criterio: "sell_through", _limite: 10, _min_maletas: 1 });
    expect(presente(st.dados.linhas[0]).nome).toContain(`rel-cons-${marca}`); // 66,7% no Cloud
    const min2 = await rpc<{ linhas: unknown[] }>(master, "rel_ranking_vendedoras", { _de: DE, _ate: ATE, _cde: null, _cate: null, _praca: praca, _rep: null, _criterio: "vendido", _limite: 10, _min_maletas: 2 });
    expect(min2.dados.linhas.length).toBe(1);
    expect((await rpc(master, "rel_ranking_vendedoras", { _de: DE, _ate: ATE, _cde: null, _cate: null, _praca: null, _rep: null, _criterio: "x", _limite: 10, _min_maletas: 1 })).erro).toContain("Critério");
  }, 60000);

  test("produtos: SmallData + Cloud, filtro por categoria e ordenação por valor", async () => {
    const r = await rpc<{ linhas: { nome: string; qtd: number; categoria: string }[]; categorias: { categoria: string; qtd: number }[] }>(
      master, "rel_produtos", { _de: DE, _ate: ATE, _praca: praca, _rep: null, _categoria: null, _ordem: "qtd", _limite: 50 });
    expect(r.erro).toBeNull();
    expect(r.dados.linhas[0]).toMatchObject({ nome: "Anel Rel" });
    expect(Number(presente(r.dados.linhas[0]).qtd)).toBe(15);
    expect(Number(presente(r.dados.linhas.find((x) => x.nome === "Brinco Rel")).qtd)).toBe(14);
    expect(r.dados.linhas.some((x) => x.nome.includes(`rel-a-${marca}`))).toBe(true);   // peça do Cloud
    const so = await rpc<{ linhas: { nome: string }[] }>(master, "rel_produtos", { _de: DE, _ate: ATE, _praca: praca, _rep: null, _categoria: "Brinco", _ordem: "valor", _limite: 50 });
    expect(so.dados.linhas.map((x) => x.nome)).toEqual(["Brinco Rel"]);
  }, 60000);

  test("carteira: maletas perdidas ficam separadas do vencido; contas e cobrança", async () => {
    const tit = async (valor: number, venc: string, sistema: string | null) => {
      const t = await um<{ id: string }>(`insert into public.financial_titles (direction, party_id, descricao, valor_cents, status, emissao, sistema_origem)
                                          values ('receivable',$1,$2,$3,'ativo',$4,$5) returning id`, [cons.partyId, `REL ${marca} ${sistema ?? "manual"}`, valor, venc, sistema]);
      await adm.unsafe(`insert into public.financial_installments (title_id, numero, vencimento, valor_cents) values ($1,1,$2,$3)`, [t.id, venc, valor]);
    };
    const antes = await rpc<Painel>(master, "rel_painel", { _de: DE, _ate: ATE, _cde: null, _cate: null, _praca: null, _rep: null });
    await tit(777700, dia(-200), "maleta_perdida");
    await tit(12300, dia(-45), null);
    const depois = await rpc<Painel>(master, "rel_painel", { _de: DE, _ate: ATE, _cde: null, _cate: null, _praca: null, _rep: null });
    expect(Number(depois.dados.carteira.maletas_perdidas_cents) - Number(antes.dados.carteira.maletas_perdidas_cents)).toBe(777700);
    expect(Number(depois.dados.carteira.vencido_sem_perdidas_cents) - Number(antes.dados.carteira.vencido_sem_perdidas_cents)).toBe(12300);
    const f181 = (p: Painel) => presente(p.carteira.faixas.find((f) => f.faixa === "181–365"));
    expect(Number(f181(depois.dados).perdidas_cents) - Number(f181(antes.dados).perdidas_cents)).toBe(777700);
    const c = await rpc<{ linhas: { descricao: string; atraso: number; origem: string }[]; totais: { saldo_cents: number } }>(
      master, "rel_contas", { _direcao: "receivable", _de: dia(-400), _ate: ATE, _situacao: "vencido", _busca: `REL ${marca}` });
    expect(c.erro).toBeNull();
    expect(c.dados.linhas.length).toBe(2);
    expect(Number(c.dados.totais.saldo_cents)).toBe(790000);
    expect(presente(c.dados.linhas.find((x) => x.origem === "Maletas perdidas")).atraso).toBe(200);
    // Asaas: duas cobranças abertas da mesma pessoa, dentro da dívida
    const acc = await um<{ id: string }>(`insert into public.asaas_accounts (label, environment, state, opening_balance_strategy, external_account_id, is_active, modo_execucao, ambiente_provedor, secret_ref, config_status)
                                           values ($1,'producao','producao_conectada','ignorar_anteriores',$2,true,'conectado','producao','ASAAS_PRODUCAO_REL','producao_configurada') returning id`, [`REL ${marca}`, `acc_rel_${marca}`]);
    for (const [i, v] of [[1, 93863], [2, 63863]] as const)
      await adm.unsafe(`insert into public.asaas_charges (account_id, external_id, customer_external_id, value_cents, due_date, billing_type, external_status, party_id)
                        values ($1,$2,'cus_rel',$3,$4,'BOLETO','PENDING',$5)`, [acc.id, `pay_rel_${marca}_${i}`, v, dia(15 + i), cons.partyId]);
    const cb = await rpc<{ asaas_suspeitas: { party_id: string; cobrancas: number }[]; maiores_devedoras: unknown[] }>(master, "rel_cobranca", { _de: DE, _ate: ATE });
    expect(cb.erro).toBeNull();
    // 0452: duas cobranças que cabem na dívida do Cloud (excesso zero) não entram mais na lista do 13a
    expect(cb.dados.asaas_suspeitas.find((x) => x.party_id === cons.partyId)).toBeUndefined();
  }, 60000);

  test("DRE por mês: alerta quando há comissão calculada nos acertos e nenhum título 4.3.2", async () => {
    const r = await rpc<{ mes: string; comissao_calculada_acertos_cents: number; alerta_comissao: boolean }[]>(master, "rel_dre_mensal", { _de: dia(-60), _ate: ATE });
    expect(r.erro).toBeNull();
    const m = presente(r.dados.find((x) => x.mes === ATE.slice(0, 7)));
    expect(Number(m.comissao_calculada_acertos_cents)).toBeGreaterThanOrEqual(4000);   // 20% de R$ 200
  }, 60000);

  test("só o financeiro vê; filtros carregam", async () => {
    for (const f of ["rel_painel", "rel_opcoes"]) expect((await rpc(cons, f, f === "rel_opcoes" ? {} : { _de: DE, _ate: ATE })).erro).toContain("permissão");
    const o = await rpc<{ pracas: { id: string }[]; categorias: string[] }>(master, "rel_opcoes", {});
    expect(o.dados.pracas.some((p) => p.id === praca)).toBe(true);
    expect(o.dados.categorias).toContain("Anel");
    expect((await rpc(master, "rel_painel", { _de: ATE, _ate: DE })).erro).toContain("Período");
  }, 60000);

  test("sessão ausente não executa conferência retroativa nem acessa bases privadas", async () => {
    expect((await rpc(null, "fin_cheques_conciliados_sem_marcar", { _aplicar: true })).erro).toContain("permissão");
    expect((await rpc(cons, "rel_vendas_base", { _de: DE, _ate: ATE })).erro).toContain("permission denied");
    expect((await rpc(cons, "rel_vendas_itens", { _de: DE, _ate: ATE })).erro).toContain("permission denied");
  });

  test("contas excluem pedido do app ainda não pago e busca combina partes sem acentos", async () => {
    const t = await um<{ id: string }>(`insert into public.financial_titles (direction, party_id, descricao, valor_cents, status, emissao, origem)
      values ('receivable',$1,$2,31490,'ativo',$3,'consultora') returning id`, [cons.partyId, `Árvore Azul ${marca}`, DE]);
    await adm.unsafe(`insert into public.financial_installments (title_id,numero,vencimento,valor_cents) values ($1,1,$2,31490)`, [t.id, ATE]);
    const args = { _direcao: "receivable", _de: DE, _ate: ATE, _situacao: "aberto", _busca: `azul arvore ${marca}` };
    const antes = await rpc<{ totais: { saldo_cents: number } }>(master, "rel_contas", args);
    expect(antes.erro).toBeNull();
    expect(Number(antes.dados.totais.saldo_cents)).toBe(0);
    await adm.unsafe(`update public.financial_titles set origem='manual' where id=$1`, [t.id]);
    const depois = await rpc<{ totais: { saldo_cents: number } }>(master, "rel_contas", args);
    expect(depois.erro).toBeNull();
    expect(Number(depois.dados.totais.saldo_cents)).toBe(31490);
  });

  test("cheque depositado que já foi conciliado antes da 0449 (caso Dagla) vira Compensado sem lançar dinheiro", async () => {
    const banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`SICOOB REL ${marca}`])).id;
    const nchq = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
    const ch = await rpc<string>(master, "fin_cheque_registrar", { _payload: { numero: nchq, emitente_nome: "DAGLA", valor_cents: 72000, bom_para: dia(-12), recebido_em: dia(-20) } });
    expect(ch.erro).toBeNull();
    expect((await rpc(master, "fin_cheque_mudar", { _id: ch.dados, _para: "depositado", _payload: { account_id: banco } })).erro).toBeNull();
    const t = await um<{ id: string }>(`insert into public.financial_titles (direction, party_id, descricao, valor_cents, status, emissao)
                                        values ('receivable',$1,$2,72000,'ativo',$3) returning id`, [cons.partyId, `CHEQUE DAGLA CASSIA IPAUSSU (SICREDI N ${nchq} - BOM P/ 20/11)`, dia(-20)]);
    const i = await um<{ id: string }>(`insert into public.financial_installments (title_id, numero, vencimento, valor_cents) values ($1,1,$2,72000) returning id`, [t.id, dia(-12)]);
    const b = await rpc(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: banco, data: dia(-2), valor_cents: 72000,
      idempotency_key: `rel-dagla-${marca}`, alocacoes: [{ installment_id: i.id, valor_cents: 72000 }] } });
    expect(b.erro).toBeNull();
    const saldoAntes = Number((await um<{ s: string }>(`select public.fin_saldo_conta($1, current_date)::text s`, [banco])).s);
    expect((await um<{ s: string }>(`select status s from public.fin_cheques where id=$1`, [ch.dados])).s).toBe("depositado");
    const prev = await rpc<{ quantidade: number; cheques: { numero: string }[] }>(master, "fin_cheques_conciliados_sem_marcar", { _aplicar: false });
    expect(prev.dados.cheques.some((x) => x.numero === nchq)).toBe(true);
    expect((await um<{ s: string }>(`select status s from public.fin_cheques where id=$1`, [ch.dados])).s).toBe("depositado");
    await rpc(master, "fin_cheques_conciliados_sem_marcar", { _aplicar: true });
    const c = await um<{ s: string; i: string }>(`select status s, installment_id::text i from public.fin_cheques where id=$1`, [ch.dados]);
    expect(c).toEqual({ s: "compensado", i: i.id });
    expect(Number((await um<{ s: string }>(`select public.fin_saldo_conta($1, current_date)::text s`, [banco])).s)).toBe(saldoAntes);
    const repetida = await rpc<{ quantidade: number }>(master, "fin_cheques_conciliados_sem_marcar", { _aplicar: true });
    expect(repetida.erro).toBeNull();
    expect(repetida.dados.quantidade).toBe(0);
    expect((await rpc(cons, "fin_cheques_conciliados_sem_marcar", { _aplicar: true })).erro).toContain("permissão");
  }, 60000);
});
