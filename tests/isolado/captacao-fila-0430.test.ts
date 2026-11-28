/**
 * 0430 — Fila da Captação resiliente: a consulta da Assertiva não desiste depois de 8 falhas, o intervalo para em
 * 15 minutos, a equipe vê o bloqueio e pode mandar tentar agora. Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta, consultora: Conta;
let seq = 0;

async function lead(outcome: "aberta" | "perdida" = "aberta") {
  seq += 1;
  const st = await um<{ id: string }>(`select id from public.candidatura_stages where key='avaliacao'`);
  return (await um<{ id: string }>(
    `insert into public.leads (full_name, whatsapp, city, uf, privacy_version, stage_id, protocol, outcome)
     values ($1,'43999990000','Londrina','PR','v1',$2,$3,$4) returning id`,
    [`Fila ${marca} ${seq}`, st.id, `CAP-${marca}-F${seq}`, outcome])).id;
}
const naFila = (l: string, tentativas: number, erro: string | null, criado = "now()") =>
  adm.unsafe(`insert into public.captacao_fila (lead_id, tentativas, erro, proxima_em, criado_em) values ($1,$2,$3, now() - interval '10 years', ${criado})
              on conflict (lead_id) do update set tentativas=excluded.tentativas, erro=excluded.erro, proxima_em=excluded.proxima_em, criado_em=excluded.criado_em, feito_em=null`,
    [l, tentativas, erro]);

beforeAll(async () => {
  master = await criarConta({ nome: `fila-master-${marca}`, papeis: ["master"] });
  consultora = await criarConta({ nome: `fila-cons-${marca}`, papeis: ["consultora"], comParty: true });
  // isola o teste: o que já estava na fila do banco isolado não deve ser pego aqui
  await adm.unsafe(`update public.captacao_fila set proxima_em = now() + interval '1 day' where feito_em is null`);
});

describe("0430: a fila não desiste", () => {
  test("depois de 8 falhas ainda tenta; intervalo no máximo 15 min; fechada ou com mais de 3 dias fica de fora", async () => {
    const muitas = await lead();
    const fechada = await lead("perdida");
    const velha = await lead();
    await naFila(muitas, 12, "Falha ao autenticar na Assertiva (403).");
    await naFila(fechada, 1, "x");
    await naFila(velha, 1, "x", "now() - interval '4 days'");
    const ids = ((await adm.begin(async (tx) => {
      await tx.unsafe(`set local role service_role`);
      return tx.unsafe(`select public.captacao_fila_pegar(50) id`);
    })) as { id: string }[]).map((x) => x.id);
    expect(ids).toContain(muitas);
    expect(ids).not.toContain(fechada);
    expect(ids).not.toContain(velha);
    const f = await um<{ t: number; min: number }>(
      `select tentativas t, round(extract(epoch from proxima_em - now())/60)::int min from public.captacao_fila where lead_id=$1`, [muitas]);
    expect(f.t).toBe(13);
    expect(f.min).toBeLessThanOrEqual(15);
  });

  test("saúde mostra o bloqueio para a equipe; 'tentar agora' recoloca na fila; consultora não vê nem mexe", async () => {
    const l = await lead();
    await naFila(l, 3, "Falha ao autenticar na Assertiva (403).");
    await adm.unsafe(`update public.captacao_fila set proxima_em = now() + interval '10 minutes' where lead_id=$1`, [l]);
    const s = await rpc<{ com_erro: number; ultimo_erro: string }>(master, "captacao_fila_saude");
    expect(s.erro).toBeNull();
    expect(Number(s.dados!.com_erro)).toBeGreaterThanOrEqual(1);
    expect(s.dados!.ultimo_erro).toContain("403");
    expect((await rpc(consultora, "captacao_fila_saude")).erro).not.toBeNull();
    expect((await rpc(consultora, "captacao_fila_tentar_agora")).erro).not.toBeNull();
    const t = await rpc<number>(master, "captacao_fila_tentar_agora");
    expect(t.erro).toBeNull();
    expect(Number(t.dados)).toBeGreaterThanOrEqual(1);
    const p = await um<{ ok: boolean }>(`select proxima_em <= now() ok from public.captacao_fila where lead_id=$1`, [l]);
    expect(p.ok).toBe(true);
    const a = await um<{ n: number }>(`select count(*)::int n from public.audit_logs where action='captacao.fila.tentar_agora' and actor_id=$1`, [master.uid]);
    expect(a.n).toBe(1);
  });
});
