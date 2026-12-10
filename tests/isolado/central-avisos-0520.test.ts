/**
 * 0520 (Diego, 10/12/2026) — banco ISOLADO, dados sintéticos.
 * Central de avisos: conta a pagar do dia vira aviso só para quem vê o financeiro, lido/não lido por pessoa,
 * aviso volta a "não lido" quando o número piora e some quando a situação se resolve.
 * Visitas da vitrine contam só em vitrine publicada; e-mail do dia é reservado uma única vez.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, rpcServico, VISITANTE, type Conta } from "./base";

const b = Math.floor(Math.random() * 1e6);
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
type Meus = { nao_lidos: number; itens: { id: string; categoria: string; titulo: string; texto: string; link: string; lido: boolean }[] };
let master: Conta, consultora: Conta, montagem: Conta;
let hoje: string;

async function contaPagar(valor: number, venc: string) {
  const t = await um<{ id: string }>(
    `insert into public.financial_titles (direction, party_id, descricao, emissao, valor_cents, status)
     values ('payable', $1, $2, $3::date, $4, 'ativo') returning id`, [master.partyId, `ISO conta ${b}`, venc, valor]);
  await adm.unsafe(
    `insert into public.financial_installments (title_id, numero, total_parcelas, vencimento, valor_cents) values ($1, 1, 1, $2::date, $3)`,
    [t.id, venc, valor]);
  return t.id;
}
const gerar = async () => { const r = await rpcServico("central_avisos_gerar", { _so_se_velho: false }); expect(r.erro).toBeNull(); };
const meus = async (c: Conta) => { const r = await rpc<Meus>(c, "central_avisos_meus", {}); expect(r.erro).toBeNull(); return r.dados; };
const doDia = (m: Meus) => m.itens.find((i) => i.link.includes("situacao=aberto"));

beforeAll(async () => {
  master = await criarConta({ nome: `master-av-${b}`, papeis: ["master"], comParty: true });
  consultora = await criarConta({ nome: `cons-av-${b}`, papeis: ["consultora"], comParty: true });
  montagem = await criarConta({ nome: `mont-av-${b}`, papeis: ["montagem"], comParty: true });
  hoje = (await um<{ d: string }>(`select (now() at time zone 'America/Sao_Paulo')::date::text d`)).d;
});

describe("0520 central de avisos", () => {
  let t1: string, t2: string;

  test("conta a pagar que vence hoje vira aviso com total e link do dia, só para quem vê o financeiro", async () => {
    const antes = (await um<{ r: { hoje_qtd: number; hoje_cents: number } }>(`select public.contas_pagar_resumo($1::date) r`, [hoje])).r;
    t1 = await contaPagar(12345, hoje);
    await gerar();
    const m = await meus(master);
    const a = doDia(m)!;
    expect(a.categoria).toBe("financeiro");
    expect(a.titulo).toContain(`${antes.hoje_qtd + 1} conta`);
    expect(a.link).toBe(`/admin/financeiro/pagar-receber?natureza=pagar&situacao=aberto&de=${hoje}&ate=${hoje}`);
    expect(a.lido).toBe(false);
    expect(doDia(await meus(montagem))).toBeUndefined();
    expect((await meus(consultora)).itens.length).toBe(0);
  });

  test("lido vale por pessoa e o aviso volta a não lido quando entra mais uma conta", async () => {
    const a = doDia(await meus(master))!;
    expect((await rpc(master, "central_avisos_marcar_lidos", { _ids: [a.id] })).erro).toBeNull();
    expect(doDia(await meus(master))!.lido).toBe(true);
    await gerar();
    expect(doDia(await meus(master))!.lido).toBe(true);
    t2 = await contaPagar(5000, hoje);
    await gerar();
    expect(doDia(await meus(master))!.lido).toBe(false);
  });

  test("conta paga ou cancelada tira o aviso; conta vencida aparece em outro aviso", async () => {
    await adm.unsafe(`update public.financial_installments set vencimento = $2::date - 3 where title_id = $1`, [t2, hoje]);
    await adm.unsafe(`update public.financial_installments set settlement_status = 'liquidado' where title_id = $1`, [t1]);
    await gerar();
    const m = await meus(master);
    const resumo = (await um<{ r: { hoje_qtd: number } }>(`select public.contas_pagar_resumo($1::date) r`, [hoje])).r;
    if (resumo.hoje_qtd === 0) expect(doDia(m)).toBeUndefined();
    expect(m.itens.some((i) => i.link.includes("situacao=vencido"))).toBe(true);
  });

  test("0524 — resumo do e-mail lista as vencidas e as que vencem amanhã, com o título de cada uma", async () => {
    const tAmanha = await contaPagar(7700, hoje);
    await adm.unsafe(`update public.financial_installments set vencimento = $2::date + 1 where title_id = $1`, [tAmanha, hoje]);
    const tDepois = await contaPagar(8800, hoje);
    await adm.unsafe(`update public.financial_installments set vencimento = $2::date + 2 where title_id = $1`, [tDepois, hoje]);
    type Item = { title_id: string; saldo_cents: number; vencimento: string };
    const r = (await um<{ r: { vencidas: Item[]; amanha: Item[]; amanha_qtd: number; hoje: Item[] } }>(`select public.contas_pagar_resumo($1::date) r`, [hoje])).r;
    expect(r.vencidas.some((i) => i.title_id === t2 && i.saldo_cents === 5000)).toBe(true);
    expect(r.amanha.some((i) => i.title_id === tAmanha && i.saldo_cents === 7700)).toBe(true);
    expect(r.amanha_qtd).toBe(r.amanha.length);
    const todos = [...r.hoje, ...r.vencidas, ...r.amanha].map((i) => i.title_id);
    expect(todos).not.toContain(tDepois);
    expect(todos).not.toContain(t1);
  });

  test("visitante e rotinas internas: sem sessão não lê, e ninguém logado roda o gerador", async () => {
    expect((await rpc(VISITANTE, "central_avisos_meus", {})).erro).not.toBeNull();
    expect((await rpc(master, "central_avisos_gerar", { _so_se_velho: false })).erro).toContain("permission denied");
    expect((await rpc(master, "contas_pagar_resumo", { _dia: hoje })).erro).toContain("permission denied");
  });

  test("visita só conta em vitrine publicada e muito acesso vira aviso do comercial", async () => {
    const slug = `iso-vit-${b}`;
    await adm.unsafe(`insert into public.consultant_showcases (party_id, slug, is_public, design_published) values ($1,$2,true,'{}'::jsonb)`, [consultora.partyId, slug]);
    expect((await rpcServico<boolean>("vitrine_visita_registrar", { _slug: "nao-existe-" + b })).dados).toBe(false);
    for (let i = 0; i < 19; i++) await rpcServico("vitrine_visita_registrar", { _slug: slug });
    await gerar();
    expect((await meus(master)).itens.some((i) => i.titulo.startsWith("Vitrine com muito acesso") && i.link.endsWith(consultora.partyId!))).toBe(false);
    await rpcServico("vitrine_visita_registrar", { _slug: slug.toUpperCase() });
    await gerar();
    const a = (await meus(master)).itens.find((i) => i.titulo.startsWith("Vitrine com muito acesso") && i.link.endsWith(consultora.partyId!))!;
    expect(a.texto).toContain("20 visitas hoje");
    expect((await rpc(master, "vitrine_visita_registrar", { _slug: slug })).erro).toContain("permission denied");
  });

  test("e-mail do dia sai uma vez só e uma falha libera nova tentativa", async () => {
    await adm.unsafe(`update public.central_emails set ultimo_dia = null where tipo = 'contas_pagar_hoje'`);
    expect((await rpcServico<string>("central_email_reservar", { _tipo: "contas_pagar_hoje", _dia: hoje })).dados).toBe("lardansemijoias@gmail.com");
    expect((await rpcServico<string | null>("central_email_reservar", { _tipo: "contas_pagar_hoje", _dia: hoje })).dados).toBeNull();
    await rpcServico("central_email_falhou", { _tipo: "contas_pagar_hoje", _dia: hoje, _erro: "teste" });
    expect((await rpcServico<string>("central_email_reservar", { _tipo: "contas_pagar_hoje", _dia: hoje })).dados).toBe("lardansemijoias@gmail.com");
  });
});
