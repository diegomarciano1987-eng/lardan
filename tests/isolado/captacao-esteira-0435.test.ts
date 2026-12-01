/**
 * 0435 — Captação depois dos documentos: conferência automática → cadastro de consultora → contrato → Aprovadas (só com contrato
 * assinado) → destino (Comercial Interno / Correios / representante) → liberada para a montagem → painel "Captação aprovadas".
 * Banco ISOLADO, dados sintéticos. A leitura das fotos pela IA e a ZapSign não rodam aqui: o banco recebe só o resultado.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta, enviarDocumentosCandidata, isentarDaCaptacao } from "./base";

/** Rotinas "somente servidor" (fiscal_focus_exigir_servidor): papel de serviço e sem usuário, como o servidor chama. */
const TIPOS: Record<string, string> = { _lead: "uuid", _n: "integer", _resultado: "text", _ia: "jsonb", _modelo: "text", _assinatura: "uuid", _ja_existia: "boolean", _d: "jsonb" };
async function rpcServico<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<{ ok: boolean; dados: T | null; erro: string | null }> {
  const nomes = Object.keys(args);
  const valores = nomes.map((n) => (args[n] !== null && typeof args[n] === "object" ? JSON.stringify(args[n]) : args[n]));
  const c = await adm.reserve();
  try {
    await c.unsafe(`set role service_role`);
    await c.unsafe(`select set_config('lardan.test_role','service_role',false), set_config('lardan.test_uid','',false)`);
    const r = (await c.unsafe(`select public.${fn}(${nomes.map((n, i) => `${n} => $${i + 1}::text::${TIPOS[n]}`).join(", ")}) as r`, valores)) as { r: T }[];
    return { ok: true, dados: r[0]!.r, erro: null };
  } catch (e) {
    return { ok: false, dados: null, erro: (e as Error).message };
  } finally {
    try { await c.unsafe(`reset role`); await c.unsafe(`select set_config('lardan.test_role','',false)`); } catch { /* */ }
    c.release();
  }
}

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, rep: Conta, consultora: Conta;
let seq = 0;

function cpfValido() {
  const b = String(100000000 + Math.floor(Math.random() * 899999999)).slice(0, 9).split("").map(Number);
  const dv = (d: number[]) => { const s = d.reduce((a, n, i) => a + n * (d.length + 1 - i), 0) % 11; return s < 2 ? 0 : 11 - s; };
  const d1 = dv(b); return [...b, d1, dv([...b, d1])].join("");
}
const zap = () => `4398${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;

async function leadSite(o: { doRep?: boolean } = {}) {
  seq += 1;
  const st = await um<{ id: string }>(`select id from public.candidatura_stages where key='aprovada'`);
  const r = await um<{ id: string }>(
    `insert into public.leads (full_name, first_name, whatsapp, city, uf, privacy_version, stage_id, protocol, cpf, email, dream, representante_party_id, representante_origem)
     values ($1,'Est',$2,'Maringá','PR','v1',$3,$4,$5,$6,'Casa',$7,$8) returning id`,
    [`Esteira ${marca} ${seq} Souza`, zap(), st.id, `EST-${marca}-${seq}`, cpfValido(), `e${seq}${marca}@ex.com`, o.doRep ? rep.partyId : null, o.doRep ? "link" : null]);
  await isentarDaCaptacao(r.id);
  await adm.unsafe(`update public.leads set outcome='ganha', won_at=now(), status='aprovado' where id=$1`, [r.id]);
  return r.id;
}
const esteira = (l: string) => um<{ etapa: string; ia_resultado: string | null; assinatura_id: string | null; erro: string | null }>(
  `select etapa, ia_resultado, assinatura_id, erro from public.captacao_esteira where lead_id=$1`, [l]);
const pegar = async () => ((await rpcServico<{ lead: string; etapa: string; docs: unknown[] }[]>("captacao_esteira_pegar", { _n: 10 })).dados ?? []);
type Aprovada = { id: string; fase: string; party_id: string | null; contrato: { status: string } | null; esteira: { etapa: string; motivos: string[] } | null; envio: { modo: string } | null };
const naLista = async (l: string, canal = "site") => ((await rpc<Aprovada[]>(master, "captacao_aprovadas", { _canal: canal })).dados ?? []).find((x) => x.id === l);
const naMontagem = async (party: string) => (await um<{ n: number }>(
  `select count(*)::int n from public.parties p join public.consultant_profiles c on c.party_id=p.id where p.id=$1 and p.status::text not in ('desligado','bloqueado','rascunho')`, [party])).n;

/** Contrato como a ZapSign registraria: pendente e depois assinado (mesmas rotinas do envio real). */
async function contratoPendente(l: string, party: string) {
  const reg = await rpcServico<{ id: string }>("assinatura_registrar", { _d: {
    ambiente: "sandbox", tipo: "contrato", party_id: party, cycle_id: "", rep: "", doc_token: `doc-${marca}-${l.slice(0, 8)}`, signer_token: "s",
    sign_url: `https://app.zapsign.com.br/verificar/tok${l.slice(0, 8)}`, status: "pendente", titulo: "Contrato", texto_hash: "h", valor_cents: "", whatsapp: true, ator: "", substitui: "" } });
  if (reg.erro) throw new Error(reg.erro);
  const r = await rpcServico("captacao_esteira_contrato_registrar", { _lead: l, _assinatura: reg.dados!.id, _ja_existia: false });
  if (r.erro) throw new Error(r.erro);
  return reg.dados!.id;
}

