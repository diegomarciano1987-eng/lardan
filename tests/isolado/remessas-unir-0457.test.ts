/**
 * 0457 — unir duas remessas da mesma praça, representante e acerto (Diego, 03/12/2026: 934 + 935). Banco ISOLADO.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

let master: Conta, montagem: Conta, rep: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
let praca = "", origem = "", destino = "", outraData = "";
let cicloA1 = "", cicloB = "", cicloC = "", cicloCancelado = "", kitB = "";

async function remessa(acerto = 42) {
  return (await um<{ id: string }>(
    `insert into public.remessas (numero, praca_id, representante_party_id, data_emissao, data_acerto, status)
     values ((select coalesce(max(numero),0)+1 from public.remessas), $1, $2, current_date, current_date + $3::int, 'fechada') returning id`,
    [praca, rep.partyId, acerto])).id;
}
async function consultora() {
  const id = (await um<{ id: string }>(
    `insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO 0457 ${marca()}`])).id;
  await adm.unsafe(`insert into public.party_roles (party_id, role) values ($1,'consultora') on conflict do nothing`, [id]);
  await adm.unsafe(
    `insert into public.consultant_profiles (party_id, representative_party_id, praca_id) values ($1,$2,$3)
     on conflict (party_id) do update set representative_party_id = excluded.representative_party_id, praca_id = excluded.praca_id`,
    [id, rep.partyId, praca]);
  return id;
}
async function maleta(rem: string, party: string, status: string, abertura: number | null, label: string) {
  const kit = (await um<{ id: string }>(`insert into public.kits (label) values ($1) returning id`, [label])).id;
  const ciclo = (await um<{ id: string }>(
    `insert into public.kit_cycles (kit_id, cycle_no, status, consultora_party_id, representante_party_id, remessa_id, abertura_numero)
     values ($1,1,$2::kit_status,$3,$4,$5,$6) returning id`, [kit, status, party, rep.partyId, rem, abertura])).id;
  return { kit, ciclo };
}
const ciclo = (id: string) => um<{ remessa_id: string; segunda_maleta_motivo: string | null; abertura_numero: number | null }>(
  `select remessa_id, segunda_maleta_motivo, abertura_numero from public.kit_cycles where id=$1`, [id]);
const statusRemessa = async (id: string) => (await um<{ status: string }>(`select status from public.remessas where id=$1`, [id])).status;

beforeAll(async () => {
  master = await criarConta({ nome: `ru-master-${marca()}`, papeis: ["master"], comParty: true });
  montagem = await criarConta({ nome: `ru-mont-${marca()}`, papeis: ["montagem"], comParty: true });
  rep = await criarConta({ nome: `ru-rep-${marca()}`, papeis: ["representante"], comParty: true });
  praca = (await um<{ id: string }>(`insert into public.cob_pracas (codigo, nome) values ($1,$2) returning id`,
    [900000 + Math.floor(Math.random() * 99999), `ISO praça 0457 ${marca()}`])).id;
  origem = await remessa(); destino = await remessa(); outraData = await remessa(50);
  const a = await consultora(), b = await consultora(), c = await consultora(), x = await consultora();
  cicloA1 = (await maleta(origem, a, "operacao", null, "ISO A origem")).ciclo;
  await maleta(destino, a, "operacao", null, "ISO A destino");
  const mb = await maleta(origem, b, "transito", 2, "ABERTURA 2 · Remessa origem"); cicloB = mb.ciclo; kitB = mb.kit;
  cicloC = (await maleta(destino, c, "transito", 2, "Remessa destino")).ciclo;
  cicloCancelado = (await maleta(origem, x, "cancelada", null, "ISO cancelada")).ciclo;
});

describe("0457 unir remessas", () => {
  test("a prévia mostra o que muda e só a equipe de maletas consulta", async () => {
    const p = await rpc<{ bloqueios: string[]; maletas_origem: number; maletas_origem_canceladas: number;
      consultoras_nas_duas: { vira_segunda: boolean }[]; aberturas_repetidas: number[] }>(montagem, "remessas_unir_previa", { _origem: origem, _destino: destino });
    expect(p.erro).toBeNull();
    expect(p.dados.bloqueios).toEqual([]);
    expect(Number(p.dados.maletas_origem)).toBe(2);
    expect(Number(p.dados.maletas_origem_canceladas)).toBe(1);
    expect(p.dados.consultoras_nas_duas.length).toBe(1);
    expect(p.dados.consultoras_nas_duas[0]!.vira_segunda).toBe(true);
    expect(p.dados.aberturas_repetidas).toEqual([2]);
    expect((await rpc(rep, "remessas_unir_previa", { _origem: origem, _destino: destino })).ok).toBe(false);
  });

  test("só o Master une; datas de acerto diferentes impedem", async () => {
    const m = await rpc(montagem, "remessas_unir", { _origem: origem, _destino: destino, _motivo: "tentativa da montagem" });
    expect(m.erro).toContain("Master");
    const d = await rpc(master, "remessas_unir", { _origem: origem, _destino: outraData, _motivo: "datas diferentes" });
    expect(d.erro).toContain("datas de acerto diferentes");
    expect((await ciclo(cicloA1)).remessa_id).toBe(origem);
  });

  test("unir move as maletas, marca a segunda maleta, preserva a etiqueta de abertura e encerra a origem; desfazer devolve tudo", async () => {
    const r = await rpc<{ lote: string; maletas_movidas: number; segundas_maletas: number; aberturas_renumeradas: number }>(
      master, "remessas_unir", { _origem: origem, _destino: destino, _motivo: "cobradas juntas pelo mesmo representante" });
    expect(r.erro).toBeNull();
    expect(r.dados.maletas_movidas).toBe(3);
    expect(r.dados.segundas_maletas).toBe(1);
    expect(r.dados.aberturas_renumeradas).toBe(1);
    const a = await ciclo(cicloA1);
    expect(a.remessa_id).toBe(destino);
    expect(a.segunda_maleta_motivo).toContain("unidas");
    const b = await ciclo(cicloB);
    expect(b.remessa_id).toBe(destino);
    expect(b.abertura_numero).toBe(2); // a etiqueta física "ABERTURA 2" continua valendo
    expect((await um<{ label: string }>(`select label from public.kits where id=$1`, [kitB])).label).toBe("ABERTURA 2 · Remessa origem");
    expect((await ciclo(cicloC)).abertura_numero).toBe(3); // a do destino, sem número na etiqueta, é que muda
    expect((await ciclo(cicloCancelado)).remessa_id).toBe(destino);
    expect(await statusRemessa(origem)).toBe("cancelada");
    expect(await statusRemessa(destino)).toBe("fechada");
    const de_novo = await rpc(master, "remessas_unir", { _origem: origem, _destino: destino, _motivo: "segunda tentativa" });
    expect(de_novo.ok).toBe(false);

    expect((await rpc(montagem, "remessas_unir_desfazer", { _lote: r.dados.lote, _motivo: "montagem não pode" })).erro).toContain("Master");
    const u = await rpc<{ desfeitos: number; nao_desfeitos: number }>(master, "remessas_unir_desfazer", { _lote: r.dados.lote, _motivo: "união feita por engano" });
    expect(u.erro).toBeNull();
    expect(u.dados.nao_desfeitos).toBe(0);
    const a2 = await ciclo(cicloA1);
    expect(a2.remessa_id).toBe(origem);
    expect(a2.segunda_maleta_motivo).toBeNull();
    expect((await ciclo(cicloB)).remessa_id).toBe(origem);
    expect((await ciclo(cicloC)).abertura_numero).toBe(2);
    expect(await statusRemessa(origem)).toBe("fechada");
    expect((await rpc(master, "remessas_unir_desfazer", { _lote: r.dados.lote, _motivo: "duas vezes não" })).erro).toContain("já foi desfeita");
  });
});
