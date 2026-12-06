/**
 * 0470 — Descrição do título editável (banco ISOLADO, dados sintéticos).
 * Pedido do Daniel (06/12/2026): todo título de contas a pagar e a receber pode ter a descrição
 * editada; só o texto muda e a troca fica no histórico com o texto anterior.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, VISITANTE, type Conta } from "./base";

let master: Conta, consultora: Conta;
let n = 0;
const marca = () => `${Date.now().toString(36)}-${++n}`;
const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;

async function titulo(direction: "payable" | "receivable") {
  const party = (await um<{ id: string }>(
    `insert into public.parties (kind, display_name, legal_name, status) values ('pessoa',$1,$1,'ativo') returning id`, [`ISO 0470 ${marca()}`])).id;
  const id = (await um<{ id: string }>(
    `insert into public.financial_titles (direction, party_id, descricao, emissao, valor_cents, status)
     values ($1::fin_direction,$2,'EMPRESTIMO SANTANDER','2026-08-05',10000,'ativo') returning id`, [direction, party])).id;
  await adm.unsafe(
    `insert into public.financial_installments (title_id, numero, vencimento, valor_cents) values ($1,1,'2026-08-05',10000)`, [id]);
  return id;
}
const foto = (id: string) => um<{ descricao: string; valor_cents: string; status: string; emissao: string; parcelas: string }>(
  `select t.descricao, t.valor_cents::text, t.status::text, t.emissao::text,
          (select string_agg(i.numero||':'||i.vencimento||':'||i.valor_cents, ',') from public.financial_installments i where i.title_id=t.id) parcelas
     from public.financial_titles t where t.id=$1`, [id]);

beforeAll(async () => {
  master = await criarConta({ nome: "master-0470", papeis: ["master"], comParty: true });
  consultora = await criarConta({ nome: "consultora-0470", papeis: ["consultora"], comParty: true });
});

describe("0470 descrição do título editável", () => {
  for (const dir of ["payable", "receivable"] as const) {
    test(`título ${dir}: muda só o texto e guarda o anterior no histórico e na auditoria`, async () => {
      const id = await titulo(dir);
      const antes = await foto(id);
      const r = await rpc<{ alterado: boolean; descricao: string }>(master, "fin_title_descricao_atualizar", {
        _title: id, _descricao: "  PRONAMPE SANTANDER B - CNR 30880 -   parcela 01/42 ",
      });
      expect(r.erro).toBeNull();
      expect(r.dados.alterado).toBe(true);
      const depois = await foto(id);
      expect(depois.descricao).toBe("PRONAMPE SANTANDER B - CNR 30880 - parcela 01/42");
      expect({ ...depois, descricao: "" }).toEqual({ ...antes, descricao: "" });
      const ev = await um<{ antes: string; depois: string; actor_id: string }>(
        `select payload->>'antes' antes, payload->>'depois' depois, actor_id from public.financial_title_events where title_id=$1 and evento='descricao_alterada'`, [id]);
      expect(ev.antes).toBe("EMPRESTIMO SANTANDER");
      expect(ev.depois).toBe("PRONAMPE SANTANDER B - CNR 30880 - parcela 01/42");
      expect(ev.actor_id).toBe(master.uid);
      const aud = await um<{ c: string }>(
        `select count(*)::text c from public.audit_logs where action='finance.title.descricao' and entity_id=$1 and actor_id=$2`, [id, master.uid]);
      expect(aud.c).toBe("1");
    });
  }

  test("salvar o mesmo texto não gera novo registro no histórico", async () => {
    const id = await titulo("payable");
    const r = await rpc<{ alterado: boolean }>(master, "fin_title_descricao_atualizar", { _title: id, _descricao: "EMPRESTIMO SANTANDER" });
    expect(r.dados.alterado).toBe(false);
    const ev = await um<{ c: string }>(`select count(*)::text c from public.financial_title_events where title_id=$1`, [id]);
    expect(ev.c).toBe("0");
  });

  test("descrição vazia ou longa demais é recusada e o título fica como estava", async () => {
    const id = await titulo("receivable");
    const vazio = await rpc(master, "fin_title_descricao_atualizar", { _title: id, _descricao: "   " });
    expect(vazio.ok).toBe(false);
    const longa = await rpc(master, "fin_title_descricao_atualizar", { _title: id, _descricao: "x".repeat(201) });
    expect(longa.ok).toBe(false);
    expect((await foto(id)).descricao).toBe("EMPRESTIMO SANTANDER");
  });

  test("quem não gerencia o financeiro e o visitante não alteram", async () => {
    const id = await titulo("payable");
    const c = await rpc(consultora, "fin_title_descricao_atualizar", { _title: id, _descricao: "Tentativa indevida" });
    expect(c.ok).toBe(false);
    expect(c.erro).toContain("Sem permissão");
    const v = await rpc(VISITANTE, "fin_title_descricao_atualizar", { _title: id, _descricao: "Tentativa indevida" });
    expect(v.ok).toBe(false);
    expect((await foto(id)).descricao).toBe("EMPRESTIMO SANTANDER");
  });
});
