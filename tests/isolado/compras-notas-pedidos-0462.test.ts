/**
 * 0462 — Notas recebidas (SEFAZ via Focus) + Pedido de compra + Conferir chegada (Daniel, 03/12/2026). Banco ISOLADO, dados sintéticos.
 * A Focus é trocada por um transporte falso; o motor de sincronização e o banco são os de verdade.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, criarDeposito, rpc, rpcServico, type Conta } from "./base";
import { lerXmlNfe, dvChave, ErroXmlNfe } from "../../src/lib/compras/nfe-xml";
import { confirmarRecebimentoNota, sincronizarNotasRecebidas } from "../../src/lib/compras/sincronizar-notas";
import { lerRespostaCiencia, type DocFocus, type TransporteRecebidas } from "../../src/lib/compras/focus-recebidas.server";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const LARDAN = "43319208000180";
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
// CNPJ sintético e válido (dígitos verificadores), diferente a cada rodada
function cnpj(raiz8: string, filial = "0001") {
  const b = (raiz8 + filial).split("").map(Number);
  const dv = (arr: number[]) => { const p = arr.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = arr.reduce((t, x, i) => t + x * p[i]!, 0) % 11; return s < 2 ? 0 : 11 - s; };
  const d1 = dv(b); const d2 = dv([...b, d1]);
  return raiz8 + filial + d1 + d2;
}
const FORN = cnpj(`9${String(Date.now()).slice(-7)}`);
const OUTRO_FORN = cnpj(`8${String(Date.now()).slice(-7)}`);
let seqNf = Math.floor(Math.random() * 90000) + 1000;

function chave(cnpj: string, nNF: number) {
  const c43 = `4126${"11"}${cnpj}55001${String(nNF).padStart(9, "0")}1${String(nNF).padStart(8, "0")}`;
  return c43 + dvChave(c43);
}
interface ItemXml { cod: string; desc: string; q: number; vu: number; ean?: string }
function xmlNota(o: { chave: string; emit: string; dest: string; nNF: number; itens: ItemXml[]; cstat?: string; tpAmb?: string; emitNome?: string }) {
  const tot = o.itens.reduce((s, i) => s + i.q * i.vu, 0).toFixed(2);
  return `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe${o.chave}" versao="4.00">
<ide><cUF>41</cUF><natOp>VENDA</natOp><mod>55</mod><serie>1</serie><nNF>${o.nNF}</nNF><dhEmi>2026-11-20T10:00:00-03:00</dhEmi><tpAmb>${o.tpAmb ?? "1"}</tpAmb></ide>
<emit><CNPJ>${o.emit}</CNPJ><xNome>${o.emitNome ?? `ISO Fornecedor &amp; Cia ${marca}`}</xNome><xFant>ISO Forn</xFant><enderEmit><xLgr>Rua A</xLgr><nro>1</nro><xMun>Limeira</xMun><UF>SP</UF></enderEmit><IE>123</IE><IEST>999</IEST></emit>
<dest><CNPJ>${o.dest}</CNPJ><xNome>LARDAN</xNome></dest>
${o.itens.map((i, n) => `<det nItem="${n + 1}"><prod><cProd>${i.cod}</cProd><cEAN>${i.ean ?? "SEM GTIN"}</cEAN><xProd><![CDATA[${i.desc}]]></xProd><NCM>71171900</NCM><CFOP>6102</CFOP><uCom>UN</uCom><qCom>${i.q}.0000</qCom><vUnCom>${i.vu.toFixed(4)}</vUnCom><vProd>${(i.q * i.vu).toFixed(2)}</vProd></prod><imposto><vTotTrib>0</vTotTrib></imposto><infAdProd>lote ${n}</infAdProd></det>`).join("")}
<total><ICMSTot><vProd>${tot}</vProd><vFrete>0</vFrete><vDesc>0</vDesc><vNF>${tot}</vNF></ICMSTot></total>
<pag><detPag><tPag>15</tPag><vPag>${tot}</vPag></detPag></pag><infAdic><infCpl>Pedido do cliente</infCpl></infAdic>
</infNFe></NFe><protNFe><infProt><chNFe>${o.chave}</chNFe><cStat>${o.cstat ?? "100"}</cStat><nProt>141260000000001</nProt></infProt></protNFe></nfeProc>`;
}

/** Focus falsa: lista paginada por versão, XML por chave, consulta e ciência. */
function focusFalsa(docs: DocFocus[], xmls: Map<string, string>) {
  const chamadas = { baixar: [] as string[], ciencia: [] as string[], confirmacao: [] as string[], listar: 0 };
  const t: TransporteRecebidas = {
    async listar(_c, versao) { chamadas.listar += 1; const d = docs.filter((x) => x.versao > versao).sort((a, b) => a.versao - b.versao).slice(0, 100); return { docs: d, maxVersao: Math.max(versao, ...d.map((x) => x.versao)) }; },
    async baixarXml(_c, ch) { chamadas.baixar.push(ch); const d = docs.find((x) => x.chave === ch); return d?.completa ? xmls.get(ch) ?? null : null; },
    async consultar(_c, ch) { const d = docs.find((x) => x.chave === ch); return d ? { completa: d.completa, manifestacao: d.manifestacao, situacao: d.situacao } : null; },
    async manifestarCiencia(_c, ch) {
      chamadas.ciencia.push(ch);
      const d = docs.find((x) => x.chave === ch);
      if (d) { d.manifestacao = "ciencia"; if (xmls.has(ch)) d.completa = true; }   // a Focus libera o XML após a ciência
      return { ok: true, mensagem: '{"status":"ok","protocolo":"141260000000099"}' };
    },
    async confirmarOperacao(_c, ch) {
      chamadas.confirmacao.push(ch);
      const d = docs.find((x) => x.chave === ch);
      if (d) { d.manifestacao = "confirmacao"; if (xmls.has(ch)) d.completa = true; }   // a confirmação também libera o XML
      return { ok: true, mensagem: '{"status_sefaz":"135","status":"evento_registrado","protocolo":"141260000000100"}' };
    },
  };
  return { t, chamadas };
}
const depsBanco = (t: TransporteRecebidas, ultVersao: number, ator: string) => ({
  transporte: t, cnpj: LARDAN, ultVersao, ator,
  gravar: async (carga: Record<string, unknown>) => { const r = await rpcServico<{ novo: boolean; completada: boolean }>("nfe_recebida_gravar", { _p: carga }); if (r.erro) throw new Error(r.erro); return r.dados; },
  registrarManifestacao: async (m: Record<string, unknown>) => { const r = await rpcServico("nfe_manifestacao_registrar", { _p: m }); if (r.erro) throw new Error(r.erro); },
  aguardandoXml: async () => (await rpcServico<{ chave: string; manifestada: boolean }[]>("nfe_aguardando_xml", { _limite: 200 })).dados ?? [],
  chavesCompletas: async (ch: string[]) => new Set((await rpcServico<string[]>("nfe_chaves_completas", { _chaves: ch })).dados ?? []),
});

