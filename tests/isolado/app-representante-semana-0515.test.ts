/**
 * 0515 — App do representante por semana (projeto do Daniel, 07/12/2026). Banco ISOLADO, dados sintéticos.
 *  - Acertos: semana atual automática, praça da semana pela remessa, feitos/a fazer, atrasado de outra praça separado,
 *    endereço/telefone/saldo devedor na linha, vendido e recebido batem com os acertos lançados;
 *  - comissão do representante: líquido = bruto − comissão da consultora; recebido = só o que entrou até o dia do acerto;
 *    faixa pelo % recebido (10% até 85%, 15% a partir de 98%, meio "a definir");
 *  - gastos de viagem na remessa (idempotente, nunca apagado), meta pela gestão, acerto semanal pago pelo financeiro;
 *  - Cobrança: painel e filtro por praça; busca em qualquer praça; outra carteira não enxerga nada.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, criarVariante, expedirPeloRepresentante, ler, porEstoque, rpc, type Conta } from "./base";

function exigir<T>(v: T | null | undefined): T { if (v == null) throw new Error("Dado obrigatório ausente no teste"); return v; }
const um = async <T>(sql: string, p: unknown[] = []) => exigir(((await adm.unsafe(sql, p)) as T[])[0]);
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const dia = (n: number) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const hoje = dia(0);
const segunda = (() => { const d = new Date(`${hoje}T12:00:00Z`); const w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10); })();
const somar = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

let master: Conta, fin: Conta, rep: Conta, rep2: Conta, gra: Conta, bal: Conta, out: Conta;
let deposito = "", pracaP = "", pracaQ = "", remessa = "", remessaQ = "", mg = "", mb = "", mo = "", vA = "", banco = "", empresa = "";

async function entregarEAceitar(c: Conta, id: string, itens: [string, number][]) {
  for (const [v, q] of itens) { const r = await rpc(master, "kit_item_upsert", { _cycle: id, _variant: v, _qty: q }); if (r.erro) throw new Error(r.erro); }
  const cf = await rpc(master, "kit_conferir", { _cycle: id, _note: null }); if (cf.erro) throw new Error(cf.erro);
  const t = await expedirPeloRepresentante(master, rep, id);
  const t1 = await rpc(c, "kit_transfer_confirm", { _transfer: t, _payload: {} }); if (t1.erro) throw new Error(t1.erro);
  const a = await rpc(c, "kit_aceitar", { _cycle: id, _idempotency_key: `ac-${id}`, _itens: itens.map(([v, q]) => ({ variant_id: v, qty_accepted: q, qty_divergent: 0 })) });
  if (a.erro) throw new Error(a.erro);
}
const pagar = async (inst: string, valor: number, data: string, chave: string) =>
  rpc(master, "fin_settlement_create", { _payload: { direction: "receivable", financial_account_id: banco, data, valor_cents: valor,
    idempotency_key: chave, alocacoes: [{ installment_id: inst, valor_cents: valor }] } });

type Item = { cycle_id: string | null; consultora: string; feito: boolean; atrasado: boolean; outra_praca: boolean; praca: string | null;
  vendido_cents: number | null; recebido_cents: number | null; telefone: string | null; endereco: { texto: string | null } | null; saldo_devedor_cents: number };
type Semana = { inicio: string; fim: string; atual: boolean; pracas: { id: string; nome: string }[]; meta: { vendido_cents: number; acertos: number } | null;
  indicadores: { vendido_cents: number; recebido_cents: number; feitos: number; total: number; faltam: number; atrasados: number; outras_pracas: number };
  itens: Item[]; semanas: { inicio: string; pracas: { nome: string }[] }[] };

beforeAll(async () => {
  master = await criarConta({ nome: `rs-master-${marca}`, papeis: ["master"], comParty: true });
  fin = await criarConta({ nome: `rs-fin-${marca}`, papeis: ["financeiro"], comParty: true });
  rep = await criarConta({ nome: `rs-rep-${marca}`, papeis: ["representante"], comParty: true });
  rep2 = await criarConta({ nome: `rs-rep2-${marca}`, papeis: ["representante"], comParty: true });
  gra = await criarConta({ nome: `rs-gra-${marca}`, papeis: ["consultora"], comParty: true });
  bal = await criarConta({ nome: `rs-bal-${marca}`, papeis: ["consultora"], comParty: true });
  out = await criarConta({ nome: `rs-out-${marca}`, papeis: ["consultora"], comParty: true });
  for (const r of [rep, rep2]) await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'representante') on conflict do nothing`, [r.partyId]);
  deposito = await criarDeposito(`rs-${marca}`);
  pracaP = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Londrina RS ${marca}`])).linhas.at(0)?.id ?? "";
  pracaQ = (await ler<{ id: string }>(master, `select (public.praca_criar($1)).id`, [`Cambé RS ${marca}`])).linhas.at(0)?.id ?? "";
  for (const [c, praca] of [[gra, pracaP], [bal, pracaP], [out, pracaQ]] as const) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id, praca_id, representative_party_id) values ($1,$2,$3)
                      on conflict (party_id) do update set praca_id=excluded.praca_id, representative_party_id=excluded.representative_party_id`, [c.partyId, praca, rep.partyId]);
  }
  await adm.unsafe(`insert into public.contact_points (party_id, kind, value, is_primary) values ($1,'whatsapp','+55 (43) 99803-1829',true)`, [gra.partyId]);
  await adm.unsafe(`insert into public.party_addresses (party_id, street, street_number, district, city, uf, postal_code, is_primary)
                    values ($1,'Rua Mato Grosso','613','Centro','Londrina','PR','86000-000',true)`, [gra.partyId]);
  for (const [c, n, nat] of [["3.1.1", "Revenda de Mercadorias", "receita"], ["4.3.2", "Comissões de Consultoras", "despesa"]] as const) {
    await adm.unsafe(`insert into public.chart_of_accounts (codigo, nome, natureza) select $1,$2,$3::fin_account_nature
                      where not exists (select 1 from public.chart_of_accounts where codigo=$1)`, [c, n, nat]);
  }
  vA = await criarVariante(`rs-a-${marca}`, 10000);
  await porEstoque(vA, deposito, 50);
  const conta = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'provedor') returning id`, [`RS ${marca}`])).id;
  banco = (await um<{ id: string }>(`insert into public.financial_accounts (nome, kind) values ($1,'conta_corrente') returning id`, [`RS Banco ${marca}`])).id;
  empresa = (await um<{ id: string }>(`insert into public.business_entities (legal_name, trade_name) values ($1,$1) returning id`, [`RS Emp ${marca}`])).id;
  await adm.unsafe(`delete from public.consultora_cobranca_config`);
  await adm.unsafe(`insert into public.consultora_cobranca_config (id, ator_user_id, business_entity_id, financial_account_id) values (true,$1,$2,$3)`, [master.uid, empresa, conta]);
  await adm.unsafe(`delete from public.consultora_comissao_faixas`);
  await adm.unsafe(`insert into public.consultora_comissao_faixas (min_vendido_cents, percentual, titulo) values (0,20,'20%')`);
  // remessa da praça P com acerto nesta semana; remessa da praça Q com acerto há 2 semanas (atrasada, outra praça)
  remessa = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: pracaP, _deposito: deposito, _data_emissao: somar(segunda, -40), _data_acerto: somar(segunda, 2), _representante: rep.partyId })).dados.id;
  remessaQ = (await rpc<{ id: string }>(master, "remessa_criar", { _praca: pracaQ, _deposito: deposito, _data_emissao: somar(segunda, -50), _data_acerto: somar(segunda, -12), _representante: rep.partyId })).dados.id;
  mg = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: gra.partyId })).dados.cycle_id;
  mb = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessa, _consultora: bal.partyId })).dados.cycle_id;
  mo = (await rpc<{ cycle_id: string }>(master, "remessa_abrir_maleta", { _remessa: remessaQ, _consultora: out.partyId })).dados.cycle_id;
  await entregarEAceitar(gra, mg, [[vA, 3]]);
  await entregarEAceitar(bal, mb, [[vA, 2]]);
  await entregarEAceitar(out, mo, [[vA, 1]]);
  await adm.unsafe(`update public.kit_cycles set due_at=($2::date + time '12:00') at time zone 'America/Sao_Paulo' where id = any($1::uuid[])`, [[mg, mb], somar(segunda, 2)]);
  await adm.unsafe(`update public.kit_cycles set due_at=($2::date + time '12:00') at time zone 'America/Sao_Paulo' where id=$1`, [mo, somar(segunda, -12)]);
}, 180000);

describe("0515 — app do representante por semana", () => {
  test("abre na semana atual, praça automática pela remessa, linhas com endereço/telefone e atrasado de outra praça separado", async () => {
    const s = await rpc<Semana>(rep, "rep_semana", { _rep: rep.partyId });
    expect(s.erro).toBeNull();
    expect(s.dados.inicio).toBe(segunda);
    expect(s.dados.atual).toBe(true);
    expect(s.dados.pracas.map((p) => p.id)).toEqual([pracaP]);
    const g = exigir(s.dados.itens.find((i) => i.cycle_id === mg));
    expect(g.feito).toBe(false);
    expect(g.telefone).toBe("5543998031829");
    expect(g.endereco?.texto).toBe("Rua Mato Grosso, 613, Centro, CEP 86000-000, Londrina/PR");
    const o = exigir(s.dados.itens.find((i) => i.cycle_id === mo));
    expect([o.atrasado, o.outra_praca]).toEqual([true, true]);
    expect(s.dados.indicadores).toMatchObject({ feitos: 0, total: 2, faltam: 2, outras_pracas: 1, vendido_cents: 0 });
    expect(s.dados.meta).toBeNull();
    // semana de duas semanas atrás aparece nos chips com a praça Q
    expect(s.dados.semanas.some((w) => w.inicio === somar(segunda, -14) && w.pracas.some((p) => p.nome.toUpperCase().startsWith("CAMBÉ RS")))).toBe(true);
    // outro representante não enxerga
    expect((await rpc(rep2, "rep_semana", { _rep: rep.partyId })).ok).toBe(false);
  }, 60000);

  test("acertos feitos: vendido e recebido batem com os acertos; o que entra depois do dia do acerto não conta como recebido", async () => {
    // gra: vendeu 2 de 3 (200) → comissão 20% = 40 → paga 160 hoje, tudo
    expect((await rpc(rep, "acerto_devolucao", { _cycle: mg, _leituras: [{ variant_id: vA, qtd: 1 }] })).erro).toBeNull();
    const fg = await rpc<{ installment_id: string }>(rep, "acerto_fechar", { _cycle: mg });
    expect(fg.erro).toBeNull();
    expect((await pagar(fg.dados.installment_id, 16000, hoje, `rs-g-${marca}`)).erro).toBeNull();
    // bal: vendeu 1 de 2 (100) → 20 → paga 80: 40 hoje e 40 amanhã (cobrança depois não gera comissão)
    expect((await rpc(rep, "acerto_devolucao", { _cycle: mb, _leituras: [{ variant_id: vA, qtd: 1 }] })).erro).toBeNull();
    const fb = await rpc<{ installment_id: string }>(rep, "acerto_fechar", { _cycle: mb });
    expect(fb.erro).toBeNull();
    expect((await pagar(fb.dados.installment_id, 4000, hoje, `rs-b1-${marca}`)).erro).toBeNull();
    expect((await pagar(fb.dados.installment_id, 4000, dia(1), `rs-b2-${marca}`)).erro).toBeNull();

    const s = (await rpc<Semana>(rep, "rep_semana", { _rep: rep.partyId })).dados;
    const g = exigir(s.itens.find((i) => i.cycle_id === mg));
    expect([g.feito, g.vendido_cents, g.recebido_cents]).toEqual([true, 20000, 16000]);
    const b = exigir(s.itens.find((i) => i.cycle_id === mb));
    expect([b.feito, b.vendido_cents, b.recebido_cents]).toEqual([true, 10000, 4000]);
    expect(s.indicadores).toMatchObject({ vendido_cents: 30000, recebido_cents: 20000, feitos: 2, total: 2, faltam: 0 });
  }, 90000);

  test("comissão do representante pela fórmula do documento: líquido 240, recebido 200 (83%) → 10% = R$ 20; faixa do meio fica 'a definir'", async () => {
    const r = await rpc<{ resultado: Record<string, number | string | null>; acertos: { feito: boolean; comissao_cents: number | null }[] }>(rep, "rep_remessa_resultado", { _rep: rep.partyId, _remessa: remessa });
    expect(r.erro).toBeNull();
    expect(r.dados.resultado).toMatchObject({ bruto_cents: 30000, liquido_cents: 24000, recebido_cents: 20000, faixa: "Crítico", comissao_cents: 2000 });
    expect(Number(r.dados.resultado["taxa"])).toBe(0.1);
    expect(r.dados.acertos.filter((a) => a.feito).map((a) => a.comissao_cents).sort()).toEqual([1600, 400]);
    const meio = await rpc<{ faixa: string; comissao_cents: number | null }>(rep, "rep_comissao_calc", { _liquido: 1000, _recebido: 900 });
    expect(meio.dados).toMatchObject({ faixa: "A definir", comissao_cents: null });
    const top = await rpc<{ faixa: string; comissao_cents: number }>(rep, "rep_comissao_calc", { _liquido: 1000, _recebido: 990 });
    expect(top.dados).toMatchObject({ faixa: "Excelente", comissao_cents: 149 });
    // só a gestão muda as faixas; precisam cobrir de 0% sem buraco
    const novas = [{ min_pct: 0, max_pct: 0.85, taxa: 0.1, nome: "Crítico" }, { min_pct: 0.85, max_pct: 0.98, taxa: 0.12, nome: "Bom" }, { min_pct: 0.98, max_pct: null, taxa: 0.15, nome: "Excelente" }];
    expect((await rpc(rep, "rep_app_comissao_faixas_salvar", { _faixas: novas })).ok).toBe(false);
    expect((await rpc(master, "rep_app_comissao_faixas_salvar", { _faixas: [{ min_pct: 0.1, max_pct: null, taxa: 0.1, nome: "x" }] })).erro).toContain("0%");
    expect((await rpc(master, "rep_app_comissao_faixas_salvar", { _faixas: novas })).erro).toBeNull();
    expect((await rpc<{ comissao_cents: number }>(rep, "rep_comissao_calc", { _liquido: 1000, _recebido: 900 })).dados.comissao_cents).toBe(108);
    // volta como o Daniel decidiu
    const doc = [{ min_pct: 0, max_pct: 0.85, taxa: 0.1, nome: "Crítico" }, { min_pct: 0.85, max_pct: 0.98, taxa: null, nome: "A definir" }, { min_pct: 0.98, max_pct: null, taxa: 0.15, nome: "Excelente" }];
    expect((await rpc(master, "rep_app_comissao_faixas_salvar", { _faixas: doc })).erro).toBeNull();
  }, 60000);

  test("gastos de viagem na remessa: idempotente, entram no saldo, outro representante não lança, excluir guarda o histórico", async () => {
    const chave = crypto.randomUUID();
    const g1 = await rpc<{ id: string; repetido: boolean }>(rep, "rep_gasto_lancar", { _rep: rep.partyId, _remessa: remessa, _data: hoje, _valor_cents: 18000, _descricao: "Combustível", _chave: chave });
    expect(g1.erro).toBeNull();
    const g2 = await rpc<{ id: string; repetido: boolean }>(rep, "rep_gasto_lancar", { _rep: rep.partyId, _remessa: remessa, _data: hoje, _valor_cents: 18000, _descricao: "Combustível", _chave: chave });
    expect([g2.dados.id, g2.dados.repetido]).toEqual([g1.dados.id, true]);
    expect((await rpc(rep2, "rep_gasto_lancar", { _rep: rep.partyId, _remessa: remessa, _data: hoje, _valor_cents: 100, _descricao: "x x", _chave: "z" })).ok).toBe(false);
    expect((await rpc(rep, "rep_gasto_lancar", { _rep: rep.partyId, _remessa: remessa, _data: dia(3), _valor_cents: 100, _descricao: "Hotel", _chave: "fut" })).erro).toContain("Data");
    const tmp = await rpc<{ id: string }>(rep, "rep_gasto_lancar", { _rep: rep.partyId, _remessa: remessa, _data: hoje, _valor_cents: 3000, _descricao: "Estacionamento", _chave: crypto.randomUUID() });
    expect((await rpc(rep, "rep_gasto_excluir", { _id: tmp.dados.id, _motivo: "lancei errado" })).dados).toBe(true);
    expect(Number((await um<{ n: string }>(`select count(*) n from public.rep_gastos_viagem where id=$1 and excluido_em is not null`, [tmp.dados.id])).n)).toBe(1);
    const r = await rpc<{ resultado: { gastos_cents: number; saldo_cents: number }; gastos: unknown[] }>(rep, "rep_remessa_resultado", { _rep: rep.partyId, _remessa: remessa });
    expect(r.dados.resultado).toMatchObject({ gastos_cents: 18000, saldo_cents: 20000 });
    expect(r.dados.gastos.length).toBe(1);
  }, 60000);

  test("meta só pela gestão; painel semanal com o acerto dele; financeiro marca pago e trava excluir gasto da semana paga", async () => {
    expect((await rpc(rep, "rep_meta_definir", { _rep: rep.partyId, _vendido_cents: 2500000, _acertos: 10 })).ok).toBe(false);
    expect((await rpc(master, "rep_meta_definir", { _rep: rep.partyId, _vendido_cents: 2500000, _acertos: 10 })).erro).toBeNull();
    expect((await rpc<Semana>(rep, "rep_semana", { _rep: rep.partyId })).dados.meta).toEqual({ vendido_cents: 2500000, acertos: 10 });

    type Painel = { acerto: { comissao_cents: number; gastos_cents: number; total_cents: number; situacao: string };
      minhas_pracas: { id: string; consultoras: number; maletas_campo: number; acertos_semana: number }[];
      consultoras: { nome: string; acerto_feito: boolean }[]; historico: { inicio: string; situacao: string }[] };
    const p = await rpc<Painel>(rep, "rep_painel_semana", { _rep: rep.partyId });
    expect(p.erro).toBeNull();
    expect(p.dados.acerto).toMatchObject({ comissao_cents: 2000, gastos_cents: 18000, total_cents: 20000, situacao: "pendente" });
    expect(exigir(p.dados.minhas_pracas.find((x) => x.id === pracaP))).toMatchObject({ consultoras: 2, acertos_semana: 2 });
    expect(p.dados.consultoras.length).toBe(2);
    expect(p.dados.historico[0]?.inicio).toBe(segunda);

    expect((await rpc(rep, "rep_semana_pagar", { _rep: rep.partyId, _inicio: hoje, _obs: null })).ok).toBe(false);
    const pg = await rpc<{ valor_cents: number; repetido: boolean }>(fin, "rep_semana_pagar", { _rep: rep.partyId, _inicio: hoje, _obs: "Pix" });
    expect(pg.erro).toBeNull();
    expect(Number(pg.dados.valor_cents)).toBe(20000);
    expect((await rpc<{ repetido: boolean }>(fin, "rep_semana_pagar", { _rep: rep.partyId, _inicio: hoje, _obs: "Pix" })).dados.repetido).toBe(true);
    expect((await rpc<Painel>(rep, "rep_painel_semana", { _rep: rep.partyId })).dados.acerto.situacao).toBe("pago");
    const gid = (await um<{ id: string }>(`select id from public.rep_gastos_viagem where rep_party_id=$1 and excluido_em is null limit 1`, [rep.partyId])).id;
    expect((await rpc(rep, "rep_gasto_excluir", { _id: gid, _motivo: "x" })).erro).toContain("paga");
    expect((await rpc(fin, "rep_semana_pagamento_desfazer", { _rep: rep.partyId, _inicio: hoje, _motivo: "pago em duplicidade" })).dados).toBe(true);
    expect((await rpc<Painel>(rep, "rep_painel_semana", { _rep: rep.partyId })).dados.acerto.situacao).toBe("pendente");
  }, 60000);

  test("cobrança: painel com vencido/hoje/a vencer, filtro por praça e busca em qualquer praça; link do Asaas vivo aparece", async () => {
    const t = await rpc<{ id: string } | string>(master, "fin_title_create", { _payload: { direction: "receivable", business_entity_id: empresa, party_id: out.partyId,
      descricao: "Título vencido de teste", emissao: dia(-60), competencia: dia(-60), valor_cents: 30000, status: "ativo", parcelas: [{ valor_cents: 30000, vencimento: dia(-20) }] } });
    expect(t.erro).toBeNull();
    const tid = typeof t.dados === "string" ? t.dados : (t.dados as { id: string }).id;
    const inst = (await um<{ id: string }>(`select id from public.financial_installments where title_id=$1`, [tid])).id;
    await adm.unsafe(`insert into public.asaas_charges (external_id, installment_id, value_cents, due_date, billing_type, external_status, invoice_url)
                      values ($1,$2,30000,$3,'UNDEFINED','PENDING','https://www.asaas.com/i/teste')`, [`pay_${marca}`, inst, dia(-20)]).catch(() => undefined);
    type Cob = { painel: { vencido_qtd: number; vencido_cents: number; todos_qtd: number }; total: number;
      itens: { installment_id: string; praca: string | null; link: string | null; atraso: number }[] };
    const q = await rpc<Cob>(rep, "rep_cobranca_painel", { _rep: rep.partyId, _praca: pracaQ, _filtro: "todos" });
    expect(q.erro).toBeNull();
    const it = exigir(q.dados.itens.find((i) => i.installment_id === inst));
    expect(it.atraso).toBe(20);
    expect(it.praca?.toUpperCase().startsWith("CAMBÉ RS")).toBe(true);
    const temCharge = Number((await um<{ n: string }>(`select count(*) n from public.asaas_charges where installment_id=$1`, [inst])).n) > 0;
    if (temCharge) expect(it.link).toBe("https://www.asaas.com/i/teste");
    expect(q.dados.painel.vencido_cents).toBeGreaterThanOrEqual(30000);
    const p = await rpc<Cob>(rep, "rep_cobranca_painel", { _rep: rep.partyId, _praca: pracaP, _filtro: "todos" });
    expect(p.dados.itens.some((i) => i.installment_id === inst)).toBe(false);
    const busca = await rpc<Cob>(rep, "rep_cobranca_painel", { _rep: rep.partyId, _praca: pracaP, _filtro: "vencidos", _busca: `rs-out-${marca}` });
    expect(busca.dados.itens.some((i) => i.installment_id === inst)).toBe(true);
    expect((await rpc(rep2, "rep_cobranca_painel", { _rep: rep.partyId })).ok).toBe(false);
  }, 60000);

  test("Informações da remessa: todas as remessas, filtro abertas/concluídas", async () => {
    type Rem = { id: string; concluida: boolean; maletas: number; feitos: number };
    const todas = (await rpc<Rem[]>(rep, "rep_remessas_todas", { _rep: rep.partyId, _filtro: "todas" })).dados;
    expect(exigir(todas.find((r) => r.id === remessa))).toMatchObject({ concluida: true, maletas: 2, feitos: 2 });
    expect(exigir(todas.find((r) => r.id === remessaQ))).toMatchObject({ concluida: false, maletas: 1, feitos: 0 });
    const abertas = (await rpc<Rem[]>(rep, "rep_remessas_todas", { _rep: rep.partyId, _filtro: "abertas" })).dados;
    expect(abertas.some((r) => r.id === remessa)).toBe(false);
    expect(abertas.some((r) => r.id === remessaQ)).toBe(true);
  }, 60000);

  test("0525 — remessas por praça: cada praça com as suas remessas e cada remessa com consultoras, maleta e dívida", async () => {
    type Cons = { party_id: string | null; consultora: string | null; maleta: string; feito: boolean; divida_cents: number; vencido_cents: number };
    type Praca = { praca_id: string; praca: string; remessas: { id: string; maletas: number; feitos: number; concluida: boolean; consultoras: Cons[] }[] };
    const r = await rpc<Praca[]>(rep, "rep_pracas_remessas", { _rep: rep.partyId });
    expect(r.erro).toBeNull();
    const p = exigir(r.dados.find((x) => x.praca_id === pracaP)), q = exigir(r.dados.find((x) => x.praca_id === pracaQ));
    const rem = exigir(p.remessas.find((x) => x.id === remessa));
    expect(rem).toMatchObject({ concluida: true, maletas: 2, feitos: 2 });
    expect(rem.consultoras.map((c) => c.party_id).sort()).toEqual([gra.partyId, bal.partyId].sort());
    expect(rem.consultoras.every((c) => c.feito)).toBe(true);
    const remQ = exigir(q.remessas.find((x) => x.id === remessaQ));
    expect(p.remessas.some((x) => x.id === remessaQ)).toBe(false);
    const o = exigir(remQ.consultoras.find((c) => c.party_id === out.partyId));
    expect(o.feito).toBe(false);
    expect(o.vencido_cents).toBeGreaterThanOrEqual(30000);
    expect(o.divida_cents).toBeGreaterThanOrEqual(o.vencido_cents);
    expect((await rpc(rep2, "rep_pracas_remessas", { _rep: rep.partyId })).ok).toBe(false);
  }, 60000);
});
