/**
 * 0439 — A Lara ouve áudios e pede o CPF de novo, de ponta a ponta no banco isolado.
 * A Meta e a transcrição são simuladas (fetch e módulo interceptados); o banco é o de verdade, chamado como o servidor.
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

const ia = { fala: "" as string | Error, transcricoes: 0, ultimo: null as { model: string; nome: string; language: string | undefined } | null, leituras: [] as string[] };
mock.module("@lovable.dev/ai-gateway", () => ({
  transcribeAudio: async (p: { model: string; file: File; language?: string }) => {
    ia.transcricoes += 1;
    ia.ultimo = { model: p.model, nome: p.file.name, language: p.language };
    if (ia.fala instanceof Error) throw ia.fala;
    return { text: ia.fala };
  },
  generateResponse: async (p: { input: string }) => { ia.leituras.push(String(p.input)); throw new Error("sem IA no teste"); },
}));

type Enviada = { to: string; type: string; corpo: Record<string, unknown> };
const enviadas: Enviada[] = [];
const rede: { url: string; auth: string | null }[] = [];
const midias: Record<string, { url: string; mime_type: string; file_size: number }> = {};
let modeloCpf = "PENDING";
const fetchOriginal = globalThis.fetch;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let seq = 0;
let fluxo: typeof import("../../src/lib/lara/fluxo.server");
let cpfServidor: typeof import("../../src/lib/lara/cpf.server");

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
const ultima = () => enviadas[enviadas.length - 1]!;
const textoDa = (e: Enviada) => String((e.corpo["text"] as { body?: string } | undefined)?.body ?? "");

function cpfNovo() {
  const base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (ns: number[]) => { const r = ns.reduce((s, n, i) => s + n * (ns.length + 1 - i), 0) % 11; return r < 2 ? 0 : 11 - r; };
  const d1 = dv(base);
  return [...base, d1, dv([...base, d1])].join("");
}
const comMascara = (c: string) => `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;

async function candidata(nome: string) {
  const st = await um<{ id: string }>(`select id from public.candidatura_stages where key='nova'`);
  const zap = `4398${String(1000000 + Math.floor(Math.random() * 8999999))}`;
  const cpf = cpfNovo();
  seq += 1;
  const lead = (await um<{ id: string }>(
    `insert into public.leads (full_name, first_name, whatsapp, city, uf, privacy_version, stage_id, protocol, dream, cpf, data_nascimento)
     values ($1,$2,$3,'Maringá','PR','v1',$4,$5,'Viajar',$6,'1985-03-10') returning id`,
    [`${nome} Áudio ${marca}`, nome.toUpperCase(), zap, st.id, `CAP-439-${marca}-${seq}`, cpf])).id;
  await rpcBanco("lara_iniciar", { _lead: lead });
  await fluxo.processarFila(50);
  return { lead, wa: `55${zap}`, cpf, nome: nome.toUpperCase() };
}
function aviso(wa: string, m: { texto?: string; audio?: string }) {
  seq += 1;
  const base = { from: wa, id: `wamid.in.${marca}.${seq}`, timestamp: String(Math.floor(Date.now() / 1000)) };
  const msg = m.audio ? { ...base, type: "audio", audio: { id: m.audio, mime_type: "audio/ogg; codecs=opus", voice: true } } : { ...base, type: "text", text: { body: m.texto ?? "" } };
  return { entry: [{ changes: [{ field: "messages", value: { messages: [msg] } }] }] };
}
const conversa = (lead: string) => um<{ estado: string; humano: boolean; humano_motivo: string | null; proxima: string | null }>(
  `select estado, humano, humano_motivo, proxima_acao_em::text proxima from public.lara_conversas where lead_id=$1`, [lead]);
const pedido = (lead: string) => um<{ via: string; tentativas: number; resultado: string; cpf_antes: string | null; cpf_depois: string | null }>(
  `select via, tentativas, resultado, cpf_antes, cpf_depois from public.lara_cpf_pedidos where lead_id=$1`, [lead]);
const semCpfNaConsulta = (lead: string) => rpcBanco("candidatura_credito_registrar", { _lead: lead, _http: 404, _resposta: { message: "Documento não localizado." }, _origem: "automatica", _usuario: null });
const ultimoAudio = (lead: string) => um<{ tipo: string; texto: string; midia_id: string | null; feito: boolean; tentativas: number; erro: string | null }>(
  `select tipo, texto, midia_id, audio_feito_em is not null feito, audio_tentativas tentativas, audio_erro erro
     from public.lara_mensagens where lead_id=$1 and tipo='audio' order by criado_em desc, id desc limit 1`, [lead]);

beforeAll(async () => {
  process.env["WHATSAPP_TOKEN"] = "teste";
  process.env["WHATSAPP_PHONE_NUMBER_ID"] = "1390805127458885";
  process.env["WHATSAPP_WABA_ID"] = "1464697035038740";
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    rede.push({ url: u, auth: new Headers(init?.headers).get("authorization") });
    if (u.startsWith("https://graph.facebook.com/")) {
      if ((init?.method ?? "GET") === "GET") {
        if (u.includes("/message_templates")) return json({ data: [{ name: "lara_cpf_confirmar", status: modeloCpf, language: "pt_BR", category: "UTILITY" }] });
        const m = midias[u.split("/").pop()!.split("?")[0]!];
        return m ? json(m) : json({ error: { message: "Mídia não existe", code: 100 } }, 400);
      }
      const corpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      if (corpo["status"] === "read") return json({ success: true });
      enviadas.push({ to: String(corpo["to"]), type: String(corpo["type"]), corpo });
      return json({ messages: [{ id: `wamid.out.${marca}.${enviadas.length}` }] });
    }
    if (u.startsWith("https://lookaside.fbsbx.com/")) return new Response(new Uint8Array([79, 103, 103, 83, 0, 2, 0]), { status: 200, headers: { "content-type": "audio/ogg" } });
    throw new Error(`rede bloqueada no teste: ${u}`);
  }) as typeof fetch;
  await adm.unsafe(`insert into public.captacao_config (chave, valor) values ('lara_ativa', 'true'::jsonb) on conflict (chave) do update set valor = excluded.valor`);
  fluxo = await import("../../src/lib/lara/fluxo.server");
  cpfServidor = await import("../../src/lib/lara/cpf.server");
});
afterAll(async () => {
  globalThis.fetch = fetchOriginal;
  await adm.unsafe(`insert into public.captacao_config (chave, valor) values ('lara_ativa', 'false'::jsonb) on conflict (chave) do update set valor = excluded.valor`);
});

describe("0439: a Lara ouve áudio", () => {
  test("áudio vira texto na conversa e o roteiro anda como se ela tivesse escrito", async () => {
    const c = await candidata("Ana");
    midias["MID1"] = { url: "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1", mime_type: "audio/ogg; codecs=opus", file_size: 7 };
    ia.fala = "Sim, tenho interesse! Conheci pelo Instagram.";
    const antes = enviadas.length;
    await fluxo.tratarAviso(aviso(c.wa, { audio: "MID1" }));
    expect(await ultimoAudio(c.lead)).toMatchObject({ tipo: "audio", texto: "Sim, tenho interesse! Conheci pelo Instagram.", midia_id: "MID1", feito: true, tentativas: 1 });
    expect(ia.ultimo).toEqual({ model: "openai/gpt-transcribe", nome: "audio.ogg", language: "pt" });
    expect((await conversa(c.lead)).estado).toBe("msg2");
    expect(enviadas.length).toBe(antes + 1);
    expect(ultima().type).toBe("interactive");
    expect((await um<{ c: string }>(`select como_conheceu c from public.leads where id=$1`, [c.lead])).c).toBe("instagram");
    // o arquivo é baixado só da Meta, com a chave da Meta
    expect(rede.find((r) => r.url.startsWith("https://lookaside.fbsbx.com/"))?.auth).toBe("Bearer teste");
  });

  test("aviso repetido da Meta não transcreve nem responde duas vezes", async () => {
    const c = await candidata("Bia");
    midias["MID2"] = { url: "https://lookaside.fbsbx.com/x?mid=2", mime_type: "audio/ogg", file_size: 7 };
    ia.fala = "Sim, quero sim";
    const a = aviso(c.wa, { audio: "MID2" });
    await fluxo.tratarAviso(a);
    const n = ia.transcricoes; const e = enviadas.length;
    await fluxo.tratarAviso(a);
    expect(ia.transcricoes).toBe(n);
    expect(enviadas.length).toBe(e);
  });

  test("transcrição fora do ar: fica guardado, tenta até 3 vezes e só então pede para escrever", async () => {
    const c = await candidata("Carla");
    midias["MID3"] = { url: "https://lookaside.fbsbx.com/x?mid=3", mime_type: "audio/ogg", file_size: 7 };
    ia.fala = new Error("transcrição fora do ar");
    const e = enviadas.length;
    await fluxo.tratarAviso(aviso(c.wa, { audio: "MID3" }));
    expect(await ultimoAudio(c.lead)).toMatchObject({ texto: "[audio]", feito: false, tentativas: 1 });
    expect(enviadas.length).toBe(e);
    // antes da hora marcada a rotina não pega de novo
    expect(await fluxo.transcreverAudios(3)).toBe(0);
    expect((await ultimoAudio(c.lead)).tentativas).toBe(1);
    for (const esperado of [2, 3]) {
      await adm.unsafe(`update public.lara_mensagens set audio_proxima_em = now() where lead_id=$1 and tipo='audio'`, [c.lead]);
      await fluxo.transcreverAudios(3);
      expect((await ultimoAudio(c.lead)).tentativas).toBe(esperado);
    }
    expect(await ultimoAudio(c.lead)).toMatchObject({ texto: "[audio]", feito: true, erro: "transcrição fora do ar" });
    await fluxo.processarFila(50);
    expect(textoDa(ultima())).toContain("Não consegui entender esse áudio");
    expect((await conversa(c.lead)).estado).toBe("msg1");
  });

  test("segunda tentativa que dá certo segue o roteiro normalmente", async () => {
    const c = await candidata("Dani");
    midias["MID4"] = { url: "https://lookaside.fbsbx.com/x?mid=4", mime_type: "audio/ogg", file_size: 7 };
    ia.fala = new Error("instável");
    await fluxo.tratarAviso(aviso(c.wa, { audio: "MID4" }));
    ia.fala = "não tenho interesse";
    await adm.unsafe(`update public.lara_mensagens set audio_proxima_em = now() where lead_id=$1 and tipo='audio'`, [c.lead]);
    expect(await fluxo.transcreverAudios(3)).toBe(1);
    expect(await ultimoAudio(c.lead)).toMatchObject({ texto: "não tenho interesse", feito: true, erro: null });
    expect((await conversa(c.lead)).estado).toBe("desistiu");
  });

  test("endereço de mídia fora da Meta: nada é baixado e a chave não sai", async () => {
    const c = await candidata("Eva");
    midias["MID5"] = { url: "https://exemplo.com/audio.ogg", mime_type: "audio/ogg", file_size: 7 };
    ia.fala = "sim";
    const n = ia.transcricoes;
    await fluxo.tratarAviso(aviso(c.wa, { audio: "MID5" }));
    expect(rede.some((r) => r.url.startsWith("https://exemplo.com"))).toBe(false);
    expect(ia.transcricoes).toBe(n);
    expect((await ultimoAudio(c.lead)).erro).toBe("Endereço de mídia fora da Meta.");
  });

  test("áudio grande demais não é baixado; número sem candidatura não é transcrito", async () => {
    const c = await candidata("Fabi");
    midias["MID6"] = { url: "https://lookaside.fbsbx.com/x?mid=6", mime_type: "audio/ogg", file_size: 9 * 1024 * 1024 };
    const n = ia.transcricoes;
    await fluxo.tratarAviso(aviso(c.wa, { audio: "MID6" }));
    expect((await ultimoAudio(c.lead)).erro).toBe("Áudio grande demais para transcrever.");
    midias["MID7"] = { url: "https://lookaside.fbsbx.com/x?mid=7", mime_type: "audio/ogg", file_size: 7 };
    const desconhecido = `5543977${String(100000 + Math.floor(Math.random() * 899999))}`;
    await fluxo.tratarAviso(aviso(desconhecido, { audio: "MID7" }));
    expect(ia.transcricoes).toBe(n);
    expect(ultima().to).toBe(desconhecido);
    expect(textoDa(ultima())).toContain("seja-lardan");
  });

  test("Lara desligada: o áudio ainda é transcrito para a equipe ler, mas ninguém responde sozinho", async () => {
    const c = await candidata("Gabi");
    midias["MID8"] = { url: "https://lookaside.fbsbx.com/x?mid=8", mime_type: "audio/ogg", file_size: 7 };
    ia.fala = "Sim, tenho interesse";
    await adm.unsafe(`update public.captacao_config set valor='false'::jsonb where chave='lara_ativa'`);
    const e = enviadas.length;
    try {
      await fluxo.tratarAviso(aviso(c.wa, { audio: "MID8" }));
    } finally {
      await adm.unsafe(`update public.captacao_config set valor='true'::jsonb where chave='lara_ativa'`);
    }
    expect(await ultimoAudio(c.lead)).toMatchObject({ texto: "Sim, tenho interesse", feito: true });
    expect(enviadas.length).toBe(e);
    expect((await conversa(c.lead)).estado).toBe("msg1");
  });
});

describe("0439: a Lara pede o CPF de novo", () => {
  test("CPF não localizado → pede uma vez; número inválido → pede de novo; CPF certo → corrige e refaz a consulta", async () => {
    const c = await candidata("Helena");
    await fluxo.tratarAviso(aviso(c.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(c.lead);
    await rpcBanco("captacao_fila_concluir", { _lead: c.lead, _erro: null });
    expect(await cpfServidor.rodarCpf()).toMatchObject({ pedidos: 1 });
    await fluxo.processarFila(50);
    expect(textoDa(ultima())).toContain("11 números do seu CPF");
    expect(textoDa(ultima())).toContain("Oi, Helena!");
    expect((await conversa(c.lead)).estado).toBe("cpf");
    expect(await pedido(c.lead)).toMatchObject({ via: "texto", tentativas: 0, resultado: "aguardando", cpf_antes: `${c.cpf.slice(0, 3)}.***.***-${c.cpf.slice(9)}` });
    // uma vez só por candidata
    expect(await cpfServidor.rodarCpf()).toMatchObject({ pedidos: 0 });

    const leituras = ia.leituras.length;
    await fluxo.tratarAviso(aviso(c.wa, { texto: "111.111.111-11" }));
    expect(textoDa(ultima())).toContain("não fechou como um CPF válido");
    expect(await pedido(c.lead)).toMatchObject({ tentativas: 1, resultado: "aguardando" });
    expect((await conversa(c.lead)).estado).toBe("cpf");

    const certo = cpfNovo();
    await fluxo.tratarAviso(aviso(c.wa, { texto: `ah, digitei errado! o certo é ${comMascara(certo)}` }));
    expect(textoDa(ultima())).toContain("Corrigi o seu CPF");
    expect((await um<{ d: string }>(`select cpf_digits d from public.leads where id=$1`, [c.lead])).d).toBe(certo);
    expect(await pedido(c.lead)).toMatchObject({ resultado: "corrigido", cpf_depois: `${certo.slice(0, 3)}.***.***-${certo.slice(9)}` });
    expect(await conversa(c.lead)).toMatchObject({ estado: "teste_feito", humano: false, proxima: null });
    // os números do CPF nunca foram para a IA de leitura
    expect(ia.leituras.length).toBe(leituras);
    // a fila da consulta reabre e a consulta antiga não é reaproveitada
    expect(await um(`select feito_em is null aberta, tentativas, erro from public.captacao_fila where lead_id=$1`, [c.lead])).toMatchObject({ aberta: true, tentativas: 0, erro: null });
    const prep = await rpcBanco("candidatura_credito_preparar", { _lead: c.lead, _forcar: false, _usuario: null });
    expect(prep.data).toMatchObject({ pode: true, cpf: certo });
    // histórico e auditoria só com o CPF mascarado
    const aud = await um<{ p: string }>(`select payload::text p from public.audit_logs where action='candidatura.cpf_corrigido_lara' and entity_id=$1`, [c.lead]);
    expect(aud.p).toContain("***");
    expect(aud.p).not.toContain(certo);
    expect(aud.p).not.toContain(c.cpf);

    // a nova consulta também não acha: agora é com uma pessoa, a Lara não pede a segunda vez
    await semCpfNaConsulta(c.lead);
    expect(await cpfServidor.rodarCpf()).toMatchObject({ pedidos: 0 });
    expect((await rpcBanco("lara_cpf_situacao", { _lead: c.lead })).data).toMatchObject({ pode: false, motivo: "ja_pedido" });
    expect((await rpcBanco("candidatura_credito_preparar", { _lead: c.lead, _forcar: false, _usuario: null })).data).toMatchObject({ pode: false, reaproveitar: true });
  });

  test("CPF ditado em áudio também corrige", async () => {
    const c = await candidata("Iara");
    await fluxo.tratarAviso(aviso(c.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(c.lead);
    await cpfServidor.rodarCpf();
    const certo = cpfNovo();
    midias["MID9"] = { url: "https://lookaside.fbsbx.com/x?mid=9", mime_type: "audio/ogg", file_size: 7 };
    ia.fala = `Meu CPF é ${certo.split("").join(" ")}`;
    await fluxo.tratarAviso(aviso(c.wa, { audio: "MID9" }));
    expect((await um<{ d: string }>(`select cpf_digits d from public.leads where id=$1`, [c.lead])).d).toBe(certo);
    expect((await pedido(c.lead)).resultado).toBe("corrigido");
  });

  test("mesmo CPF, CPF de outro cadastro e dois números inválidos passam para uma pessoa, sem mexer no cadastro", async () => {
    const mesmo = await candidata("Julia");
    await fluxo.tratarAviso(aviso(mesmo.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(mesmo.lead);
    const outra = await candidata("Karina");
    await fluxo.tratarAviso(aviso(outra.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(outra.lead);
    const errada = await candidata("Lia");
    await fluxo.tratarAviso(aviso(errada.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(errada.lead);
    expect(await cpfServidor.rodarCpf()).toMatchObject({ pedidos: 3 });
    await fluxo.processarFila(50);

    await fluxo.tratarAviso(aviso(mesmo.wa, { texto: comMascara(mesmo.cpf) }));
    expect(await conversa(mesmo.lead)).toMatchObject({ estado: "teste_feito", humano: true, humano_motivo: "Confirmou o mesmo CPF que a consulta não localizou" });
    expect((await pedido(mesmo.lead)).resultado).toBe("mesmo_cpf");
    expect(ultima().to).toBe(mesmo.wa);
    expect(textoDa(ultima())).toContain("uma pessoa da nossa equipe");

    await fluxo.tratarAviso(aviso(outra.wa, { texto: mesmo.cpf }));
    expect(await conversa(outra.lead)).toMatchObject({ humano: true, humano_motivo: "O CPF informado no WhatsApp já está em outra candidatura ou cadastro" });
    expect((await pedido(outra.lead)).resultado).toBe("duplicado");
    expect((await um<{ d: string }>(`select cpf_digits d from public.leads where id=$1`, [outra.lead])).d).toBe(outra.cpf);

    await fluxo.tratarAviso(aviso(errada.wa, { texto: "12345678900" }));
    expect((await conversa(errada.lead)).humano).toBe(false);
    await fluxo.tratarAviso(aviso(errada.wa, { texto: "é 123456789" }));
    expect(await conversa(errada.lead)).toMatchObject({ estado: "teste_feito", humano: true, humano_motivo: "Mandou um CPF inválido duas vezes" });
    expect(await pedido(errada.lead)).toMatchObject({ resultado: "invalido", tentativas: 2 });
    expect((await um<{ d: string }>(`select cpf_digits d from public.leads where id=$1`, [errada.lead])).d).toBe(errada.cpf);
    // depois disso a Lara fica quieta: a equipe está com a conversa
    const e = enviadas.length;
    await fluxo.tratarAviso(aviso(errada.wa, { texto: cpfNovo() }));
    expect(enviadas.length).toBe(e);
    expect((await um<{ d: string }>(`select cpf_digits d from public.leads where id=$1`, [errada.lead])).d).toBe(errada.cpf);
  });

  test("dúvida no meio do pedido vai para uma pessoa; 24 h sem resposta também", async () => {
    const duvida = await candidata("Mara");
    await fluxo.tratarAviso(aviso(duvida.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(duvida.lead);
    const calada = await candidata("Nina");
    await fluxo.tratarAviso(aviso(calada.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(calada.lead);
    expect(await cpfServidor.rodarCpf()).toMatchObject({ pedidos: 2, vencidos: 0 });

    await fluxo.tratarAviso(aviso(duvida.wa, { texto: "por que vocês precisam disso?" }));
    expect(await conversa(duvida.lead)).toMatchObject({ humano: true, humano_motivo: "Dúvida na confirmação do CPF" });

    await adm.unsafe(`update public.lara_conversas set proxima_acao_em = now() - interval '1 minute' where lead_id = any($1::uuid[])`, [[duvida.lead, calada.lead]]);
    expect(await cpfServidor.rodarCpf()).toMatchObject({ pedidos: 0, vencidos: 2 });
    expect(await conversa(calada.lead)).toMatchObject({ estado: "teste_feito", humano: true, humano_motivo: "Não respondeu o pedido de CPF em 24 h", proxima: null });
    expect((await pedido(calada.lead)).resultado).toBe("sem_resposta");
    expect((await pedido(duvida.lead)).resultado).toBe("pessoa");
    expect((await conversa(duvida.lead)).humano_motivo).toBe("Dúvida na confirmação do CPF");
  });

  test("fora da janela de 24 h: só pelo modelo aprovado pela Meta, conferido de 10 em 10 minutos", async () => {
    const c = await candidata("Olga");
    await fluxo.tratarAviso(aviso(c.wa, { texto: "Sim, tenho interesse" }));
    await adm.unsafe(`update public.lara_conversas set ultima_entrada_em = now() - interval '30 hours' where lead_id=$1`, [c.lead]);
    await semCpfNaConsulta(c.lead);
    const consultas = () => rede.filter((r) => r.url.includes("/message_templates")).length;
    const n = consultas();
    modeloCpf = "PENDING";
    expect(await cpfServidor.rodarCpf(new Date("2026-12-01T10:07:00Z"))).toMatchObject({ pedidos: 0 });
    expect(consultas()).toBe(n);
    expect(await cpfServidor.rodarCpf(new Date("2026-12-01T10:10:00Z"))).toMatchObject({ pedidos: 0 });
    expect(consultas()).toBe(n + 1);
    expect((await conversa(c.lead)).estado).toBe("msg2");
    modeloCpf = "APPROVED";
    expect(await cpfServidor.rodarCpf(new Date("2026-12-01T10:20:00Z"))).toMatchObject({ pedidos: 1 });
    await fluxo.processarFila(50);
    expect(ultima().type).toBe("template");
    expect((ultima().corpo["template"] as { name: string }).name).toBe("lara_cpf_confirmar");
    expect(await pedido(c.lead)).toMatchObject({ via: "template", resultado: "aguardando" });
    expect((await conversa(c.lead)).estado).toBe("cpf");
  });

  test("não pede quando uma pessoa já atende, quando ela pediu para sair, com a Lara desligada ou com a candidatura encerrada", async () => {
    const sit = async (lead: string) => (await rpcBanco("lara_cpf_situacao", { _lead: lead })).data as { pode: boolean; motivo?: string };
    const c = await candidata("Paula");
    await fluxo.tratarAviso(aviso(c.wa, { texto: "Sim, tenho interesse" }));
    await semCpfNaConsulta(c.lead);
    expect((await sit(c.lead)).pode).toBe(true);
    await adm.unsafe(`update public.lara_conversas set humano = true where lead_id=$1`, [c.lead]);
    expect(await sit(c.lead)).toMatchObject({ pode: false, motivo: "pessoa" });
    await adm.unsafe(`update public.lara_conversas set humano = false, opt_out = true where lead_id=$1`, [c.lead]);
    expect(await sit(c.lead)).toMatchObject({ pode: false, motivo: "opt_out" });
    await adm.unsafe(`update public.lara_conversas set opt_out = false where lead_id=$1`, [c.lead]);
    await adm.unsafe(`update public.captacao_config set valor='false'::jsonb where chave='lara_ativa'`);
    try { expect(await sit(c.lead)).toMatchObject({ pode: false, motivo: "lara_desligada" }); }
    finally { await adm.unsafe(`update public.captacao_config set valor='true'::jsonb where chave='lara_ativa'`); }
    await adm.unsafe(`update public.leads set archived_at = now() where id=$1`, [c.lead]);
    expect(await sit(c.lead)).toMatchObject({ pode: false, motivo: "encerrada" });
    expect(await cpfServidor.rodarCpf()).toMatchObject({ pedidos: 0 });
  });

  test("ninguém de fora lê os pedidos nem chama as rotinas", async () => {
    for (const papel of ["anon", "authenticated"]) {
      await expect(adm.begin(async (tx) => { await tx.unsafe(`set local role ${papel}`); return tx.unsafe(`select * from public.lara_cpf_pedidos limit 1`); })).rejects.toThrow();
      await expect(adm.begin(async (tx) => { await tx.unsafe(`set local role ${papel}`); return tx.unsafe(`select public.lara_cpf_resposta(gen_random_uuid(), '1')`); })).rejects.toThrow();
      await expect(adm.begin(async (tx) => { await tx.unsafe(`set local role ${papel}`); return tx.unsafe(`select public.lara_audio_pegar(1, null)`); })).rejects.toThrow();
    }
  });
});
