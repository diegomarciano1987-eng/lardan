/** 0490 — madrinha não vira autoatribuição e CPF não autoriza histórico falso. */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, escritaDireta, rpc, rpcServico, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let master: Conta;
let gerente: Conta;
let madrinha: Conta;
let indicada: Conta;

function cpf(): string {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (arr: number[]) => { const s = arr.reduce((a, d, i) => a + d * (arr.length + 1 - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(n); const d2 = dv([...n, d1]);
  return [...n, d1, d2].join("");
}
const zap = () => `4399${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const payload = (doc: string, whatsapp: string, email: string, nome = "Ana") => ({
  first_name: nome, last_name: `Seguranca ${marca}`, cpf: doc, whatsapp, email,
  city: "Londrina", uf: "PR", privacy_version: "v1", dream: "Minha casa", motivation: "Texto da própria candidata",
});

beforeAll(async () => {
  master = await criarConta({ nome: `s490-master-${marca}`, papeis: ["master"], comParty: true });
  gerente = await criarConta({ nome: `s490-diretoria-${marca}`, papeis: ["diretoria"], comParty: true });
  madrinha = await criarConta({ nome: `s490-madrinha-${marca}`, papeis: ["consultora"], comParty: true });
  indicada = await criarConta({ nome: `s490-indicada-${marca}`, papeis: ["consultora"], comParty: true });
  for (const c of [madrinha, indicada]) {
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [c.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id) values ($1) on conflict (party_id) do nothing`, [c.partyId]);
  }
});

describe("0490: comissão de indicação", () => {
  test("quem gerencia cadastros não pode se tornar madrinha por escrita direta", async () => {
    const r = await escritaDireta(gerente, `update public.consultant_profiles set sponsor_party_id=$2, sponsor_origin='manual' where party_id=$1`, [indicada.partyId, gerente.partyId]);
    expect(r.erro).toContain("Matriz");
    const p = await um<{ sponsor: string | null }>(`select sponsor_party_id::text sponsor from public.consultant_profiles where party_id=$1`, [indicada.partyId]);
    expect(p.sponsor).toBeNull();
  });

  test("a rotina auditada recusa gerente e aceita somente a correção da Matriz", async () => {
    const negada = await rpc(gerente, "consultora_madrinha_definir", { _party: indicada.partyId, _madrinha: gerente.partyId });
    expect(negada.erro).toContain("Matriz");
    const corrigida = await rpc(master, "consultora_madrinha_definir", { _party: indicada.partyId, _madrinha: madrinha.partyId });
    expect(corrigida.erro).toBeNull();
    const p = await um<{ sponsor: string; origem: string }>(`select sponsor_party_id::text sponsor, sponsor_origin origem from public.consultant_profiles where party_id=$1`, [indicada.partyId]);
    expect(p).toEqual({ sponsor: madrinha.partyId!, origem: "manual" });
  });

  test("o vínculo automático pelo link continua funcionando na conversão da candidata", async () => {
    const outra = await criarConta({ nome: `s490-link-${marca}`, papeis: ["consultora"], comParty: true });
    await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [outra.partyId]);
    await adm.unsafe(`insert into public.consultant_profiles (party_id) values ($1) on conflict (party_id) do nothing`, [outra.partyId]);
    const lead = await um<{ id: string }>(`insert into public.leads (full_name,whatsapp,city,uf,privacy_version,stage_id)
      values ($1,'43999990000','Londrina','PR','v1',(select id from public.candidatura_stages order by sort_order limit 1)) returning id`, [`ISO Link ${marca}`]);
    const convertida = await escritaDireta(gerente, `update public.leads set referred_by_party_id=$2, party_id=$3 where id=$1`, [lead.id, madrinha.partyId, outra.partyId]);
    expect(convertida.erro).toBeNull();
    const p = await um<{ sponsor: string; origem: string }>(`select sponsor_party_id::text sponsor, sponsor_origin origem from public.consultant_profiles where party_id=$1`, [outra.partyId]);
    expect(p).toEqual({ sponsor: madrinha.partyId!, origem: "link" });
  });
});

describe("0490: candidatura duplicada", () => {
  test("mesmo CPF com contatos diferentes não acrescenta submissão nem histórico; mesmo contato continua", async () => {
    const doc = cpf(); const whatsapp = zap();
    const primeira = await rpcServico<{ protocol: string }>("submit_candidatura", {
      _payload: payload(doc, whatsapp, `dona-${marca}@ex.com`), _tracking: {},
    });
    expect(primeira.erro).toBeNull();
    const protocolo = primeira.dados.protocol;
    const foto = () => um<{ submissoes: number; eventos: number; contador: number; nome: string }>(
      `select (select count(*)::int from public.candidatura_submissions s where s.lead_id=l.id) submissoes,
              (select count(*)::int from public.lead_events e where e.lead_id=l.id) eventos,
              l.submissions_count::int contador, l.full_name nome
         from public.leads l where l.protocol=$1`, [protocolo]);
    const antes = await foto();
    const intruso = payload(doc, zap(), `intruso-${marca}@ex.com`, "Intrusa");
    intruso.motivation = "Texto falso que não pode entrar no histórico";
    const duplicada = await rpcServico<{ duplicate: boolean; pode_atualizar: boolean }>("submit_candidatura", { _payload: intruso, _tracking: {} });
    expect(duplicada.dados).toMatchObject({ duplicate: true, pode_atualizar: false });
    const reenvio = await rpcServico<{ mesmo_contato: boolean }>("captacao_reenvio", { _protocolo: protocolo, _payload: intruso });
    expect(reenvio.dados.mesmo_contato).toBe(false);
    expect(await foto()).toEqual(antes);

    const legitima = await rpcServico<{ duplicate: boolean; pode_atualizar: boolean }>("submit_candidatura", {
      _payload: payload(doc, whatsapp, `novo-email-${marca}@ex.com`), _tracking: {},
    });
    expect(legitima.dados).toMatchObject({ duplicate: true, pode_atualizar: true });
    expect((await foto()).submissoes).toBe(antes.submissoes + 1);
  });
});
