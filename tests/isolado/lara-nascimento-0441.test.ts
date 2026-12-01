/**
 * 0441 — A Lara pede a data de nascimento a quem se candidatou antes de o campo ser obrigatório, de ponta a ponta no banco isolado.
 * A Meta é simulada (fetch interceptado); o banco é o de verdade, chamado como o servidor.
 */
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { adm } from "./base";

async function rpcBanco(fn: string, args: Record<string, unknown> = {}) {
  try {
    const nomes = Object.keys(args);
    const vals = nomes.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
    const marcas = nomes.map((k, i) => (args[k] !== null && typeof args[k] === "object" ? `${k} => $${i + 1}::text::jsonb` : `${k} => $${i + 1}`));
    const linhas = (await adm.begin(async (tx) => {
      await tx.unsafe(`set local role service_role`);
      return tx.unsafe(`select x as r from public.${fn}(${marcas.join(", ")}) as x`, vals as never[]);
    })) as { r: unknown }[];
    return { data: fn === "lara_fila_pegar" ? linhas.map((l) => l.r) : (linhas[0]?.r ?? null), error: null };
  } catch (e) {
    return { data: null, error: { message: (e as Error).message } };
  }
}
mock.module(new URL("../../src/integrations/supabase/client.server.ts", import.meta.url).pathname, () => ({ supabaseAdmin: { rpc: rpcBanco } }));
mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: rpcBanco } }));
const leiturasIa: string[] = [];
mock.module("@lovable.dev/ai-gateway", () => ({
  transcribeAudio: async () => ({ text: "" }),
  generateResponse: async (p: { input: string }) => { leiturasIa.push(String(p.input)); throw new Error("sem IA no teste"); },
}));

type Enviada = { to: string; type: string; corpo: Record<string, unknown> };
const enviadas: Enviada[] = [];
const rede: string[] = [];
let modelo = "PENDING";
const fetchOriginal = globalThis.fetch;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let seq = 0;
let fluxo: typeof import("../../src/lib/lara/fluxo.server");
let servidor: typeof import("../../src/lib/lara/nascimento.server");

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
const ultima = () => enviadas[enviadas.length - 1]!;
const textoDa = (e: Enviada) => String((e.corpo["text"] as { body?: string } | undefined)?.body ?? "");
const anosAtras = (n: number) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - n); d.setUTCDate(d.getUTCDate() - 40); return d; };
const br = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
const iso = (d: Date) => d.toISOString().slice(0, 10);

function cpfNovo() {
  const base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (ns: number[]) => { const r = ns.reduce((s, n, i) => s + n * (ns.length + 1 - i), 0) % 11; return r < 2 ? 0 : 11 - r; };
  const d1 = dv(base);
  return [...base, d1, dv([...base, d1])].join("");
}

