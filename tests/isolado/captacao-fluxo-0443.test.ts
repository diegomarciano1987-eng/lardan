/**
 * 0443 — Depois da assinatura (Comercial Interno + convite do portal sozinhos), alertas de parada,
 * régua de lembretes da Lara (24 h, 3 dias, 7 dias → Sem retorno) e período "Esta maleta" no app da consultora.
 * Banco isolado, dados sintéticos; nada é enviado de verdade.
 */
import { beforeAll, afterAll, describe, expect, test } from "bun:test";
import { adm, criarConta, isentarDaCaptacao, rpc, type Conta } from "./base";

/** Rotinas "somente servidor": papel de serviço e sem usuário, como o servidor chama. */
const TIPOS: Record<string, string> = { _lead: "uuid", _n: "integer", _assinatura: "uuid", _ja_existia: "boolean", _d: "jsonb", _token_hash: "text",
  _id: "uuid", _ok: "boolean", _erro: "text", _retomar_ok: "boolean", _qualquer_hora: "boolean" };
async function rpcServico<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<{ dados: T | null; erro: string | null }> {
  const nomes = Object.keys(args);
  const valores = nomes.map((n) => (args[n] !== null && typeof args[n] === "object" ? JSON.stringify(args[n]) : args[n]));
  const c = await adm.reserve();
  try {
    await c.unsafe(`set role service_role`);
    await c.unsafe(`select set_config('lardan.test_role','service_role',false), set_config('lardan.test_uid','',false)`);
    const r = (await c.unsafe(`select public.${fn}(${nomes.map((n, i) => `${n} => $${i + 1}::text::${TIPOS[n]}`).join(", ")}) as r`, valores as never[])) as { r: T }[];
    return { dados: r[0]!.r, erro: null };
  } catch (e) {
    return { dados: null, erro: (e as Error).message };
  } finally {
    try { await c.unsafe(`reset role`); await c.unsafe(`select set_config('lardan.test_role','',false)`); } catch { /* */ }
    c.release();
  }
}

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, rep: Conta;
let seq = 0;

function cpfValido() {
  const b = String(100000000 + Math.floor(Math.random() * 899999999)).slice(0, 9).split("").map(Number);
  const dv = (d: number[]) => { const s = d.reduce((a, n, i) => a + n * (d.length + 1 - i), 0) % 11; return s < 2 ? 0 : 11 - s; };
  const d1 = dv(b); return [...b, d1, dv([...b, d1])].join("");
}
const zap = () => `4396${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const hash = () => Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

async function leadAprovada(o: { email?: string | null; diasAprovada?: number } = {}) {
  seq += 1;
  const st = await um<{ id: string }>(`select id from public.candidatura_stages where key='aprovada'`);
  const email = o.email === undefined ? `f${seq}${marca}@ex.com` : o.email;
  const r = await um<{ id: string }>(
    `insert into public.leads (full_name, first_name, whatsapp, city, uf, privacy_version, stage_id, protocol, cpf, email, dream)
     values ($1,'Flu',$2,'Maringá','PR','v1',$3,$4,$5,$6,'Casa') returning id`,
    [`Fluxo ${marca} ${seq} Lima`, zap(), st.id, `FLX-${marca}-${seq}`, cpfValido(), email]);
  await isentarDaCaptacao(r.id);
  await adm.unsafe(`update public.leads set outcome='ganha', won_at=now() - make_interval(days => $2), status='aprovado' where id=$1`, [r.id, o.diasAprovada ?? 0]);
  return r.id;
}
/** Conferida → cadastro criado → contrato pendente na ZapSign (mesmas rotinas do envio real). */
async function comContrato(l: string) {
  await adm.unsafe(`insert into public.captacao_esteira (lead_id, etapa) values ($1,'contrato') on conflict (lead_id) do update set etapa='contrato'`, [l]);
  const conv = await rpcServico<{ party_id: string }>("captacao_esteira_converter", { _lead: l });
  if (conv.erro) throw new Error(conv.erro);
  const party = conv.dados!.party_id;
  const reg = await rpcServico<{ id: string }>("assinatura_registrar", { _d: {
    ambiente: "sandbox", tipo: "contrato", party_id: party, cycle_id: "", rep: "", doc_token: `doc-${marca}-${l.slice(0, 8)}`, signer_token: "s",
    sign_url: `https://app.zapsign.com.br/verificar/tok${l.slice(0, 8)}`, status: "pendente", titulo: "Contrato", texto_hash: "h", valor_cents: "", whatsapp: true, ator: "", substitui: "" } });
  if (reg.erro) throw new Error(reg.erro);
  const r = await rpcServico("captacao_esteira_contrato_registrar", { _lead: l, _assinatura: reg.dados!.id, _ja_existia: false });
  if (r.erro) throw new Error(r.erro);
  return { party, assinatura: reg.dados!.id };
}
const assinar = (ass: string) => adm.unsafe(`update public.assinaturas_digitais set status='assinado', assinado_em=now() where id=$1`, [ass]);
type Pos = { lead: string; convidar: boolean; motivo: string | null; interno: boolean; email: string | null };
const posAssinatura = async () => ((await rpcServico<Pos[]>("captacao_pos_assinatura_pegar", { _n: 10 })).dados ?? []);
type Linha = { id: string; envio: { modo: string; automatico: boolean } | null; convite: { em: string | null; erro: string | null } | null; parada: { fase: string; alerta: boolean; horas: number } | null };
const naLista = async (l: string) => ((await rpc<Linha[]>(master, "captacao_aprovadas", { _canal: "site" })).dados ?? []).find((x) => x.id === l);