let master: Conta, estoquista: Conta, consultora: Conta;
let local = "", prodRef = "", varRef = "", prodLivre = "", varLivre = "";
const nA = seqNf++, nB = seqNf++, nC = seqNf++, nD = seqNf++, nE = seqNf++;
const chA = chave(FORN, nA), chB = chave(FORN, nB), chC = chave(FORN, nC), chD = chave(OUTRO_FORN, nD), chE = chave(FORN, nE);
const REF = `ANEL-${marca}`.toUpperCase();
const docsFocus: DocFocus[] = [];
const xmls = new Map<string, string>();
const base = (ch: string, versao: number, completa: boolean, extra: Partial<DocFocus> = {}): DocFocus =>
  ({ chave: ch, versao, completa, manifestacao: completa ? "ciencia" : null, situacao: "autorizada", emitente_nome: "ISO Fornecedor", emitente_cnpj: FORN, valor_total: 10, data_emissao: "2026-11-20", ...extra });
const custoProd = async (id: string) => (await um<{ c: number | null }>("select cost_price_cents c from products where id=$1", [id])).c;
const saldo = async (v: string) => Number((await um<{ q: string }>("select coalesce(sum(quantity),0) q from stock_balances where variant_id=$1 and location_id=$2", [v, local])).q);
let pedidoId = "", notaA = "";
type Item = { id: string; descricao: string; quantidade: number; qtd_recebida: number; custo_unit_cents: number | null; variant_id: string | null; nfe_codigo: string | null; nfe_valor_unit_cents: number | null };
type Pedido = { id: string; codigo: string; status: string; itens: Item[]; fornecedor: { id: string; nome: string; cnpj: string } | null; totais: Record<string, number>; ve_custo: boolean };