/** Candidata do site como as antigas: sem data de nascimento, já conversando com a Lara. */
async function candidata(nome: string, o: { nascimento?: string | null } = {}) {
  const st = await um<{ id: string }>(`select id from public.candidatura_stages where key='nova'`);
  const zap = `4397${String(1000000 + Math.floor(Math.random() * 8999999))}`;
  seq += 1;
  const lead = (await um<{ id: string }>(
    `insert into public.leads (full_name, first_name, whatsapp, city, uf, privacy_version, stage_id, protocol, dream, cpf, data_nascimento)
     values ($1,$2,$3,'Maringá','PR','v1',$4,$5,'Viajar',$6,$7::date) returning id`,
    [`${nome} Nasc ${marca}`, nome.toUpperCase(), zap, st.id, `CAP-441-${marca}-${seq}`, cpfNovo(), o.nascimento ?? null])).id;
  await rpcBanco("lara_iniciar", { _lead: lead });
  await fluxo.processarFila(50);
  const wa = `55${zap}`;
  await fluxo.tratarAviso(aviso(wa, "Sim, tenho interesse"));
  return { lead, wa };
}
function aviso(wa: string, texto: string) {
  seq += 1;
  const msg = { from: wa, id: `wamid.in.${marca}.${seq}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: texto } };
  return { entry: [{ changes: [{ field: "messages", value: { messages: [msg] } }] }] };
}
async function testeConcluido(lead: string, semaforo: string) {
  const t = await um<{ id: string }>(
    `insert into public.candidatura_testes (lead_id, token, origem, expira_em, concluido_em, resultado)
     values ($1, encode(gen_random_bytes(32),'hex'), 'site', now() + interval '15 days', now(), $2::text::jsonb) returning id`,
    [lead, JSON.stringify({ semaforo_final: semaforo, ipl: 60, alertas: [] })]);
  await rpcBanco("candidatura_teste_concluido", { _teste: t.id });
}
const consulta = (lead: string, score: number) => rpcBanco("candidatura_credito_registrar", {
  _lead: lead, _http: 200, _origem: "automatica", _usuario: null,
  _resposta: { cabecalho: { protocolo: "p" }, resposta: { score: { classe: "C", faixa: { titulo: "x" }, pontos: score }, protestosPublicos: { qtdProtestos: 0 } } },
});
const conversa = (lead: string) => um<{ estado: string; humano: boolean; humano_motivo: string | null; proxima: string | null }>(
  `select estado, humano, humano_motivo, proxima_acao_em::text proxima from public.lara_conversas where lead_id=$1`, [lead]);
const pedido = (lead: string) => um<{ via: string; tentativas: number; resultado: string }>(
  `select via, tentativas, resultado from public.lara_nascimento_pedidos where lead_id=$1`, [lead]);
const nascimento = async (lead: string) => (await um<{ d: string | null }>(`select data_nascimento::text d from public.leads where id=$1`, [lead])).d;
const situacao = async (lead: string) => (await rpcBanco("lara_nascimento_situacao", { _lead: lead })).data as { pode: boolean; motivo?: string };

beforeAll(async () => {
  process.env["WHATSAPP_TOKEN"] = "teste";
  process.env["WHATSAPP_PHONE_NUMBER_ID"] = "1390805127458885";
  process.env["WHATSAPP_WABA_ID"] = "1464697035038740";
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    rede.push(u);
    if (u.startsWith("https://graph.facebook.com/")) {
      if ((init?.method ?? "GET") === "GET") return json({ data: [{ name: "lara_nascimento_confirmar", status: modelo, language: "pt_BR", category: "UTILITY" }] });
      const corpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      if (corpo["status"] === "read") return json({ success: true });
      enviadas.push({ to: String(corpo["to"]), type: String(corpo["type"]), corpo });
      return json({ messages: [{ id: `wamid.out.${marca}.n${enviadas.length}` }] });
    }
    throw new Error(`rede bloqueada no teste: ${u}`);
  }) as typeof fetch;
  await adm.unsafe(`insert into public.captacao_config (chave, valor) values ('lara_ativa', 'true'::jsonb) on conflict (chave) do update set valor = excluded.valor`);
  // candidatas de outras baterias que também estariam esperando o pedido saem da contagem desta
  await adm.unsafe(`insert into public.lara_nascimento_pedidos (lead_id, via, resultado, respondido_em)
    select c.lead_id, 'texto', 'pessoa', now() from public.lara_conversas c join public.leads l on l.id = c.lead_id
     where l.data_nascimento is null on conflict (lead_id) do nothing`);
  fluxo = await import("../../src/lib/lara/fluxo.server");
  servidor = await import("../../src/lib/lara/nascimento.server");
});
afterAll(async () => {
  globalThis.fetch = fetchOriginal;
  await adm.unsafe(`insert into public.captacao_config (chave, valor) values ('lara_ativa', 'false'::jsonb) on conflict (chave) do update set valor = excluded.valor`);
});

describe("0441: a Lara pede a data de nascimento", () => {
  test("cadastro antigo sem data, teste amarelo e score bom: pede uma vez, grava a data e a candidata segue sozinha, sem nova consulta", async () => {
    const c = await candidata("Jenifer");
    await testeConcluido(c.lead, "amarelo");
    await consulta(c.lead, 642);
    const d1 = (await rpcBanco("captacao_decidir", { _lead: c.lead })).data as { decisao: string; motivos: string[] };
    expect(d1.decisao).toBe("revisao");
    expect(d1.motivos.join(" | ")).toContain("falta a data de nascimento");
    await rpcBanco("captacao_fila_concluir", { _lead: c.lead, _erro: null });

    expect(await servidor.rodarNascimento()).toMatchObject({ pedidos: 1 });
    await fluxo.processarFila(50);
    expect(textoDa(ultima())).toContain("Oi, Jenifer!");
    expect(textoDa(ultima())).toContain("data de nascimento");
    expect(textoDa(ultima())).toContain("dia/mês/ano");
    expect((await conversa(c.lead)).estado).toBe("nascimento");
    expect(await pedido(c.lead)).toMatchObject({ via: "texto", tentativas: 0, resultado: "aguardando" });
    // uma vez só por candidata
    expect(await servidor.rodarNascimento()).toMatchObject({ pedidos: 0 });

    const ia = leiturasIa.length;
    await fluxo.tratarAviso(aviso(c.wa, "31/02/1991"));
    expect(textoDa(ultima())).toContain("Não consegui entender essa data");
    expect(await pedido(c.lead)).toMatchObject({ tentativas: 1, resultado: "aguardando" });
    expect(await nascimento(c.lead)).toBeNull();

    const data = anosAtras(35);
    await fluxo.tratarAviso(aviso(c.wa, `nasci em ${br(data)}`));
    expect(textoDa(ultima())).toContain("Anotei a sua data de nascimento");
    expect(leiturasIa.length).toBe(ia); // a data nunca passa pela IA de leitura
    expect(await nascimento(c.lead)).toBe(iso(data));
    expect(await pedido(c.lead)).toMatchObject({ resultado: "informada" });
    expect(await conversa(c.lead)).toMatchObject({ estado: "teste_feito", humano: false, proxima: null });
    // a regra por idade foi aplicada sobre o score já consultado (uma consulta só) e a decisão voltou para a fila
    expect(await um(`select count(*)::int n, max(resultado) resultado, max(idade) idade, max(score_minimo) minimo from public.candidatura_credito_consultas where lead_id=$1`, [c.lead]))
      .toEqual({ n: 1, resultado: "aprovada_regra", idade: 35, minimo: 520 });
    expect(await um(`select feito_em is null aberta, tentativas from public.captacao_fila where lead_id=$1`, [c.lead])).toEqual({ aberta: true, tentativas: 0 });

    // decisão refeita: teste amarelo não segura; segue para os documentos e a Lara manda o link
    const antes = enviadas.length;
    const d2 = (await rpcBanco("captacao_decidir", { _lead: c.lead })).data as { decisao: string; motivos: string[]; observacoes_teste: string[] };
    expect(d2).toMatchObject({ decisao: "aprovada_automatica", motivos: [], observacoes_teste: ["Semáforo do teste amarelo"] });
    expect((await um<{ k: string }>(`select s.key k from public.leads l join public.candidatura_stages s on s.id=l.stage_id where l.id=$1`, [c.lead])).k).toBe("documentacao");
    await fluxo.processarFila(50);
    expect(enviadas.length).toBe(antes + 1);
    expect((ultima().corpo["template"] as { name: string }).name).toBe("lara_aprovada_documentos");
  });

  test("score abaixo do mínimo da idade informada: fica na Análise do Daniel, com o motivo certo", async () => {
    const c = await candidata("Karla");
    await testeConcluido(c.lead, "verde");
    await consulta(c.lead, 416);
    expect(await servidor.rodarNascimento()).toMatchObject({ pedidos: 1 });
    await fluxo.tratarAviso(aviso(c.wa, br(anosAtras(25)).replace(/\//g, "")));
    expect((await pedido(c.lead)).resultado).toBe("informada");
    const d = (await rpcBanco("captacao_decidir", { _lead: c.lead })).data as { decisao: string; motivos: string[] };
    expect(d).toMatchObject({ decisao: "revisao", motivos: ["Crédito: Score 416 abaixo de 690 (mínimo para 25 anos)."] });
  });

  test("duas datas que não fecham, menor de 18, dúvida e 24 h sem resposta passam para uma pessoa, sem mexer no cadastro", async () => {
    const montar = async (nome: string) => { const c = await candidata(nome); await consulta(c.lead, 700); return c; };
    const errada = await montar("Lia");
    const menor = await montar("Malu");
    const duvida = await montar("Nara");
    const calada = await montar("Olivia");
    expect(await servidor.rodarNascimento()).toMatchObject({ pedidos: 4, vencidos: 0 });

    await fluxo.tratarAviso(aviso(errada.wa, "45/45/1990"));
    expect((await conversa(errada.lead)).humano).toBe(false);
    await fluxo.tratarAviso(aviso(errada.wa, "é 1234"));
    expect(await conversa(errada.lead)).toMatchObject({ estado: "teste_feito", humano: true, humano_motivo: "Não conseguiu informar a data de nascimento pelo WhatsApp" });
    expect(await pedido(errada.lead)).toMatchObject({ resultado: "invalida", tentativas: 2 });

    await fluxo.tratarAviso(aviso(menor.wa, br(anosAtras(16))));
    expect(await conversa(menor.lead)).toMatchObject({ humano: true, humano_motivo: "Informou data de nascimento de menor de 18 anos" });
    expect((await pedido(menor.lead)).resultado).toBe("menor");

    await fluxo.tratarAviso(aviso(duvida.wa, "por que vocês precisam disso?"));
    expect(await conversa(duvida.lead)).toMatchObject({ humano: true, humano_motivo: "Dúvida na confirmação da data de nascimento" });

    await adm.unsafe(`update public.lara_conversas set proxima_acao_em = now() - interval '1 minute' where lead_id = any($1::uuid[])`, [[duvida.lead, calada.lead]]);
    expect(await servidor.rodarNascimento()).toMatchObject({ pedidos: 0, vencidos: 2 });
    expect(await conversa(calada.lead)).toMatchObject({ estado: "teste_feito", humano: true, humano_motivo: "Não respondeu o pedido da data de nascimento em 24 h", proxima: null });
    expect((await pedido(calada.lead)).resultado).toBe("sem_resposta");
    expect((await pedido(duvida.lead)).resultado).toBe("pessoa");

    for (const c of [errada, menor, duvida, calada]) expect(await nascimento(c.lead)).toBeNull();
    // depois disso a Lara fica quieta: a equipe está com a conversa
    const e = enviadas.length;
    await fluxo.tratarAviso(aviso(errada.wa, "05/03/1990"));
    expect(enviadas.length).toBe(e);
    expect(await nascimento(errada.lead)).toBeNull();
  });

  test("não pede a quem já tem a data, a quem ainda não tem score, com o CPF em confirmação, com pessoa atendendo ou candidatura encerrada", async () => {
    const comData = await candidata("Paula", { nascimento: "1990-03-05" });
    await consulta(comData.lead, 700);
    expect(await situacao(comData.lead)).toMatchObject({ pode: false, motivo: "ja_tem" });

    const semScore = await candidata("Quesia");
    expect(await situacao(semScore.lead)).toMatchObject({ pode: false, motivo: "sem_motivo" });
    await rpcBanco("candidatura_credito_registrar", { _lead: semScore.lead, _http: 404, _resposta: { message: "Documento não localizado." }, _origem: "automatica", _usuario: null });
    expect(await situacao(semScore.lead)).toMatchObject({ pode: false, motivo: "sem_motivo" });
    await adm.unsafe(`update public.leads set archived_at = now() where id=$1`, [semScore.lead]); // não deixa pedido de CPF pendente para outras baterias

    const c = await candidata("Rute");
    await consulta(c.lead, 700);
    expect((await situacao(c.lead)).pode).toBe(true);
    await adm.unsafe(`update public.lara_conversas set estado = 'cpf' where lead_id=$1`, [c.lead]);
    expect(await situacao(c.lead)).toMatchObject({ pode: false, motivo: "confirmando_cpf" });
    await adm.unsafe(`update public.lara_conversas set estado = 'teste_feito', humano = true where lead_id=$1`, [c.lead]);
    expect(await situacao(c.lead)).toMatchObject({ pode: false, motivo: "pessoa" });
    await adm.unsafe(`update public.lara_conversas set humano = false, opt_out = true where lead_id=$1`, [c.lead]);
    expect(await situacao(c.lead)).toMatchObject({ pode: false, motivo: "opt_out" });
    await adm.unsafe(`update public.lara_conversas set opt_out = false where lead_id=$1`, [c.lead]);
    await adm.unsafe(`update public.leads set archived_at = now() where id=$1`, [c.lead]);
    expect(await situacao(c.lead)).toMatchObject({ pode: false, motivo: "encerrada" });
    expect(await servidor.rodarNascimento()).toMatchObject({ pedidos: 0 });
  });

  test("fora da janela de 24 h: só pelo modelo aprovado pela Meta", async () => {
    const c = await candidata("Sara");
    await consulta(c.lead, 700);
    await adm.unsafe(`update public.lara_conversas set ultima_entrada_em = now() - interval '30 hours' where lead_id=$1`, [c.lead]);
    modelo = "PENDING";
    expect(await servidor.rodarNascimento(new Date("2026-12-01T10:10:00Z"))).toMatchObject({ pedidos: 0 });
    expect((await conversa(c.lead)).estado).not.toBe("nascimento");
    modelo = "APPROVED";
    expect(await servidor.rodarNascimento(new Date("2026-12-01T10:07:00Z"))).toMatchObject({ pedidos: 0 }); // só confere a Meta de 10 em 10 minutos
    expect(await servidor.rodarNascimento(new Date("2026-12-01T10:20:00Z"))).toMatchObject({ pedidos: 1 });
    await fluxo.processarFila(50);
    expect((ultima().corpo["template"] as { name: string }).name).toBe("lara_nascimento_confirmar");
    expect(await pedido(c.lead)).toMatchObject({ via: "template", resultado: "aguardando" });
    expect((await conversa(c.lead)).estado).toBe("nascimento");
  });

  test("ninguém de fora lê os pedidos nem chama as rotinas", async () => {
    for (const papel of ["anon", "authenticated"]) {
      const como = (sql: string) => adm.begin(async (tx) => { await tx.unsafe(`set local role ${papel}`); return tx.unsafe(sql); });
      await expect(como(`select * from public.lara_nascimento_pedidos limit 1`)).rejects.toThrow();
      await expect(como(`select public.lara_nascimento_resposta(gen_random_uuid(), '1990-03-05')`)).rejects.toThrow();
      await expect(como(`select public.lara_nascimento_pendentes(1)`)).rejects.toThrow();
      await expect(como(`select public.candidatura_credito_reaplicar(gen_random_uuid())`)).rejects.toThrow();
      await expect(como(`select public.captacao_decidir(gen_random_uuid())`)).rejects.toThrow();
    }
  });
});
