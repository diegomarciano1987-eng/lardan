/**
 * 0436 — Captação: maleta confirmada pela equipe (relatório de consignados / SmallData / cadastro duplicado) conclui a
 * candidatura sem apagar o card. Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta, isentarDaCaptacao } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, consultora: Conta, semPerfil: Conta, suporte: Conta;
let seq = 0;

async function leadAprovada() {
  seq += 1;
  const st = await um<{ id: string }>(`select id from public.candidatura_stages where key='aprovada'`);
  const r = await um<{ id: string }>(
    `insert into public.leads (full_name, first_name, whatsapp, city, uf, privacy_version, stage_id, protocol)
     values ($1,'Mal',$2,'Maringá','PR','v1',$3,$4) returning id`,
    [`Confirmada ${marca} ${seq} Souza`, `4398${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`, st.id, `MC-${marca}-${seq}`]);
  await isentarDaCaptacao(r.id);
  await adm.unsafe(`update public.leads set outcome='ganha', won_at=now(), status='aprovado' where id=$1`, [r.id]);
  return r.id;
}
type Aprovada = { id: string };
const naFila = async (l: string) => ((await rpc<Aprovada[]>(master, "captacao_aprovadas", { _canal: "site" })).dados ?? []).some((x) => x.id === l);
const maleta = (l: string) => um<{ m: { cycle_id: string | null; maleta: string; situacao: string; vinculo?: string } | null }>(
  `select public.crm_lead_maleta(l) m from public.leads l where id=$1`, [l]);

beforeAll(async () => {
  master = await criarConta({ nome: `m36-master-${marca}`, papeis: ["master"], comParty: true });
  consultora = await criarConta({ nome: `m36-cons-${marca}`, papeis: ["consultora"], comParty: true });
  semPerfil = await criarConta({ nome: `m36-sem-${marca}`, papeis: ["consultora"], comParty: true });
  suporte = await criarConta({ nome: `m36-cons2-${marca}`, papeis: ["consultora"], comParty: true });
  await adm.unsafe(`insert into public.consultant_profiles (party_id, origin, joined_at) values ($1,'teste',current_date) on conflict do nothing`, [consultora.partyId]);
  await adm.unsafe(`delete from public.consultant_profiles where party_id=$1`, [semPerfil.partyId]);
});

describe("0436: maleta confirmada pela equipe conclui a candidatura", () => {
  test("vínculo com motivo tira o card da fila e mostra a referência; o card não é apagado", async () => {
    const l = await leadAprovada();
    expect(await naFila(l)).toBe(true);
    const r = await rpc(master, "crm_lead_maleta_vincular", { _lead: l, _party: consultora.partyId, _cycle: null,
      _referencia: "Relatório de consignados · cód. 9179", _motivo: "Conferido no relatório de consignados." });
    expect(r.erro).toBeNull();
    expect(await naFila(l)).toBe(false);
    expect((await maleta(l)).m).toMatchObject({ cycle_id: null, maleta: "Relatório de consignados · cód. 9179", situacao: "confirmada", vinculo: "equipe" });
    const le = await um<{ n: number; outcome: string; arq: string | null }>(
      `select (select count(*)::int from public.leads where id=$1) n, outcome, archived_at::text arq from public.leads where id=$1`, [l]);
    expect(le).toMatchObject({ n: 1, outcome: "ganha", arq: null });
    const aud = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='captacao.maleta_vinculada' and entity_id=$1`, [l]);
    expect(aud.n).toBe(1);
  });

  test("sem motivo, sem cadastro de consultora ou sem permissão: recusa e o card continua na fila", async () => {
    const l = await leadAprovada();
    const semMotivo = await rpc(master, "crm_lead_maleta_vincular", { _lead: l, _party: consultora.partyId, _cycle: null, _referencia: "Relatório", _motivo: "ok" });
    expect(semMotivo.erro).toContain("como a maleta foi conferida");
    const naoConsultora = await rpc(master, "crm_lead_maleta_vincular", { _lead: l, _party: semPerfil.partyId, _cycle: null, _referencia: "Relatório", _motivo: "Conferido no relatório." });
    expect(naoConsultora.erro).toContain("não é de consultora");
    const semPermissao = await rpc(suporte, "crm_lead_maleta_vincular", { _lead: l, _party: consultora.partyId, _cycle: null, _referencia: "Relatório", _motivo: "Conferido no relatório." });
    expect(semPermissao.erro).toContain("sem_permissao");
    expect(await naFila(l)).toBe(true);
    expect((await maleta(l)).m).toBeNull();
  });

  test("não vincula duas vezes e desfazer com motivo devolve o card para a fila", async () => {
    const l = await leadAprovada();
    await rpc(master, "crm_lead_maleta_vincular", { _lead: l, _party: consultora.partyId, _cycle: null, _referencia: "SmallData · remessa 881", _motivo: "Maleta aberta na remessa 881." });
    const denovo = await rpc(master, "crm_lead_maleta_vincular", { _lead: l, _party: consultora.partyId, _cycle: null, _referencia: "SmallData · remessa 881", _motivo: "Maleta aberta na remessa 881." });
    expect(denovo.erro).toContain("já está concluída");
    const semMotivo = await rpc(master, "crm_lead_maleta_desvincular", { _lead: l, _motivo: "" });
    expect(semMotivo.erro).toContain("motivo");
    const d = await rpc(master, "crm_lead_maleta_desvincular", { _lead: l, _motivo: "Vinculada à pessoa errada." });
    expect(d.erro).toBeNull();
    expect(await naFila(l)).toBe(true);
  });
});