beforeAll(async () => {
  master = await criarConta({ nome: `pc-master-${marca}`, papeis: ["master"], comParty: true });
  estoquista = await criarConta({ nome: `pc-est-${marca}`, papeis: ["estoque"], comParty: true });
  consultora = await criarConta({ nome: `pc-cons-${marca}`, papeis: ["consultora"], comParty: true });
  local = await criarDeposito(`pc-${marca}`);
  prodRef = (await um<{ id: string }>("insert into products(name,slug,status,price_cents,cost_price_cents,supplier_reference) values($1,$2,'rascunho',8990,1500,$3) returning id",
    [`ISO Anel Ref ${marca}`, `iso-anel-ref-${marca}`, REF])).id;
  varRef = (await um<{ id: string }>("select id from product_variants where product_id=$1", [prodRef])).id;
  prodLivre = (await um<{ id: string }>("insert into products(name,slug,status,price_cents,cost_price_cents) values($1,$2,'rascunho',5990,null) returning id",
    [`ISO Brinco Livre ${marca}`, `iso-brinco-livre-${marca}`])).id;
  varLivre = (await um<{ id: string }>("select id from product_variants where product_id=$1", [prodLivre])).id;
  // A: completa (3 itens; 1º casa pela referência do fornecedor) · B: resumo → ciência → completa na repescagem
  // C: resumo cancelado · D: para outro CNPJ · E: XML com protocolo rejeitado (segura o cursor)
  xmls.set(chA, xmlNota({ chave: chA, emit: FORN, dest: LARDAN, nNF: nA, itens: [
    { cod: REF.toLowerCase(), desc: "ANEL FOLH 18K", q: 10, vu: 0.45 }, { cod: "BR-77", desc: "BRINCO ARGOLA", q: 4, vu: 0.3, ean: "7891234567895" }, { cod: "COL-9", desc: "COLAR ELO", q: 2, vu: 1.2 }] }));
  xmls.set(chB, xmlNota({ chave: chB, emit: FORN, dest: LARDAN, nNF: nB, itens: [{ cod: "BR-77", desc: "BRINCO ARGOLA", q: 6, vu: 0.3 }] }));
  xmls.set(chD, xmlNota({ chave: chD, emit: OUTRO_FORN, dest: "11111111000191", nNF: nD, itens: [{ cod: "X", desc: "X", q: 1, vu: 1 }] }));
  xmls.set(chE, xmlNota({ chave: chE, emit: FORN, dest: LARDAN, nNF: nE, cstat: "110", itens: [{ cod: "X", desc: "X", q: 1, vu: 1 }] }));
  const v0 = Number((await um<{ v: string }>("select ult_versao v from nfe_sync_estado")).v);
  docsFocus.push(base(chA, v0 + 1, true), base(chB, v0 + 2, false), base(chC, v0 + 3, false, { situacao: "cancelada" }),
    base(chD, v0 + 4, true, { emitente_cnpj: OUTRO_FORN }), base(chE, v0 + 5, true), );
});

describe("0462 — XML da nota", () => {
  test("lê todos os itens com perfeição (CDATA, nItem, EAN SEM GTIN, IEST e detPag não confundem)", () => {
    const n = lerXmlNfe(xmls.get(chA)!);
    expect(n.chave).toBe(chA);
    expect(n.itens.map((i) => [i.numero, i.codigo, i.descricao, i.quantidade, i.valor_unitario])).toEqual([
      [1, REF.toLowerCase(), "ANEL FOLH 18K", 10, 0.45], [2, "BR-77", "BRINCO ARGOLA", 4, 0.3], [3, "COL-9", "COLAR ELO", 2, 1.2]]);
    expect(n.itens[0]!.ean).toBeNull();
    expect(n.itens[1]!.ean).toBe("7891234567895");
    expect(n.itens[0]!.info_adicional).toBe("lote 0");
    expect(n.emitente.inscricao_estadual).toBe("123");              // não pega o IEST
    expect(n.emitente_nome).toBe(`ISO Fornecedor & Cia ${marca}`);
    expect(n.valor_total).toBe(8.1);
    expect(n.destinatario_cnpj).toBe(LARDAN);
    expect(n.validacao.autorizada).toBe(true);
  });
  test("recusa chave adulterada, chave de outro emitente e nota não autorizada", () => {
    const x = xmls.get(chA)!;
    const ruim = chA.slice(0, 43) + ((Number(chA[43]) + 1) % 10);
    expect(() => lerXmlNfe(x.replace(`NFe${chA}`, `NFe${ruim}`))).toThrow(ErroXmlNfe);
    expect(() => lerXmlNfe(x.replace(`<CNPJ>${FORN}</CNPJ>`, `<CNPJ>${OUTRO_FORN}</CNPJ>`))).toThrow(/não pertence ao emitente/);
    expect(() => lerXmlNfe(xmls.get(chE)!)).toThrow(/não autorizada/);
    expect(() => lerXmlNfe("<resNFe><chNFe>1</chNFe></resNFe>")).toThrow(/infNFe/);
  });
});

