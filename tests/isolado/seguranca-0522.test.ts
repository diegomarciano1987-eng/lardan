/**
 * 0522 (Diego, 10/12/2026) — banco ISOLADO, dados sintéticos.
 *  - dados de repasse da consultora não saem por leitura direta da tabela; o vínculo continua legível;
 *  - conta com autenticador só escreve no acerto com a sessão que passou pelo código;
 *  - representante não fabrica a marca de reprovação para reabrir como aprovada a candidata que a equipe recusou.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, escritaDireta, ler, rpc, type Conta } from "./base";

const b = Math.floor(Math.random() * 1e6);
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let master: Conta, rep: Conta;

beforeAll(async () => {
  await adm.unsafe("create table if not exists auth.mfa_factors(user_id uuid, status text)");
  master = await criarConta({ nome: `seg0522-master-${b}`, papeis: ["master"], comParty: true });
  rep = await criarConta({ nome: `seg0522-rep-${b}`, papeis: ["representante"], comParty: true });
  await adm.unsafe("insert into party_roles(party_id,role) values ($1,'representante') on conflict do nothing", [rep.partyId]);
});

describe("0522 dados de repasse", () => {
  test("leitura direta da chave PIX é recusada, mesmo para o Master", async () => {
    const r = await ler(master, "select pix_key, bank_info from public.consultant_profiles limit 1");
    expect(r.erro).toContain("permission denied");
  });
  test("representante e praça continuam legíveis", async () => {
    const r = await ler(master, "select party_id, representative_party_id, praca_id from public.consultant_profiles limit 1");
    expect(r.erro).toBeNull();
  });
});

describe("0523 salvar a ficha da consultora", () => {
  test("quem vê o financeiro grava o PIX pela rotina; quem não vê é recusado e os dados ficam", async () => {
    expect((await rpc(master, "consultant_profile_salvar", { _party: master.partyId, _dados: { pix_key: "pix@teste.com", region: "Norte", representative_party_id: rep.partyId } })).erro).toBeNull();
    const g = await um<{ pix_key: string; region: string; representative_party_id: string | null }>("select pix_key, region, representative_party_id from consultant_profiles where party_id=$1", [master.partyId]);
    expect(g).toEqual({ pix_key: "pix@teste.com", region: "Norte", representative_party_id: null });
    const semFin = await rpc(rep, "consultant_profile_salvar", { _party: master.partyId, _dados: { pix_key: "outro@golpe.com" } });
    expect(semFin.erro).not.toBeNull();
    expect((await um<{ pix_key: string }>("select pix_key from consultant_profiles where party_id=$1", [master.partyId])).pix_key).toBe("pix@teste.com");
  });
  test("vínculo de representante e praça continua gravando direto", async () => {
    const r = await escritaDireta(master, "insert into public.consultant_profiles(party_id, praca_id) values ($1, null) on conflict (party_id) do update set praca_id = excluded.praca_id, representative_party_id = excluded.representative_party_id", [master.partyId]);
    expect(r.erro).toBeNull();
  });
});

describe("0522 segundo código no acerto", () => {
  test("sem autenticador a sessão passa; com autenticador só a sessão com o código", async () => {
    const ok = async () => (await ler<{ r: boolean }>(master, "select public.access_segundo_fator_sessao_ok() r")).linhas[0]!.r;
    expect(await ok()).toBe(true);
    await adm.unsafe("insert into auth.mfa_factors(user_id,status) values ($1,'verified')", [master.uid]);
    try {
      expect(await ok()).toBe(false);
      const ciclo = await um<{ id: string } | undefined>("select id from kit_cycles limit 1");
      if (ciclo) expect((await ler<{ r: boolean }>(master, "select public.acerto_pode($1::uuid, true) r", [ciclo.id])).linhas[0]!.r).toBe(false);
    } finally {
      await adm.unsafe("delete from auth.mfa_factors where user_id=$1", [master.uid]);
    }
  });
});

describe("0522 marca de reprovação", () => {
  test("representante não insere a marca e não reabre a recusa da equipe", async () => {
    const lost = new Date().toISOString();
    const l = (await um<{ id: string }>(`insert into public.leads (full_name, whatsapp, city, uf, privacy_version, status, representante_party_id, representante_origem, stage_id, outcome, lost_at)
      values ($1,'43999990522','Londrina','PR','v1','recusado',$2,'link',(select id from public.candidatura_stages order by sort_order limit 1),'perdida',$3::timestamptz) returning id`, [`ISO 0522 ${b}`, rep.partyId, lost])).id;
    const forja = await escritaDireta(rep, `insert into public.audit_logs(actor_id, action, entity, entity_id, payload)
      values ($1,'candidatura.reprovada_representante','leads',$2, jsonb_build_object('status_anterior','aprovado','lost_at',$3::timestamptz))`, [rep.uid, l, lost]);
    expect(forja.erro).toContain("row-level security");
    const r = await rpc(rep, "rep_lead_reabrir", { _rep: rep.partyId, _lead: l });
    expect(r.erro).toContain("só a equipe pode reabrir");
    expect((await um<{ status: string }>("select status::text from leads where id=$1", [l])).status).toBe("recusado");
  });
  test("outros registros do histórico continuam entrando", async () => {
    const r = await escritaDireta(rep, "insert into public.audit_logs(actor_id, action, entity, entity_id) values ($1,'teste.0522','x','y')", [rep.uid]);
    expect(r.erro).toBeNull();
  });
});
