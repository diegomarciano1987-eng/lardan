/**
 * 0511/0512 — Captação destravada (Diego/Daniel, 10/12/2026): 3 fotos, avisos que não seguram e
 * reavaliação de quem estava parada só pelo score. Banco ISOLADO, dados sintéticos; a Assertiva não é chamada.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, enviarDocumentosCandidata, isentarDaCaptacao, rpc, rpcServico, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;

/** Rotinas "somente servidor" (fiscal_focus_exigir_servidor): papel de serviço e sem usuário, como o servidor chama. */
const TIPOS: Record<string, string> = { _lead: "uuid", _resultado: "text", _ia: "jsonb", _modelo: "text", _executar: "boolean" };
async function servidor<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<{ dados: T | null; erro: string | null }> {
  const nomes = Object.keys(args);
  const valores = nomes.map((n) => (args[n] !== null && typeof args[n] === "object" ? JSON.stringify(args[n]) : String(args[n])));
  const c = await adm.reserve();
  try {
    await c.unsafe(`set role service_role`);
    await c.unsafe(`select set_config('lardan.test_role','service_role',false), set_config('lardan.test_uid','',false)`);
    const r = (await c.unsafe(`select public.${fn}(${nomes.map((n, i) => `${n} => $${i + 1}::text::${TIPOS[n]}`).join(", ")}) as r`, valores)) as { r: T }[];
    return { dados: r[0]!.r, erro: null };
  } catch (e) {
    return { dados: null, erro: (e as Error).message };
  } finally {
    try { await c.unsafe(`reset role`); await c.unsafe(`select set_config('lardan.test_role','',false)`); } catch { /* */ }
    c.release();
  }
}
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, rep: Conta;
let seq = 0;
let regraAntes = 690;

function cpfValido() {
  const b = String(100000000 + Math.floor(Math.random() * 899999999)).slice(0, 9).split("").map(Number);
  const dv = (d: number[]) => { const s = d.reduce((a, n, i) => a + n * (d.length + 1 - i), 0) % 11; return s < 2 ? 0 : 11 - s; };
  const d1 = dv(b); return [...b, d1, dv([...b, d1])].join("");
}
const nasc = (anos: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - anos); d.setDate(d.getDate() - 20); return d.toISOString().slice(0, 10); };

async function lead(o: { idade?: number; doRep?: boolean; aprovada?: boolean } = {}) {
  seq += 1;
  const st = await um<{ id: string }>(`select id from public.candidatura_stages where key=$1`, [o.aprovada ? "aprovada" : "nova"]);
  const r = await um<{ id: string }>(
    `insert into public.leads (full_name, first_name, whatsapp, city, uf, privacy_version, stage_id, protocol, cpf, data_nascimento, email, dream,
                               representante_party_id, representante_origem)
     values ($1,'Des',$2,'Londrina','PR','v1',$3,$4,$5,$6,$7,'Uma moto',$8,$9) returning id`,
    [`Destrava ${marca} ${seq} Souza`, `4397${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`, st.id, `DES-${marca}-${seq}`, cpfValido(),
     nasc(o.idade ?? 25), `des${seq}${marca}@ex.com`, o.doRep ? rep.partyId : null, o.doRep ? "link" : null]);
  if (o.aprovada) {
    await isentarDaCaptacao(r.id);
    await adm.unsafe(`update public.leads set outcome='ganha', won_at=now(), status='aprovado' where id=$1`, [r.id]);
  }
  return r.id;
}
async function testeConcluido(l: string) {
  const t = await um<{ id: string }>(
    `insert into public.candidatura_testes (lead_id, token, origem, expira_em, concluido_em, resultado)
     values ($1, encode(gen_random_bytes(32),'hex'), 'site', now() + interval '15 days', now(), $2::text::jsonb) returning id`,
    [l, JSON.stringify({ semaforo_final: "verde", ipl: 60, alertas: [] })]);
  await rpcServico("candidatura_teste_concluido", { _teste: t.id });
}
async function credito(l: string, score: number) {
  await rpcServico("candidatura_credito_registrar", {
    _lead: l, _http: 200, _origem: "automatica", _usuario: null,
    _resposta: { cabecalho: { protocolo: "p" }, resposta: { score: { classe: "B", faixa: { titulo: "x" }, pontos: score }, protestosPublicos: { qtdProtestos: 0 } } },
  });
}
const decidir = (l: string) => rpcServico<{ decisao: string; motivos: string[] }>("captacao_decidir", { _lead: l });
const etapa = async (l: string) => (await um<{ k: string }>(`select s.key k from public.leads l join public.candidatura_stages s on s.id=l.stage_id where l.id=$1`, [l])).k;
type Reav = { executado: boolean; passam: { lead: string; decisao: string | null; minimo: number }[]; continuam: { lead: string; porque: string }[] };
const reavaliar = async (executar: boolean) => {
  const r = await servidor<Reav>("captacao_score_reavaliar", { _executar: executar });
  if (r.erro) throw new Error(r.erro);
  return r.dados!;
};

