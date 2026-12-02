/** 0447 — Declaração de maior de 18 anos no Seja Lardan. Dados sintéticos no banco local. */
import { expect, test } from "bun:test";
import { adm, rpcServico } from "./base";

async function candidatura(nascimento: string) {
  const [stage] = await adm.unsafe<{ id: string }[]>(`select id from public.candidatura_stages order by 1 limit 1`);
  if (!stage) throw new Error("Etapa não encontrada");
  const marca = crypto.randomUUID();
  const [lead] = await adm.unsafe<{ id: string }[]>(
    `insert into public.leads (full_name, whatsapp, city, uf, privacy_version, stage_id, protocol, data_nascimento)
     values ($1,'43999990000','Londrina','PR','v1',$2,$3,$4::date) returning id`,
    [`Maioridade isolada ${marca}`, stage.id, `CAP-447-${marca}`, nascimento]);
  if (!lead) throw new Error("Candidatura não criada");
  return lead.id;
}

async function dataHaAnos(anos: number, dias = 0) {
  const [r] = await adm.unsafe<{ d: string }[]>(
    `select to_char(((now() at time zone 'America/Sao_Paulo')::date - make_interval(years => $1) + make_interval(days => $2))::date,'YYYY-MM-DD') as d`,
    [anos, dias]);
  return r!.d;
}

test("candidata de 17 anos: a declaração é recusada e nada fica gravado", async () => {
  const lead = await candidatura(await dataHaAnos(18, 1));
  const r = await rpcServico("candidatura_maioridade_registrar", { _lead: lead, _texto: "Declaro ser maior de 18 anos" });
  expect(r.erro).toContain("menor_idade");
  const [l] = await adm.unsafe<{ em: string | null }[]>(`select maior_18_declarado_em as em from public.leads where id=$1`, [lead]);
  expect(l?.em).toBeNull();
});

test("18 anos completos hoje: declaração gravada com o texto e registrada no histórico", async () => {
  const lead = await candidatura(await dataHaAnos(18));
  const r = await rpcServico("candidatura_maioridade_registrar", { _lead: lead, _texto: "Declaro ser maior de 18 anos" });
  expect(r.erro).toBeNull();
  const [l] = await adm.unsafe<{ em: string | null; texto: string | null; eventos: number }[]>(
    `select maior_18_declarado_em as em, maior_18_declaracao as texto,
            (select count(*)::int from public.lead_events e where e.lead_id=l.id and e.title='Candidata declarou ser maior de 18 anos') as eventos
       from public.leads l where id=$1`, [lead]);
  expect(l?.em).not.toBeNull();
  expect(l?.texto).toBe("Declaro ser maior de 18 anos");
  expect(l?.eventos).toBe(1);
});

test("somente o servidor registra a declaração", async () => {
  const [p] = await adm.unsafe<{ anon: boolean; logado: boolean; servico: boolean }[]>(
    `select has_function_privilege('anon','public.candidatura_maioridade_registrar(uuid,text)','execute') as anon,
            has_function_privilege('authenticated','public.candidatura_maioridade_registrar(uuid,text)','execute') as logado,
            has_function_privilege('service_role','public.candidatura_maioridade_registrar(uuid,text)','execute') as servico`);
  expect(p).toEqual({ anon: false, logado: false, servico: true });
});
