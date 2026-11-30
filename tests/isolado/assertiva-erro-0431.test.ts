/** 0431 — Banco isolado, dados sintéticos; nenhum acesso à base compartilhada. */
import { expect, test } from "bun:test";
import { adm, rpcServico } from "./base";

test("HTTP 500 permanece em revisão e o registro oficial oculta o CPF", async () => {
  const [st] = await adm.unsafe<{ id: string }[]>(`select id from public.candidatura_stages where key='avaliacao'`);
  if (!st) throw new Error("Etapa de avaliação não encontrada na bancada");
  const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const [lead] = await adm.unsafe<{ id: string }[]>(
    `insert into public.leads (full_name, whatsapp, city, uf, privacy_version, stage_id, protocol, cpf, data_nascimento)
     values ($1,'43999990000','Londrina','PR','v1',$2,$3,'52998224725','1995-01-10') returning id`,
    [`Erro Assertiva ${marca}`, st.id, `CAP-${marca}-E`]);
  if (!lead) throw new Error("Candidatura sintética não criada");
  const r = await rpcServico("candidatura_credito_registrar", {
    _lead: lead.id, _http: 500, _resposta: { message: "Erro interno ao consultar 529.982.247-25" }, _origem: "automatica", _usuario: null,
  });
  expect(r.erro).toBeNull();
  const [consulta] = await adm.unsafe<{ situacao: string; resultado: string; motivo: string }[]>(
    `select situacao, resultado, motivo from public.candidatura_credito_consultas where lead_id=$1`, [lead.id]);
  if (!consulta) throw new Error("Consulta não registrada");
  expect(consulta.situacao).toBe("erro");
  expect(consulta.resultado).toBe("revisar");
  expect(consulta.motivo).toContain("Erro interno ao consultar ***");
  expect(consulta.motivo).not.toContain("529");
});

test("extrai os formatos previstos de erro e limita a mensagem a 200 caracteres", async () => {
  for (const resposta of [
    { message: "Falha" }, { mensagem: "Falha" }, { error_description: "Falha" }, { error: "Falha" },
    { erro: { mensagem: "Falha" } }, { erro: { message: "Falha" } }, { cabecalho: { mensagem: "Falha" } },
    { errors: [{ message: "Falha" }] }, { errors: [{ mensagem: "Falha" }] }, { detail: "Falha" },
  ]) {
    const [r] = await adm.unsafe<{ mensagem: string | null }[]>(
      `select public.assertiva_mensagem_erro($1::text::jsonb) as mensagem`, [JSON.stringify(resposta)]);
    expect(r?.mensagem).toBe("Falha");
  }
  const [r] = await adm.unsafe<{ mensagem: string | null }[]>(
    `select public.assertiva_mensagem_erro($1::text::jsonb) as mensagem`, [JSON.stringify({ message: "x".repeat(250) })]);
  expect(r?.mensagem?.length).toBe(200);
});

test("oculta CPF sem pontuação e retorna nulo quando não há mensagem", async () => {
  const [r] = await adm.unsafe<{ mensagem: string | null }[]>(
    `select public.assertiva_mensagem_erro('{"message":"CPF 52998224725"}'::jsonb) as mensagem`);
  expect(r?.mensagem).toBe("CPF ***");
  const [vazio] = await adm.unsafe<{ mensagem: string | null }[]>(
    `select public.assertiva_mensagem_erro('{}'::jsonb) as mensagem`);
  expect(vazio?.mensagem).toBeNull();
});