/** 0438 — Respostas sintéticas no banco local; não consulta a API nem a base compartilhada. */
import { expect, test } from "bun:test";
import { adm, rpcServico } from "./base";

async function candidatura() {
  const [stage] = await adm.unsafe<{ id: string }[]>(`select id from public.candidatura_stages where key='avaliacao'`);
  if (!stage) throw new Error("Etapa não encontrada");
  const marca = crypto.randomUUID();
  const base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (ns: number[]) => {
    const resto = ns.reduce((s, n, i) => s + n * (ns.length + 1 - i), 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const primeiro = dv(base);
  const cpf = [...base, primeiro, dv([...base, primeiro])].join("");
  const [lead] = await adm.unsafe<{ id: string }[]>(
    `insert into public.leads (full_name, whatsapp, city, uf, privacy_version, stage_id, protocol, cpf, data_nascimento)
     values ($1,'43999990000','Londrina','PR','v1',$2,$3,$4,'1980-01-10') returning id`,
    [`Assertiva isolada ${marca}`, stage.id, `CAP-438-${marca}`, cpf]);
  if (!lead) throw new Error("Candidatura não criada");
  await adm.unsafe(`insert into public.candidatura_testes (lead_id, token, origem, expira_em, concluido_em, resultado)
    values ($1,$2,'site',now()+interval '30 days',now(),'{"semaforo_final":"verde","alertas":[]}'::jsonb)`, [lead.id, `teste-${marca}`]);
  await adm.unsafe(`insert into public.captacao_fila (lead_id) values ($1) on conflict (lead_id) do nothing`, [lead.id]);
  return lead.id;
}

test("404 Documento não localizado: revisão humana, fila concluída e reuso sem nova consulta", async () => {
  const lead = await candidatura();
  const reg = await rpcServico<{ situacao: string; resultado: string }>("candidatura_credito_registrar", {
    _lead: lead, _http: 404, _resposta: { message: "Documento não localizado." }, _origem: "automatica", _usuario: null,
  });
  expect(reg.erro).toBeNull();
  expect(reg.dados.situacao).toBe("cpf_nao_encontrado");
  expect(reg.dados.resultado).toBe("revisar");
  const dec = await rpcServico<{ decisao: string }>("captacao_decidir", { _lead: lead });
  expect(dec.erro).toBeNull();
  expect(dec.dados.decisao).toBe("revisao");
  expect((await rpcServico("captacao_fila_concluir", { _lead: lead, _erro: null })).erro).toBeNull();
  const [estado] = await adm.unsafe<{ key: string; outcome: string; feita: boolean; http: number }[]>(
    `select s.key,l.outcome,f.feito_em is not null as feita,c.http from public.leads l
     join public.candidatura_stages s on s.id=l.stage_id join public.captacao_fila f on f.lead_id=l.id
     join public.candidatura_credito_consultas c on c.lead_id=l.id where l.id=$1`, [lead]);
  expect(estado?.key).toBe("avaliacao");
  expect(estado?.outcome).toBe("aberta");
  expect(estado?.feita).toBe(true);
  expect(estado?.http).toBe(404);
  const prep = await rpcServico<{ pode: boolean; reaproveitar: boolean }>("candidatura_credito_preparar", {
    _lead: lead, _forcar: false, _usuario: null,
  });
  expect(prep.dados.pode).toBe(false);
  expect(prep.dados.reaproveitar).toBe(true);
});

test.each([202, 404])("HTTP %i com documento não localizado tem tratamento cadastral", async (http) => {
  const [r] = await adm.unsafe<{ cadastral: boolean }[]>(
    `select public.assertiva_cpf_nao_encontrado($1,'{"message":"Documento não localizado."}'::jsonb) as cadastral`, [http]);
  expect(r?.cadastral).toBe(true);
});

test.each([
  [404, { message: "Endpoint não encontrado" }],
  [404, {}],
  [500, { message: "Documento não localizado." }],
  [0, {}],
])("HTTP %i técnico permanece erro, sem mascarar falha", async (http, resposta) => {
  const lead = await candidatura();
  const r = await rpcServico<{ situacao: string }>("candidatura_credito_registrar", {
    _lead: lead, _http: http, _resposta: resposta, _origem: "automatica", _usuario: null,
  });
  expect(r.erro).toBeNull();
  expect(r.dados.situacao).toBe("erro");
});