describe("0462 — Sincronização com a SEFAZ (Focus falsa, banco real)", () => {
  test("puxa as notas, manda a ciência, completa na repescagem, ignora outro CNPJ e segura o cursor no XML defeituoso", async () => {
    const v0 = Number((await um<{ v: string }>("select ult_versao v from nfe_sync_estado")).v);
    const { t, chamadas } = focusFalsa(docsFocus, xmls);
    const r = await sincronizarNotasRecebidas(depsBanco(t, v0, master.uid!));
    expect(r.importados).toBe(1);                       // A
    expect(r.resumos).toBe(2);                          // B e C entram aguardando
    expect(r.completadas).toBe(1);                      // B completou depois da ciência
    expect(r.ignoradas).toBe(1);                        // D
    expect(chamadas.ciencia).toEqual([chB]);            // cancelada não recebe ciência
    expect(r.status).toBe("parcial");
    expect(r.erros.join(" ")).toContain(chE);
    expect(r.ultVersao).toBe(v0 + 4);                   // parou antes do E
    const linhas = (await adm.unsafe("select chave, status, completa, situacao, jsonb_array_length(itens) n from nfe_recebidas where chave = any($1) order by chave", [[chA, chB, chC, chD, chE]])) as { chave: string; status: string; completa: boolean; situacao: string; n: number }[];
    const por = Object.fromEntries(linhas.map((l) => [l.chave, l]));
    expect(por[chA]).toMatchObject({ status: "nova", completa: true, n: 3 });
    expect(por[chB]).toMatchObject({ status: "nova", completa: true, n: 1 });
    expect(por[chC]).toMatchObject({ status: "aguardando_xml", completa: false, situacao: "cancelada" });
    expect(por[chD]).toBeUndefined();
    expect(por[chE]).toBeUndefined();
    expect(Number((await um<{ n: string }>("select count(*) n from nfe_manifestacoes where chave=$1 and status='enviada'", [chB])).n)).toBe(1);
    // segunda rodada: nada novo e nenhum XML baixado de novo
    const s2 = focusFalsa(docsFocus, xmls);
    const r2 = await sincronizarNotasRecebidas(depsBanco(s2.t, r.ultVersao, master.uid!));
    expect(r2.importados + r2.resumos + r2.completadas).toBe(0);
    expect(s2.chamadas.baixar).not.toContain(chA);
    expect(s2.chamadas.ciencia).toEqual([]);
    notaA = (await um<{ id: string }>("select id from nfe_recebidas where chave=$1", [chA])).id;
  }, 60000);

  test("trava de sessão: duas sincronizações ao mesmo tempo não; encerrar só com a chave da sessão", async () => {
    const a = await rpc<{ nonce: string; log_id: string }>(master, "nfe_sync_abrir");
    expect(a.erro).toBeNull();
    expect((await rpc(master, "nfe_sync_abrir")).erro).toContain("andamento");
    expect((await rpcServico("nfe_sync_encerrar", { _p: { nonce: crypto.randomUUID() } })).erro).toContain("inválida");
    expect((await rpcServico("nfe_sync_encerrar", { _p: { nonce: a.dados.nonce, status: "sucesso", mensagem: "ok", ult_versao: 0 } })).erro).toBeNull();
    expect((await rpc(consultora, "nfe_sync_abrir")).ok).toBe(false);
    expect((await rpc(master, "nfe_recebida_gravar", { _p: { chave: chA } })).ok).toBe(false);    // só o servidor grava
  });

  test("ciência recusada pela SEFAZ por prazo (596): não conta como enviada, avisa para pedir o XML e não tenta de novo", async () => {
    // a Focus responde HTTP 200 mesmo quando a SEFAZ rejeita o evento
    expect(lerRespostaCiencia(true, '{"status_sefaz":"596","mensagem_sefaz":"Rejeicao: Evento apresentado apos o prazo permitido para o evento: [10 dias]","status":"erro_autorizacao"}'))
      .toMatchObject({ ok: false, foraDoPrazo: true });
    expect(lerRespostaCiencia(true, '{"status_sefaz":"135","mensagem_sefaz":"Evento registrado e vinculado a NF-e","status":"evento_registrado"}').ok).toBe(true);
    expect(lerRespostaCiencia(true, '{"status_sefaz":"573","mensagem_sefaz":"Rejeicao: Duplicidade de evento"}').ok).toBe(true);
    expect(lerRespostaCiencia(true, '{"status_sefaz":"217","mensagem_sefaz":"Rejeicao: NF-e nao consta na base de dados da SEFAZ"}').ok).toBe(false);

    const chV = chave(FORN, seqNf++);
    const v0 = Number((await um<{ v: string }>("select ult_versao v from nfe_sync_estado")).v);
    const velha: DocFocus[] = [base(chV, v0 + 1, false, { data_emissao: "2026-10-01" })];
    const f = focusFalsa(velha, new Map());
    f.t.manifestarCiencia = async (_c, ch) => { f.chamadas.ciencia.push(ch); return { ok: false, foraDoPrazo: true, mensagem: "Rejeicao: Evento apresentado apos o prazo permitido para o evento: [10 dias]" }; };
    const r1 = await sincronizarNotasRecebidas(depsBanco(f.t, v0, master.uid!));
    expect(r1.manifestadas).toBe(0);
    expect(r1.foraDoPrazo).toBe(1);
    expect(r1.mensagem).toContain("Confirmar recebimento e buscar XML");
    expect(r1.mensagem).not.toContain("ciência(s) enviada(s)");
    expect((await um<{ s: string }>("select status s from nfe_manifestacoes where chave=$1", [chV])).s).toBe("fora_do_prazo");
    const id = (await um<{ id: string }>("select id from nfe_recebidas where chave=$1", [chV])).id;
    const d = await rpc<{ ciencia: { status: string } | null; completa: boolean }>(master, "nfe_recebida_detalhe", { _id: id });
    expect(d.dados.completa).toBe(false);
    expect(d.dados.ciencia?.status).toBe("fora_do_prazo");
    // segundo clique: a nota segue aguardando, mas a ciência não é reenviada
    await sincronizarNotasRecebidas(depsBanco(f.t, r1.ultVersao, master.uid!));
    expect(f.chamadas.ciencia).toEqual([chV]);
  });

  test("nota fora do prazo da ciência: confirmar o recebimento registra a confirmação, baixa o XML e completa a nota", async () => {
    const nC = seqNf++;
    const chC = chave(FORN, nC);
    const v0 = Number((await um<{ v: string }>("select ult_versao v from nfe_sync_estado")).v);
    const xs = new Map<string, string>([[chC, xmlNota({ chave: chC, emit: FORN, dest: LARDAN, nNF: nC, itens: [{ cod: "AN-9", desc: "ANEL LISO", q: 4, vu: 0.5 }] })]]);
    const f = focusFalsa([base(chC, v0 + 1, false, { data_emissao: "2026-11-19" })], xs);
    f.t.manifestarCiencia = async (_c, ch) => { f.chamadas.ciencia.push(ch); return { ok: false, foraDoPrazo: true, mensagem: "Rejeicao: [10 dias]" }; };
    const r1 = await sincronizarNotasRecebidas(depsBanco(f.t, v0, master.uid!));
    expect(r1.foraDoPrazo).toBe(1);
    const id = (await um<{ id: string }>("select id from nfe_recebidas where chave=$1", [chC])).id;
    // a sincronização nunca confirma sozinha
    expect(f.chamadas.confirmacao).toEqual([]);

    const dep = depsBanco(f.t, v0, master.uid!);
    const c = await confirmarRecebimentoNota({ transporte: f.t, cnpj: LARDAN, chave: chC, ator: master.uid!, gravar: dep.gravar, registrarManifestacao: dep.registrarManifestacao, esperar: async () => {} });
    expect(c).toMatchObject({ confirmada: true, xml: true });
    expect(f.chamadas.confirmacao).toEqual([chC]);
    expect((await um<{ t: string; s: string }>("select tipo t, status s from nfe_manifestacoes where chave=$1 order by created_at desc limit 1", [chC]))).toMatchObject({ t: "confirmacao", s: "enviada" });
    const d = await rpc<{ completa: boolean; status: string; itens: unknown[] }>(master, "nfe_recebida_detalhe", { _id: id });
    expect(d.dados.completa).toBe(true);
    expect(d.dados.status).toBe("nova");
    expect(d.dados.itens.length).toBe(1);

    // SEFAZ recusa a confirmação: nada é gravado como completo e a pessoa é avisada
    const chR = chave(FORN, seqNf++);
    const fr = focusFalsa([], new Map());
    fr.t.confirmarOperacao = async () => ({ ok: false, mensagem: "SEFAZ 217: Rejeicao: NF-e nao consta na base de dados da SEFAZ" });
    const cr = await confirmarRecebimentoNota({ transporte: fr.t, cnpj: LARDAN, chave: chR, ator: master.uid!, gravar: dep.gravar, registrarManifestacao: dep.registrarManifestacao, esperar: async () => {} });
    expect(cr).toMatchObject({ confirmada: false, xml: false });
    expect(fr.chamadas.baixar).toEqual([]);
    // confirmada, mas o XML ainda não saiu: avisa para sincronizar depois
    const chS = chave(FORN, seqNf++);
    const fs = focusFalsa([base(chS, v0 + 9, false)], new Map());
    const cs = await confirmarRecebimentoNota({ transporte: fs.t, cnpj: LARDAN, chave: chS, ator: master.uid!, gravar: dep.gravar, registrarManifestacao: dep.registrarManifestacao, tentativas: 2, esperar: async () => {} });
    expect(cs).toMatchObject({ confirmada: true, xml: false });
    expect(cs.mensagem).toContain("Sincronizar");
  });

  test("0466 — data de corte 30/11: nota anterior não entra, não recebe ciência nem baixa XML; a de 30/11 em diante entra", async () => {
    const nSD = seqNf++;
    const chAnt = chave(FORN, seqNf++), chResumoAnt = chave(FORN, seqNf++), chDia = chave(FORN, seqNf++), chSemData = chave(FORN, nSD);
    const v0 = Number((await um<{ v: string }>("select ult_versao v from nfe_sync_estado")).v);
    const docs: DocFocus[] = [
      base(chAnt, v0 + 1, true, { data_emissao: "2026-11-29" }),          // completa, um dia antes do corte
      base(chResumoAnt, v0 + 2, false, { data_emissao: "2026-11-27" }),   // resumo antigo
      base(chDia, v0 + 3, false, { data_emissao: "2026-11-30" }),         // resumo do próprio dia do corte
      base(chSemData, v0 + 4, true, { data_emissao: null }),              // sem data na lista: vale a data do XML (20/11)
    ];
    const xs = new Map<string, string>([[chSemData, xmlNota({ chave: chSemData, emit: FORN, dest: LARDAN, nNF: nSD, itens: [{ cod: "X", desc: "X", q: 1, vu: 1 }] })]]);
    const f = focusFalsa(docs, xs);
    const r = await sincronizarNotasRecebidas({ ...depsBanco(f.t, v0, master.uid!), dataCorte: "2026-11-30" });
    expect(r.antigas).toBe(3);
    expect(r.resumos).toBe(1);
    expect(r.importados).toBe(0);
    expect(r.mensagem).toContain("3 anterior(es) a 30/11/2026");
    expect(f.chamadas.ciencia).toEqual([chDia]);
    expect(f.chamadas.baixar).not.toContain(chAnt);
    expect(r.ultVersao).toBe(v0 + 4);                                      // o cursor anda: as antigas não voltam
    const gravadas = ((await adm.unsafe("select chave from nfe_recebidas where chave = any($1)", [[chAnt, chResumoAnt, chDia, chSemData]])) as { chave: string }[]).map((x) => x.chave);
    expect(gravadas).toEqual([chDia]);
    expect((await um<{ d: string }>("select data_corte::text d from nfe_sync_estado")).d).toBe("2026-11-30");
  });

  test("0467 — sincronização automática: só o servidor abre, sem usuário, com a mesma trava e a data de corte", async () => {
    expect((await rpc(master, "nfe_sync_abrir_servico")).ok).toBe(false);
    const a = await rpcServico<{ nonce: string; log_id: string; data_corte: string }>("nfe_sync_abrir_servico");
    expect(a.erro).toBeNull();
    expect(a.dados.data_corte).toBe("2026-11-30");
    expect((await rpcServico("nfe_sync_abrir_servico")).erro).toContain("andamento");
    expect((await rpc(master, "nfe_sync_abrir")).erro).toContain("andamento");
    expect((await um<{ por: string | null }>("select por from nfe_sync_log where id=$1", [a.dados.log_id])).por).toBeNull();
    expect((await rpcServico("nfe_sync_encerrar", { _p: { nonce: a.dados.nonce, status: "sucesso", mensagem: "ok", ult_versao: 0 } })).erro).toBeNull();
  });

  test("lista e detalhe: itens do XML com sugestão de produto (referência do fornecedor); consultora não vê", async () => {
    const l = await rpc<{ linhas: { id: string; status: string; itens: number }[]; totais: Record<string, number> }>(master, "nfe_recebidas_lista", { _busca: String(nA) });
    expect(l.erro).toBeNull();
    expect(l.dados.linhas.find((x) => x.id === notaA)?.itens).toBe(3);
    const d = await rpc<{ itens: { codigo: string; sugestao: { variant_id: string; como: string } | null }[]; tem_xml: boolean }>(master, "nfe_recebida_detalhe", { _id: notaA });
    expect(d.dados.tem_xml).toBe(true);
    expect(d.dados.itens[0]!.sugestao).toMatchObject({ variant_id: varRef, como: "referencia_fornecedor" });
    expect(d.dados.itens[1]!.sugestao).toBeNull();
    const x = await rpc<string>(master, "nfe_recebida_xml", { _id: notaA });
    expect(x.dados).toContain(chA);
    expect((await rpc(consultora, "nfe_recebidas_lista", {})).ok).toBe(false);
  });

  test("campo Fornecedor do pedido: lista por rotina protegida (estoque vê, consultora não)", async () => {
    const id = (await um<{ id: string }>("insert into suppliers(name, tax_id) values($1,$2) returning id", [`ISO Forn Lista ${marca}`, OUTRO_FORN])).id;
    const l = await rpc<{ id: string; name: string; tax_id: string | null }[]>(estoquista, "compras_fornecedores");
    expect(l.erro).toBeNull();
    expect(l.dados.find((x) => x.id === id)).toMatchObject({ name: `ISO Forn Lista ${marca}`, tax_id: OUTRO_FORN });
    await adm.unsafe("update suppliers set is_active=false where id=$1", [id]);
    expect((await rpc<{ id: string }[]>(estoquista, "compras_fornecedores")).dados.some((x) => x.id === id)).toBe(false);
    expect((await rpc(consultora, "compras_fornecedores")).ok).toBe(false);
  });
});