beforeAll(async () => {
  master = await criarConta({ nome: `e35-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `e35-rep-${marca}`, papeis: ["representante"], comParty: true });
  consultora = await criarConta({ nome: `e35-cons-${marca}`, papeis: ["consultora"], comParty: true });
  await adm.unsafe(`insert into public.party_roles (party_id, role, status, started_at) values ($1,'representante','ativo',current_date) on conflict do nothing`, [rep.partyId]);
});

describe("0435: documentos → conferência automática → contrato → montagem", () => {
  test("enviar as 4 fotos põe a candidata na fila de conferência, com os 4 arquivos", async () => {
    const l = await leadSite();
    expect((await naLista(l))?.fase).toBe("documentos");
    await enviarDocumentosCandidata(l);
    expect((await esteira(l)).etapa).toBe("conferir");
    expect((await naLista(l))?.fase).toBe("conferencia");
    // a fila entrega 10 por vez: as candidatas de outras baterias saem da frente para esta ser pega
    await adm.unsafe(`update public.captacao_esteira set proxima_em = now() + interval '1 hour' where lead_id <> $1 and proxima_em <= now()`, [l]);
    const item = (await pegar()).find((x) => x.lead === l);
    expect(item?.etapa).toBe("conferir");
    expect(item?.docs.length).toBe(4);
    // pega uma vez só: fica reservada por 5 minutos
    expect((await pegar()).some((x) => x.lead === l)).toBe(false);
  });

  test("conferência que não fecha fica em revisão com o motivo; nada é recusado e não sai contrato", async () => {
    const l = await leadSite();
    await enviarDocumentosCandidata(l);
    const r = await rpcServico<string>("captacao_esteira_ia_registrar", { _lead: l, _resultado: "revisao", _modelo: "teste",
      _ia: { resultado: "revisao", motivos: ["O CPF do documento não bate com o do cadastro."] } });
    expect(r.dados).toBe("revisao");
    const a = await naLista(l);
    expect(a?.fase).toBe("conferencia");
    expect(a?.esteira).toMatchObject({ etapa: "revisao", motivos: ["O CPF do documento não bate com o do cadastro."] });
    expect(a?.party_id).toBeNull();
    const le = await um<{ outcome: string; n: number }>(`select outcome, (select count(*)::int from public.candidatura_documentos d where d.lead_id=l.id and d.situacao='conferido') n from public.leads l where id=$1`, [l]);
    expect(le).toMatchObject({ outcome: "ganha", n: 0 });
    expect((await pegar()).some((x) => x.lead === l)).toBe(false);
  });

  test("pessoa confere os 4 na ficha depois da revisão: segue sozinha para o contrato", async () => {
    const l = await leadSite();
    await enviarDocumentosCandidata(l);
    await rpcServico("captacao_esteira_ia_registrar", { _lead: l, _resultado: "revisao", _modelo: "teste", _ia: { resultado: "revisao", motivos: ["x"] } });
    await adm.unsafe(`update public.candidatura_documentos set situacao='conferido', conferido_em=now() where lead_id=$1 and substituido_em is null`, [l]);
    expect((await esteira(l)).etapa).toBe("contrato");
  });

  test("conferência aprovada: 4 documentos conferidos, cadastro nasce escondido da montagem, contrato pendente e assinatura liberam a tela Aprovadas", async () => {
    const l = await leadSite();
    await enviarDocumentosCandidata(l);
    const r = await rpcServico<string>("captacao_esteira_ia_registrar", { _lead: l, _resultado: "aprovado", _modelo: "teste", _ia: { resultado: "aprovado", motivos: [] } });
    expect(r.dados).toBe("contrato");
    expect((await um<{ n: number }>(`select count(*)::int n from public.candidatura_documentos where lead_id=$1 and situacao='conferido'`, [l])).n).toBe(4);

    const conv = await rpcServico<{ party_id: string; novo: boolean; contrato_assinado: string | null }>("captacao_esteira_converter", { _lead: l });
    expect(conv.erro).toBeNull();
    expect(conv.dados).toMatchObject({ novo: true, contrato_assinado: null });
    const party = conv.dados!.party_id;
    const p = await um<{ status: string; papeis: number; perfil: number; zap: number }>(
      `select status::text, (select count(*)::int from public.party_roles r where r.party_id=p.id and r.role::text in ('consultora','candidata')) papeis,
              (select count(*)::int from public.consultant_profiles c where c.party_id=p.id) perfil,
              (select count(*)::int from public.contact_points c where c.party_id=p.id and c.kind::text='whatsapp') zap from public.parties p where id=$1`, [party]);
    expect(p).toMatchObject({ status: "rascunho", papeis: 2, perfil: 1, zap: 1 });
    expect(await naMontagem(party)).toBe(0);
    // repetir não cria outro cadastro
    expect((await rpcServico<{ party_id: string; novo: boolean }>("captacao_esteira_converter", { _lead: l })).dados).toMatchObject({ party_id: party, novo: false });

    // dados do contrato: mesmo modelo do botão "Enviar para assinar", só para o servidor
    const d = await rpcServico<{ pendencias: string[]; signer: { cpf: string }; party_id: string }>("captacao_contrato_dados", { _lead: l });
    expect(d.dados).toMatchObject({ pendencias: [], party_id: party });
    expect((await rpc(master, "captacao_contrato_dados", { _lead: l })).ok).toBe(false);
    expect((await rpc(consultora, "assinatura_dados", { _tipo: "contrato", _party: party, _cycle: null, _rep: null })).ok).toBe(false);

    const ass = await contratoPendente(l, party);
    expect((await esteira(l)).etapa).toBe("aguardando_assinatura");
    let a = await naLista(l);
    expect(a).toMatchObject({ fase: "contrato", contrato: { status: "pendente" } });

    await adm.unsafe(`update public.assinaturas_digitais set status='assinado', assinado_em=now() where id=$1`, [ass]);
    expect((await esteira(l)).etapa).toBe("assinado");
    a = await naLista(l);
    expect(a).toMatchObject({ fase: "pronta", contrato: { status: "assinado" } });
    // ainda escondida da montagem até alguém escolher o destino
    expect(await naMontagem(party)).toBe(0);

    const e = await rpc<{ modo: string; liberou_montagem: boolean }>(master, "captacao_envio_definir", { _lead: l, _modo: "interno", _rep: null, _nota: null });
    expect(e.dados).toMatchObject({ modo: "interno", liberou_montagem: true });
    expect(await naMontagem(party)).toBe(1);
    expect((await naLista(l))?.envio?.modo).toBe("interno");

    const painel = await rpc<{ itens: { lead_id: string; modo: string; liberada: boolean; contrato_assinado_em: string | null; cpf: string | null }[] }>(master, "captacao_montagem_painel", {});
    const linha = painel.dados!.itens.find((x) => x.lead_id === l);
    expect(linha).toMatchObject({ modo: "interno", liberada: true });
    expect(linha?.contrato_assinado_em).not.toBeNull();
    expect(linha?.cpf ?? "").toMatch(/\*/);
    expect((await rpc(consultora, "captacao_montagem_painel", {})).ok).toBe(false);
  });

  test("destinos: Correios e representante também liberam; modo desconhecido e candidata de representante são recusados com motivo", async () => {
    const l = await leadSite();
    const party = (await rpcServico<{ party_id: string }>("captacao_esteira_converter", { _lead: l })).dados!.party_id;
    expect((await rpc(master, "captacao_envio_definir", { _lead: l, _modo: "moto", _rep: null, _nota: null })).erro).toContain("Comercial Interno, Correios ou representante");
    expect((await rpc(consultora, "captacao_envio_definir", { _lead: l, _modo: "interno", _rep: null, _nota: null })).ok).toBe(false);
    const c = await rpc<{ liberou_montagem: boolean }>(master, "captacao_envio_definir", { _lead: l, _modo: "correios", _rep: null, _nota: null });
    expect(c.dados?.liberou_montagem).toBe(true);
    expect(await naMontagem(party)).toBe(1);
    const r = await rpc<{ modo: string; liberou_montagem: boolean }>(master, "captacao_envio_definir", { _lead: l, _modo: "representante", _rep: rep.partyId, _nota: null });
    expect(r.dados).toMatchObject({ modo: "representante", liberou_montagem: false });

    const doRep = await leadSite({ doRep: true });
    expect((await rpc(master, "captacao_envio_definir", { _lead: doRep, _modo: "interno", _rep: null, _nota: null })).erro).toContain("volta para ele");
    // candidata de representante: o cadastro automático já nasce visível para o representante dela
    const pr = (await rpcServico<{ party_id: string }>("captacao_esteira_converter", { _lead: doRep })).dados!.party_id;
    expect((await um<{ status: string }>(`select status::text from public.parties where id=$1`, [pr])).status).toBe("em_analise");
  });

  test("CPF que já tem cadastro é reaproveitado; dois cadastros com o mesmo CPF param para uma pessoa", async () => {
    const l = await leadSite();
    const cpf = (await um<{ c: string }>(`select cpf_digits c from public.leads where id=$1`, [l])).c;
    const ja = await um<{ id: string }>(`insert into public.parties (kind, display_name, doc, status) values ('pessoa', $1, $2, 'ativo') returning id`, [`Já existe ${marca}`, cpf]);
    const conv = await rpcServico<{ party_id: string; novo: boolean }>("captacao_esteira_converter", { _lead: l });
    expect(conv.dados).toMatchObject({ party_id: ja.id, novo: false });
    expect((await um<{ status: string }>(`select status::text from public.parties where id=$1`, [ja.id])).status).toBe("ativo");
  });

  test("candidata ainda não aprovada não vira cadastro nem recebe contrato", async () => {
    const l = await leadSite();
    await adm.unsafe(`update public.leads set outcome='aberta' where id=$1`, [l]);
    expect((await rpcServico<{ aguardar: boolean }>("captacao_esteira_converter", { _lead: l })).dados).toMatchObject({ aguardar: true });
    expect((await rpcServico("captacao_contrato_dados", { _lead: l })).erro).toContain("sem cadastro aprovado");
    expect((await um<{ p: string | null }>(`select party_id p from public.leads where id=$1`, [l])).p).toBeNull();
  });

  test("rotinas do servidor não abrem para quem está logado", async () => {
    for (const f of ["captacao_esteira_pegar", "captacao_esteira_lara_pendentes"]) expect((await rpc(master, f, { _n: 1 })).ok).toBe(false);
  });
});