beforeAll(async () => {
  master = await criarConta({ nome: `f43-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `f43-rep-${marca}`, papeis: ["representante"], comParty: true });
  await adm.unsafe(`insert into public.party_roles (party_id, role, status, started_at) values ($1,'representante','ativo',current_date) on conflict do nothing`, [rep.partyId]);
  await adm.unsafe(`insert into public.captacao_config (chave, valor) values ('lara_ativa', 'true'::jsonb) on conflict (chave) do update set valor = excluded.valor`);
  // o que outras baterias deixaram pendente não entra na contagem desta
  await adm.unsafe(`update public.captacao_esteira set pos_assinatura_em = now() where etapa='assinado' and pos_assinatura_em is null`);
  await rpcServico("captacao_alertas_pegar");
  await adm.unsafe(`update public.lara_conversas set humano = true where estado in ('msg1','msg2','teste','lembrete') and not humano`);
});
afterAll(async () => {
  await adm.unsafe(`insert into public.captacao_config (chave, valor) values ('lara_ativa', 'false'::jsonb) on conflict (chave) do update set valor = excluded.valor`);
});

describe("0443: depois da assinatura", () => {
  test("aprovou e conferiu: nenhum convite; assinou: cai no Comercial Interno e o convite do portal é criado uma vez só", async () => {
    const l = await leadAprovada();
    const { party, assinatura } = await comContrato(l);
    expect((await um<{ n: number }>(`select count(*)::int n from public.access_invites where party_id=$1`, [party])).n).toBe(0);
    // antes da assinatura o convite automático é recusado
    const cedo = await rpcServico<{ ok: boolean; conflito?: string }>("captacao_convite_criar", { _lead: l, _token_hash: hash() });
    expect(cedo.dados).toMatchObject({ ok: false, conflito: "Contrato ainda não assinado." });
    expect((await posAssinatura()).find((p) => p.lead === l)).toBeUndefined();
    expect((await um<{ s: string }>(`select status::text s from public.parties where id=$1`, [party])).s).toBe("rascunho");

    await assinar(assinatura);
    const p = (await posAssinatura()).find((x) => x.lead === l)!;
    expect(p).toMatchObject({ interno: true, convidar: true, motivo: null });
    const envio = await um<{ modo: string; por: string | null }>(`select modo, definido_por::text por from public.captacao_envios where lead_id=$1`, [l]);
    expect(envio).toMatchObject({ modo: "interno", por: null });
    // liberada para a montagem
    expect((await um<{ s: string }>(`select status::text s from public.parties where id=$1`, [party])).s).toBe("em_analise");
    // não repete
    expect((await posAssinatura()).find((x) => x.lead === l)).toBeUndefined();

    const c = await rpcServico<{ ok: boolean; id: string; email: string }>("captacao_convite_criar", { _lead: l, _token_hash: hash() });
    expect(c.erro).toBeNull();
    expect(c.dados!.ok).toBe(true);
    const inv = await um<{ roles: string; por: string | null; status: string }>(`select roles::text roles, created_by::text por, status from public.access_invites where id=$1`, [c.dados!.id]);
    expect(inv).toMatchObject({ roles: "{consultora}", por: null, status: "pendente" });
    await rpcServico("captacao_convite_envio", { _lead: l, _id: c.dados!.id, _ok: true, _erro: "" });
    // segundo convite enquanto o primeiro vale: recusado
    const dup = await rpcServico<{ ok: boolean }>("captacao_convite_criar", { _lead: l, _token_hash: hash() });
    expect(dup.dados!.ok).toBe(false);
    const linha = (await naLista(l))!;
    expect(linha.envio).toMatchObject({ modo: "interno", automatico: true });
    expect(linha.convite!.em).not.toBeNull();
    expect((await um<{ n: number }>(`select count(*)::int n from public.lead_events where lead_id=$1 and title like 'Convite do Portal da Consultora enviado%'`, [l])).n).toBe(1);
  });

  test("destino já escolhido pela equipe não é trocado; sem e-mail o convite fica para a ficha, com o motivo", async () => {
    const l = await leadAprovada({ email: null });
    const def = await rpc(master, "captacao_envio_definir", { _lead: l, _modo: "representante", _rep: rep.partyId, _nota: null });
    expect(def.erro).toBeNull();
    const { assinatura } = await comContrato(l);
    await assinar(assinatura);
    const p = (await posAssinatura()).find((x) => x.lead === l)!;
    expect(p).toMatchObject({ interno: false, convidar: false, motivo: "sem_email" });
    expect((await um<{ modo: string }>(`select modo from public.captacao_envios where lead_id=$1`, [l])).modo).toBe("representante");
    expect((await naLista(l))!.convite!.erro).toContain("Sem e-mail");
  });

  test("só o servidor chama as rotinas automáticas", async () => {
    for (const f of ["captacao_pos_assinatura_pegar", "captacao_alertas_pegar", "lara_regua"]) {
      const r = await rpc(master, f, {});
      expect(r.erro).not.toBeNull();
    }
    expect((await rpc(master, "captacao_convite_criar", { _lead: master.uid, _token_hash: hash() })).erro).not.toBeNull();
  });
});

describe("0443: alertas para a equipe", () => {
  test("aprovada há 3 dias sem documentos: selo de mais de 48 h na lista e um aviso só", async () => {
    const l = await leadAprovada({ diasAprovada: 3 });
    const recente = await leadAprovada({ diasAprovada: 1 });
    expect((await naLista(l))!.parada).toMatchObject({ fase: "documentos", alerta: true });
    expect((await naLista(recente))!.parada).toMatchObject({ fase: "documentos", alerta: false });
    type A = { pessoa: { lead: string }[]; paradas: { lead: string; fase: string; horas: number }[] };
    const a1 = (await rpcServico<A>("captacao_alertas_pegar")).dados!;
    expect(a1.paradas.find((x) => x.lead === l)).toMatchObject({ fase: "documentos" });
    expect(a1.paradas.find((x) => x.lead === recente)).toBeUndefined();
    const a2 = (await rpcServico<A>("captacao_alertas_pegar")).dados!;
    expect(a2.paradas.find((x) => x.lead === l)).toBeUndefined();
  });

  test("conferência que não fechou: a equipe é avisada uma vez, com o motivo", async () => {
    const l = await leadAprovada();
    await adm.unsafe(`insert into public.captacao_esteira (lead_id, etapa, ia_resultado, ia) values ($1,'revisao','revisao',$2::text::jsonb)`,
      [l, JSON.stringify({ motivos: ["O CPF do documento não bate com o cadastro."] })]);
    type A = { pessoa: { lead: string; motivo: string }[] };
    const a1 = (await rpcServico<A>("captacao_alertas_pegar")).dados!;
    expect(a1.pessoa.find((x) => x.lead === l)!.motivo).toContain("CPF do documento");
    expect((await rpcServico<A>("captacao_alertas_pegar")).dados!.pessoa.find((x) => x.lead === l)).toBeUndefined();
    expect((await naLista(l))!.parada).toMatchObject({ fase: "pessoa" });
  });
});

describe("0443: régua de lembretes da Lara", () => {
  async function conversa(estado: string) {
    seq += 1;
    const st = await um<{ id: string }>(`select id from public.candidatura_stages where key='conversa'`);
    const z = zap();
    const l = (await um<{ id: string }>(
      `insert into public.leads (full_name, first_name, whatsapp, city, uf, privacy_version, stage_id, protocol, cpf, dream)
       values ($1,'Regua',$2,'Maringá','PR','v1',$3,$4,$5,'Casa') returning id`,
      [`Regua ${marca} ${seq}`, z, st.id, `RG-${marca}-${seq}`, cpfValido()])).id;
    await adm.unsafe(`insert into public.lara_conversas (lead_id, wa_id, estado) values ($1,$2,$3)`, [l, `55${z}`, estado]);
    return l;
  }
  const volta = (l: string, horasBase: number, horasUltimo: number | null) => adm.unsafe(
    `update public.lara_conversas set followup_desde = now() - make_interval(hours => $2), followup_em = case when $3::int is null then null else now() - make_interval(hours => $3::int) end, followup_n = followup_n where lead_id=$1`,
    [l, horasBase, horasUltimo]);
  const regua = async (ok = false) => (await rpcServico<{ lembretes: number; sem_retorno: number; aguardando_modelo: number }>("lara_regua", { _retomar_ok: ok, _qualquer_hora: true }));
  const estado = (l: string) => um<{ n: number; estado: string; outcome: string; motivo: string | null }>(
    `select c.followup_n n, c.estado, l.outcome, (select key from public.candidatura_lost_reasons r where r.id = l.lost_reason_id) motivo
       from public.lara_conversas c join public.leads l on l.id = c.lead_id where c.lead_id=$1`, [l]);
  const fila = async (l: string) => ((await adm.unsafe(`select chave, conteudo->>'template' t from public.lara_fila where lead_id=$1 order by criado_em`, [l])) as { chave: string; t: string }[]);

  test("teste parado: lembrete em 24 h, 3 dias e 7 dias; depois vira Sem retorno, sem mensagem de recusa", async () => {
    const l = await conversa("teste");
    // 23 h: ainda não
    await volta(l, 23, null);
    const r0 = await regua();
    expect(r0.erro).toBeNull();
    expect((await estado(l)).n).toBe(0);
    await volta(l, 25, null);
    await regua();
    expect((await estado(l)).n).toBe(1);
    // no mesmo dia não sai o segundo, mesmo que a base já tenha 3 dias
    await volta(l, 80, 1);
    await regua();
    expect((await estado(l)).n).toBe(1);
    await volta(l, 80, 30);
    await regua();
    expect((await estado(l)).n).toBe(2);
    await volta(l, 7 * 24 + 1, 30);
    await regua();
    expect((await estado(l)).n).toBe(3);
    expect((await fila(l)).map((f) => f.t)).toEqual(["lara_lembrete_teste", "lara_lembrete_teste", "lara_lembrete_teste"]);
    // 10 dias de base, mas o último lembrete saiu há 1 dia: espera
    await volta(l, 10 * 24 + 1, 24);
    await regua();
    expect((await estado(l)).outcome).toBe("aberta");
    await volta(l, 10 * 24 + 1, 73);
    const fim = await regua();
    expect(fim.dados!.sem_retorno).toBeGreaterThanOrEqual(1);
    expect(await estado(l)).toMatchObject({ outcome: "perdida", motivo: "sem_retorno", estado: "expirada" });
    expect((await fila(l)).some((f) => f.t === "lara_resultado_candidatura")).toBe(false);
    expect((await um<{ n: number }>(`select count(*)::int n from public.lead_events where lead_id=$1 and title like 'Lara mandou o lembrete%'`, [l])).n).toBe(3);
  });

  test("quem não respondeu à primeira conversa só recebe o modelo de retomada depois de aprovado pela Meta", async () => {
    const l = await conversa("msg1");
    await volta(l, 25, null);
    const sem = await regua(false);
    expect(sem.dados!.aguardando_modelo).toBeGreaterThanOrEqual(1);
    expect((await estado(l)).n).toBe(0);
    expect(await fila(l)).toHaveLength(0);
    await regua(true);
    expect((await estado(l)).n).toBe(1);
    expect((await fila(l))[0]!.t).toBe("lara_retomar_conversa");
  });

  test("ela respondeu ou uma pessoa assumiu: a contagem recomeça e a Lara não insiste", async () => {
    const l = await conversa("teste");
    await volta(l, 25, null);
    await regua();
    expect((await estado(l)).n).toBe(1);
    await adm.unsafe(`update public.lara_conversas set ultima_entrada_em = now() where lead_id=$1`, [l]);
    expect((await estado(l)).n).toBe(0);
    await adm.unsafe(`update public.lara_conversas set humano = true where lead_id=$1`, [l]);
    await volta(l, 200, null);
    await regua();
    expect((await estado(l)).n).toBe(0);
    expect(await fila(l)).toHaveLength(1);
  });

  test("perda marcada por uma pessoa continua avisando a candidata como antes", async () => {
    const l = await conversa("teste");
    const motivo = await um<{ id: string }>(`select id from public.candidatura_lost_reasons where key='sem_retorno'`);
    const r = await rpc(master, "crm_mark_lost", { _lead: l, _reason: motivo.id, _nota: null });
    expect(r.erro).toBeNull();
    expect((await fila(l)).some((f) => f.t === "lara_resultado_candidatura")).toBe(true);
  });
});

describe("0443: período da maleta no app da consultora", () => {
  test("a maleta recebida há 40 dias define o período (dois meses juntos); sem maleta, o app usa o mês", async () => {
    const cons = await criarConta({ nome: `f43-cons-${marca}`, papeis: ["consultora"], comParty: true });
    const sem = await rpc<{ maleta: boolean }>(cons, "consultora_maleta_periodo", {});
    expect(sem.erro).toBeNull();
    expect(sem.dados!.maleta).toBe(false);
    const kit = (await um<{ id: string }>(`insert into public.kits(code) values($1) returning id`, [`ISO-0443-${marca}`])).id;
    await adm.unsafe(`insert into public.kit_cycles (kit_id, cycle_no, consultora_party_id, status, received_at, due_at)
      values ($1, 1, $2, 'operacao', now() - interval '40 days', now() + interval '5 days')`, [kit, cons.partyId]);
    const p = (await rpc<{ maleta: boolean; de: string; ate: string; acerto: string; kits: number }>(cons, "consultora_maleta_periodo", {})).dados!;
    const esperado = await um<{ de: string; ate: string }>(
      `select ((now() - interval '40 days') at time zone 'America/Sao_Paulo')::date::text de, (now() at time zone 'America/Sao_Paulo')::date::text ate`);
    expect(p).toMatchObject({ maleta: true, de: esperado.de, ate: esperado.ate, kits: 1 });
    // o período da maleta é aceito pela soma das vendas (mesmo passando de um mês)
    const v = await rpc<{ de: string; resumo: { vendas: number } }>(cons, "consultora_vendidos", { _de: p.de, _ate: p.ate });
    expect(v.erro).toBeNull();
    expect(v.dados!.de).toBe(esperado.de);
    // quem não é consultora não consulta
    expect((await rpc(master, "consultora_maleta_periodo", {})).erro).not.toBeNull();
  });
});