beforeAll(async () => {
  master = await criarConta({ nome: `des-master-${marca}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `des-rep-${marca}`, papeis: ["representante"], comParty: true });
  regraAntes = (await um<{ s: number }>(`select score_min s from public.candidatura_credito_regras where idade_min = 18`)).s;
});
afterAll(async () => {
  // a bancada é compartilhada: a regra volta ao que era
  await adm.unsafe(`update public.candidatura_credito_regras set score_min = $1 where idade_min = 18`, [regraAntes]);
});

describe("0511 — 3 fotos e avisos que não seguram", () => {
  test("as 3 fotos bastam: entra na conferência sem a frente da casa", async () => {
    const l = await lead({ aprovada: true });
    await enviarDocumentosCandidata(l);
    const e = await um<{ etapa: string }>(`select etapa from public.captacao_esteira where lead_id=$1`, [l]);
    expect(e.etapa).toBe("conferir");
    const tipos = await adm.unsafe(`select tipo from public.candidatura_documentos where lead_id=$1 order by tipo`, [l]);
    expect((tipos as { tipo: string }[]).map((x) => x.tipo)).toEqual(["comprovante", "documento", "selfie"]);
  });

  test("conferida com aviso (comprovante em nome de outra pessoa): contrato sai, aviso fica no histórico e na lista da equipe", async () => {
    const l = await lead({ aprovada: true });
    await enviarDocumentosCandidata(l);
    const aviso = "O comprovante de residência está no nome de outra pessoa.";
    const r = await servidor<string>("captacao_esteira_ia_registrar", { _lead: l, _resultado: "aprovado", _modelo: "teste",
      _ia: { resultado: "aprovado", motivos: [], avisos: [aviso] } });
    expect(r.dados).toBe("contrato");
    expect((await um<{ n: number }>(`select count(*)::int n from public.candidatura_documentos where lead_id=$1 and situacao='conferido'`, [l])).n).toBe(3);
    const lista = (await rpc<{ id: string; esteira: { resultado: string; motivos: string[]; avisos: string[] } }[]>(master, "captacao_aprovadas", { _canal: "site" })).dados ?? [];
    expect(lista.find((x) => x.id === l)?.esteira).toMatchObject({ resultado: "aprovado", motivos: [], avisos: [aviso] });
    const h = await um<{ titulo: string; detalhe: string }>(
      `select title titulo, coalesce(note,'') detalhe from public.lead_events where lead_id=$1 and title like 'Documentos conferidos%' order by created_at desc limit 1`, [l]);
    expect(h.titulo).toBe("Documentos conferidos automaticamente, com avisos");
    expect(h.detalhe).toContain(aviso);
  });

  test("mensagem do que falta fala em 3 fotos", async () => {
    const f = await um<{ f: string[] }>(`select public.captacao_requisitos_falta('{"canal":"site","teste":true,"credito":true,"documentos":false}'::jsonb) f`);
    expect(f.f).toEqual(["os documentos (3 fotos)"]);
  });
});

describe("0512 — reavaliar quem parou só pelo score", () => {
  test("regra baixa de 690 para 500: quem tem 600 passa, quem tem 400 continua, outros motivos e representante não são tocados", async () => {
    await adm.unsafe(`update public.candidatura_credito_regras set score_min = 690 where idade_min = 18`);
    const passa = await lead({ idade: 25 }); await testeConcluido(passa); await credito(passa, 600);
    const baixo = await lead({ idade: 25 }); await testeConcluido(baixo); await credito(baixo, 400);
    const doRep = await lead({ idade: 25, doRep: true }); await testeConcluido(doRep); await credito(doRep, 600);
    for (const l of [passa, baixo, doRep]) expect((await decidir(l)).dados!.decisao).toBe("revisao");
    expect(await etapa(passa)).toBe("avaliacao");

    await adm.unsafe(`update public.candidatura_credito_regras set score_min = 500 where idade_min = 18`);
    // prévia: mostra quem passaria e não muda nada
    const previa = await reavaliar(false);
    expect(previa.passam.find((x) => x.lead === passa)).toMatchObject({ minimo: 500, decisao: null });
    expect(previa.continuam.some((x) => x.lead === baixo)).toBe(true);
    expect([...previa.passam, ...previa.continuam].some((x) => x.lead === doRep)).toBe(false);
    expect(await etapa(passa)).toBe("avaliacao");
    expect((await um<{ n: number }>(`select count(*)::int n from public.candidatura_documentos_link where lead_id=$1`, [passa])).n).toBe(0);

    const feito = await reavaliar(true);
    expect(feito.passam.find((x) => x.lead === passa)?.decisao).toBe("aprovada_automatica");
    expect(await etapa(passa)).toBe("documentacao");
    expect((await um<{ n: number }>(`select count(*)::int n from public.candidatura_documentos_link where lead_id=$1`, [passa])).n).toBe(1);
    const c = await um<{ resultado: string; minimo: number; motivo: string }>(
      `select resultado, score_minimo minimo, motivo from public.candidatura_credito_consultas where lead_id=$1 order by consultado_em desc limit 1`, [passa]);
    expect(c).toEqual({ resultado: "aprovada_regra", minimo: 500, motivo: "Score 600 ≥ 500 (mínimo para 25 anos)." });
    // quem continua abaixo e a candidata do representante ficam como estavam
    expect(await etapa(baixo)).toBe("avaliacao");
    expect((await um<{ r: string }>(`select resultado r from public.candidatura_credito_consultas where lead_id=$1`, [doRep])).r).toBe("revisar");
    // rodar de novo não repete nada
    expect((await reavaliar(true)).passam.some((x) => x.lead === passa)).toBe(false);
  });

  test("só o servidor reavalia", async () => {
    expect((await rpc(master, "captacao_score_reavaliar", { _executar: false })).erro).not.toBeNull();
  });
});