describe("0462 — Pedido de compra", () => {
  test("da nota: fornecedor criado pelo CNPJ, um item por item da nota, 1º já vinculado com o custo atual; clique repetido devolve o mesmo", async () => {
    const r = await rpc<Pedido>(master, "pedido_compra_da_nota", { _nfe: notaA });
    expect(r.erro).toBeNull();
    pedidoId = r.dados.id;
    expect(r.dados.codigo).toMatch(/^PC-\d{5}$/);
    expect(r.dados.status).toBe("rascunho");
    expect(r.dados.fornecedor?.cnpj).toBe(FORN);
    expect(r.dados.itens.map((i) => [i.nfe_codigo, i.quantidade, i.variant_id, i.custo_unit_cents, i.nfe_valor_unit_cents])).toEqual([
      [REF.toLowerCase(), 10, varRef, 1500, 45], ["BR-77", 4, null, null, 30], ["COL-9", 2, null, null, 120]]);
    expect(r.dados.itens[0]!.descricao).toContain("ISO Anel Ref");
    const again = await rpc<Pedido>(master, "pedido_compra_da_nota", { _nfe: notaA });
    expect(again.dados.id).toBe(pedidoId);
    expect((await um<{ s: string }>("select status s from nfe_recebidas where id=$1", [notaA])).s).toBe("em_pedido");
    expect((await rpc(master, "nfe_recebida_ignorar", { _id: notaA, _motivo: "teste" })).erro).toContain("pedido");
  });

  test("Daniel corrige a nota: nome, quantidade e custo real; vincula ao estoque e cria produto novo", async () => {
    const p = (await rpc<Pedido>(master, "pedido_compra_detalhe", { _id: pedidoId })).dados;
    const [i1, i2, i3] = p.itens;
    const s = await rpc<Pedido>(master, "pedido_compra_salvar", { _p: { id: pedidoId, local_id: local, itens: [
      { id: i1!.id, variant_id: varRef, descricao: "Anel folheado 18k", quantidade: 30, custo_unit_cents: 2000 },
      { id: i2!.id, variant_id: varLivre, descricao: "Brinco argola", quantidade: 12, custo_unit_cents: 900 },
      { id: i3!.id, variant_id: null, descricao: "Colar elo", quantidade: 5, custo_unit_cents: 4000 }] } });
    expect(s.erro).toBeNull();
    expect(s.dados.totais["sem_produto"]).toBe(1);
    expect(s.dados.totais["valor_cents"]).toBe(30 * 2000 + 12 * 900 + 5 * 4000);
    // produto novo direto do item (rascunho de catálogo, revisão pendente, referência do fornecedor = código da nota)
    const n = await rpc<Pedido>(master, "pedido_compra_item_novo_produto", { _item: i3!.id, _p: { nome: `ISO Colar Elo ${marca}`, preco_cents: 12990 } });
    expect(n.erro).toBeNull();
    const novo = n.dados.itens.find((x) => x.id === i3!.id)!;
    expect(novo.variant_id).not.toBeNull();
    const pr = await um<{ status: string; requires_catalog_review: boolean; supplier_reference: string; supplier_id: string }>(
      "select p.status::text status, p.requires_catalog_review, p.supplier_reference, p.supplier_id from products p join product_variants v on v.product_id=p.id where v.id=$1", [novo.variant_id]);
    expect(pr).toMatchObject({ status: "rascunho", requires_catalog_review: true, supplier_reference: "COL-9", supplier_id: p.fornecedor!.id });
    // estoquista edita mas não vê custo e não cria produto
    const e = await rpc<Pedido>(estoquista, "pedido_compra_detalhe", { _id: pedidoId });
    expect(e.dados.ve_custo).toBe(false);
    expect(e.dados.itens[0]!.custo_unit_cents).toBeNull();
    expect((await rpc(estoquista, "pedido_compra_item_novo_produto", { _item: i1!.id, _p: { nome: "X X X" } })).erro).toContain("produto");
    const conf = await rpc<Pedido>(master, "pedido_compra_confirmar", { _id: pedidoId });
    expect(conf.dados.status).toBe("aguardando");
  });

  test("conferir chegada parcial: entra no estoque, grava o custo médio, repete sem duplicar; sem custo ou sem produto não entra", async () => {
    const p = (await rpc<Pedido>(master, "pedido_compra_detalhe", { _id: pedidoId })).dados;
    const [i1, i2] = p.itens;
    const antes = await saldo(varRef);
    const chaveR = crypto.randomUUID();
    const r = await rpc<Pedido>(master, "pedido_compra_receber", { _pedido: pedidoId, _local: local, _itens: [{ item_id: i1!.id, quantidade: 10 }], _chave: chaveR, _nota: null, _concluir: false });
    expect(r.erro).toBeNull();
    expect(r.dados.status).toBe("parcial");
    expect(await saldo(varRef)).toBe(antes + 10);
    expect(await custoProd(prodRef)).toBe(2000);         // sem peças antes: custo = 20,00
    const mov = await um<{ kind: string; reason_code: string; reference: string; unit_cost_cents: number }>(
      "select kind::text, reason_code, reference, unit_cost_cents from stock_movements where idempotency_key like $1", [`pedido_compra:${chaveR}:%`]);
    expect(mov).toMatchObject({ kind: "entrada", reason_code: "compra", reference: p.codigo, unit_cost_cents: 2000 });
    const comp = await um<{ n: string; nota: string }>("select count(*) n, max(nota_numero) nota from produto_compras where product_id=$1 and tipo='compra' and estornada_em is null", [prodRef]);
    expect(Number(comp.n)).toBe(1);
    expect(comp.nota).toBe(`NF ${nA}`);
    // mesmo clique de novo: nada muda
    await rpc(master, "pedido_compra_receber", { _pedido: pedidoId, _local: local, _itens: [{ item_id: i1!.id, quantidade: 10 }], _chave: chaveR, _nota: null, _concluir: false });
    expect(await saldo(varRef)).toBe(antes + 10);
    // segunda chegada com custo diferente: média ponderada (10×20,00 + 20×26,00) ÷ 30 = 24,00
    const r2 = await rpc<Pedido>(master, "pedido_compra_receber", { _pedido: pedidoId, _local: local, _itens: [{ item_id: i1!.id, quantidade: 20, custo_unit_cents: 2600 }, { item_id: i2!.id, quantidade: 12 }], _chave: crypto.randomUUID(), _nota: null, _concluir: false });
    expect(r2.erro).toBeNull();
    expect(await custoProd(prodRef)).toBe(2400);
    expect(await custoProd(prodLivre)).toBe(900);
    expect(await saldo(varLivre)).toBe(12);
    // estoquista não conclui (o recebimento grava custo); consultora nem vê
    expect((await rpc(estoquista, "pedido_compra_receber", { _pedido: pedidoId, _local: local, _itens: [], _chave: crypto.randomUUID(), _nota: null, _concluir: false })).erro).toContain("custo");
    expect((await rpc(consultora, "pedido_compra_detalhe", { _id: pedidoId })).ok).toBe(false);
  }, 60000);

  test("chega o resto: pedido concluído, nota concluída, e a memória vincula sozinho na próxima nota do fornecedor", async () => {
    const p = (await rpc<Pedido>(master, "pedido_compra_detalhe", { _id: pedidoId })).dados;
    const i3 = p.itens[2]!;
    const r = await rpc<Pedido>(master, "pedido_compra_receber", { _pedido: pedidoId, _local: local, _itens: [{ item_id: i3.id, quantidade: 5 }], _chave: crypto.randomUUID(), _nota: null, _concluir: false });
    expect(r.erro).toBeNull();
    expect(r.dados.status).toBe("concluido");
    expect((await um<{ s: string }>("select status s from nfe_recebidas where id=$1", [notaA])).s).toBe("concluida");
    expect((await rpc(master, "pedido_compra_salvar", { _p: { id: pedidoId, observacao: "x" } })).erro).toContain("concluido");
    const notaB = (await um<{ id: string }>("select id from nfe_recebidas where chave=$1", [chB])).id;
    const d = await rpc<{ itens: { sugestao: { variant_id: string; como: string } | null }[] }>(master, "nfe_recebida_detalhe", { _id: notaB });
    expect(d.dados.itens[0]!.sugestao).toMatchObject({ variant_id: varLivre, como: "memoria" });
    const lista = await rpc<{ linhas: { id: string; a_caminho: number; saldo: number }[] }>(master, "estoque_produtos_lista", { _busca: `ISO Anel Ref ${marca}` });
    expect(lista.dados.linhas[0]).toMatchObject({ id: prodRef, a_caminho: 0 });
  }, 60000);

  test("pedido do zero, a caminho, cancelar e concluir com faltas", async () => {
    const forn = (await um<{ id: string }>("select id from suppliers where regexp_replace(coalesce(tax_id,''),'\\D','','g')=$1", [FORN])).id;
    const c = await rpc<Pedido>(estoquista, "pedido_compra_salvar", { _p: { supplier_id: forn, local_id: local, itens: [{ variant_id: varLivre, quantidade: 8 }] } });
    expect(c.erro).toBeNull();
    expect(c.dados.itens[0]!.descricao).toContain("ISO Brinco Livre");
    await rpc(estoquista, "pedido_compra_confirmar", { _id: c.dados.id });
    const l = await rpc<{ linhas: { id: string; a_caminho: number }[] }>(master, "estoque_produtos_lista", { _busca: `ISO Brinco Livre ${marca}` });
    expect(l.dados.linhas[0]!.a_caminho).toBe(8);
    expect((await rpc(estoquista, "pedido_compra_cancelar", { _id: c.dados.id, _motivo: "" })).erro).toContain("motivo");
    expect((await rpc<Pedido>(estoquista, "pedido_compra_cancelar", { _id: c.dados.id, _motivo: "fornecedor sem estoque" })).dados.status).toBe("cancelado");
    // concluir com faltas: chegou 3 de 8
    const f = await rpc<Pedido>(master, "pedido_compra_salvar", { _p: { supplier_id: forn, local_id: local, itens: [{ variant_id: varLivre, quantidade: 8, custo_unit_cents: 1100 }] } });
    const it = f.dados.itens[0]!;
    expect((await rpc(master, "pedido_compra_receber", { _pedido: f.dados.id, _local: local, _itens: [{ item_id: it.id, quantidade: 0 }], _chave: crypto.randomUUID(), _nota: null, _concluir: true })).erro).toContain("Cancelar");
    const fim = await rpc<Pedido & { concluido_com_faltas: boolean }>(master, "pedido_compra_receber", { _pedido: f.dados.id, _local: local, _itens: [{ item_id: it.id, quantidade: 3 }], _chave: crypto.randomUUID(), _nota: "NF 999", _concluir: true });
    expect(fim.erro).toBeNull();
    expect(fim.dados).toMatchObject({ status: "concluido", concluido_com_faltas: true });
    expect((await rpc(master, "pedido_compra_cancelar", { _id: f.dados.id, _motivo: "tarde" })).erro).toContain("concluido");
    // item sem produto não entra no estoque
    const g = await rpc<Pedido>(master, "pedido_compra_salvar", { _p: { supplier_id: forn, itens: [{ descricao: "Peça sem cadastro", quantidade: 2, custo_unit_cents: 500 }] } });
    expect((await rpc(master, "pedido_compra_receber", { _pedido: g.dados.id, _local: local, _itens: [{ item_id: g.dados.itens[0]!.id, quantidade: 2 }], _chave: crypto.randomUUID(), _nota: null, _concluir: false })).erro).toContain("vincule");
    const lista = await rpc<{ linhas: { codigo: string }[]; totais: Record<string, number> }>(master, "pedidos_compra_lista", { _status: "abertos" });
    expect(lista.dados.linhas.some((x) => x.codigo === g.dados.codigo)).toBe(true);
  }, 60000);
});
