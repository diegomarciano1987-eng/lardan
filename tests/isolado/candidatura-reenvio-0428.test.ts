/**
 * 0428 (Diego, 28/11/2026) — reenvio com o mesmo CPF reabre a candidatura arquivada, troca nome/contato,
 * arquiva testes antigos e deixa a Lara começar; busca sem falso positivo; ordem da fila.
 * Banco ISOLADO, dados sintéticos. A Meta não é chamada.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, rpcServico, type Conta } from "./base";

const um = async <T>(sql: string, p: unknown[] = []) => ((await adm.unsafe(sql, p)) as T[])[0]!;
const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let master: Conta;

function cpf(): string {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (arr: number[]) => { const s = arr.reduce((a, d, i) => a + d * (arr.length + 1 - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(n); const d2 = dv([...n, d1]);
  return [...n, d1, d2].join("");
}
const zap = () => `4399${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const payload = (o: { doc: string; whatsapp: string; nome?: string; sobrenome?: string; email?: string }) => ({
  first_name: o.nome ?? "Cinthia", last_name: o.sobrenome ?? `Fiamengo ${marca}`, cpf: o.doc, whatsapp: o.whatsapp,
  email: o.email, city: "Londrina", uf: "PR", privacy_version: "v1", dream: "Minha casa",
});
const enviar = (p: Record<string, unknown>) =>
  rpcServico<{ protocol: string; duplicate: boolean }>("submit_candidatura", { _payload: p, _tracking: {} });
const lead = (protocolo: string) => um<{ id: string; full_name: string; whatsapp_norm: string; archived_at: string | null; outcome: string; k: string }>(
  `select l.id, l.full_name, l.whatsapp_norm, l.archived_at, l.outcome, s.key k from public.leads l join public.candidatura_stages s on s.id=l.stage_id where l.protocol=$1`, [protocolo]);
async function ligar(v: boolean) {
  await adm.unsafe(`insert into public.captacao_config (chave, valor) values ('lara_ativa', $1::text::jsonb) on conflict (chave) do update set valor = excluded.valor`, [JSON.stringify(v)]);
}

beforeAll(async () => {
  master = await criarConta({ nome: `r28-master-${marca}`, papeis: ["master"], comParty: true });
});
afterAll(async () => { await ligar(false); });

describe("0428: reenvio com o mesmo CPF", () => {
  test("lead arquivado com o mesmo WhatsApp: reabre em Nova candidatura, arquiva o teste antigo, cria link novo e chama a Lara", async () => {
    const doc = cpf();
    const whatsappOriginal = zap();
    const antigo = await enviar(payload({ doc, whatsapp: whatsappOriginal, nome: "TESTE", sobrenome: "SMALLDATA DO MÊS" }));
    const p = antigo.dados!.protocol;
    const l0 = await lead(p);
    // teste antigo concluído e lead arquivado (como o caso real)
    await adm.unsafe(`insert into public.candidatura_testes (lead_id, token, origem, expira_em, concluido_em, respostas)
                      values ($1, md5(random()::text)||md5(random()::text), 'site', now()+interval '10 days', now(), '{}'::jsonb)`, [l0.id]);
    await adm.unsafe(`update public.leads set archived_at = now() - interval '16 days' where id=$1`, [l0.id]);

    const novoZap = whatsappOriginal;
    const r = await enviar(payload({ doc, whatsapp: novoZap }));
    expect(r.dados).toMatchObject({ protocol: p, duplicate: true });
    const re = await rpcServico<{ aberta: boolean; reaberta: boolean; mesmo_contato: boolean; teste_concluido: boolean }>(
      "captacao_reenvio", { _protocolo: p, _payload: payload({ doc, whatsapp: novoZap }) });
    expect(re.dados).toMatchObject({ aberta: true, reaberta: true, mesmo_contato: true, teste_concluido: false });

    const l1 = await lead(p);
    expect(l1.archived_at).toBeNull();
    expect(l1.outcome).toBe("aberta");
    expect(l1.k).toBe("nova");
    expect(l1.full_name).toBe(`Cinthia Fiamengo ${marca}`);
    expect(l1.whatsapp_norm).toBe(novoZap);
    const vivos = await um<{ n: number }>(`select count(*)::int n from public.candidatura_testes where lead_id=$1 and cancelado_em is null`, [l1.id]);
    expect(vivos.n).toBe(0);

    const token = await rpcServico<string>("candidatura_teste_site", { _protocolo: p, _site: { horas_semana: "3a6" }, _aceite: "aceito" });
    expect(token.dados).toMatch(/^[a-f0-9]{64}$/);
    // segundo pedido devolve o mesmo teste em aberto (a mesma candidata recarregou a página)
    const de_novo = await rpcServico<string>("candidatura_teste_site", { _protocolo: p, _site: {}, _aceite: "aceito" });
    expect(de_novo.dados).toBe(token.dados);

    await ligar(true);
    const ini = await rpcServico<{ iniciada: boolean }>("lara_iniciar_protocolo", { _protocolo: p });
    expect(ini.dados!.iniciada).toBe(true);
    const f = await um<{ n: number }>(`select count(*)::int n from public.lara_fila where lead_id=$1 and conteudo->>'template'='lara_candidatura_recebida'`, [l1.id]);
    expect(f.n).toBe(1);
  });

  test("lead aberto com outro WhatsApp e e-mail: não troca os dados de quem cadastrou primeiro", async () => {
    const doc = cpf();
    const zapPrimeira = zap();
    const p = (await enviar(payload({ doc, whatsapp: zapPrimeira, nome: "Ana", sobrenome: "Primeira" }))).dados!.protocol;
    const re = await rpcServico<{ aberta: boolean; mesmo_contato: boolean; motivo: string }>(
      "captacao_reenvio", { _protocolo: p, _payload: payload({ doc, whatsapp: zap(), nome: "Outra", sobrenome: "Pessoa" }) });
    expect(re.dados).toMatchObject({ aberta: true, mesmo_contato: false, motivo: "contato_diferente" });
    const l = await lead(p);
    expect(l.full_name).toBe("Ana Primeira");
    expect(l.whatsapp_norm).toBe(zapPrimeira);
  });

  test("conversa antiga de candidatura arquivada: a Lara recomeça depois da reabertura (e continua idempotente)", async () => {
    await ligar(true);
    const doc = cpf();
    const w = zap();
    const p = (await enviar(payload({ doc, whatsapp: w }))).dados!.protocol;
    expect((await rpcServico<{ iniciada: boolean }>("lara_iniciar_protocolo", { _protocolo: p })).dados!.iniciada).toBe(true);
    const l0 = await lead(p);
    await adm.unsafe(`update public.lara_conversas set estado='expirada', atualizado_em = now() - interval '3 days' where lead_id=$1`, [l0.id]);
    await adm.unsafe(`update public.leads set archived_at = now() - interval '2 days', stage_entered_at = now() - interval '3 days' where id=$1`, [l0.id]);
    expect((await rpcServico<{ iniciada: boolean; motivo: string }>("lara_iniciar_protocolo", { _protocolo: p })).dados!.motivo).toBe("fora_do_site_ou_encerrada");
    await rpcServico("captacao_reenvio", { _protocolo: p, _payload: payload({ doc, whatsapp: w }) });
    expect((await rpcServico<{ iniciada: boolean }>("lara_iniciar_protocolo", { _protocolo: p })).dados!.iniciada).toBe(true);
    expect((await rpcServico<{ iniciada: boolean }>("lara_iniciar_protocolo", { _protocolo: p })).dados!.iniciada).toBe(false);
    const f = await um<{ n: number }>(`select count(*)::int n from public.lara_fila where lead_id=$1 and conteudo->>'template'='lara_candidatura_recebida'`, [l0.id]);
    expect(f.n).toBe(2);
  });

  test("Lara desligada: o motivo fica escrito na ficha", async () => {
    await ligar(false);
    const p = (await enviar(payload({ doc: cpf(), whatsapp: zap() }))).dados!.protocol;
    const r = await rpcServico<{ iniciada: boolean; motivo: string }>("lara_iniciar_protocolo", { _protocolo: p });
    expect(r.dados).toMatchObject({ iniciada: false, motivo: "lara_desligada" });
    const l = await lead(p);
    const ev = await um<{ n: number }>(`select count(*)::int n from public.lead_events where lead_id=$1 and title='Lara não iniciou a conversa'`, [l.id]);
    expect(ev.n).toBe(1);
  });
});

describe("0483: mesmo CPF com outro contato não mexe na candidatura em andamento", () => {
  const foto = (protocolo: string) => um<{ n: number; rep: string | null; toque: string; nome: string }>(
    `select submissions_count n, representante_party_id rep, last_touch::text toque, full_name nome from public.leads where protocol=$1`, [protocolo]);
  test("outro WhatsApp e outro e-mail: nada muda e o servidor é avisado; mesmo WhatsApp: atualiza", async () => {
    const doc = cpf(); const w = zap();
    const p1 = await enviar(payload({ doc, whatsapp: w, email: `dona-${marca}@ex.com` }));
    expect(p1.erro).toBeNull();
    const antes = await foto(p1.dados.protocol);
    const intr = await rpcServico<{ protocol: string; duplicate: boolean; pode_atualizar: boolean }>("submit_candidatura", {
      _payload: payload({ doc, whatsapp: zap(), email: `outra-${marca}@ex.com`, nome: "Intrusa" }), _tracking: { landing_page: "/x" } });
    expect(intr.erro).toBeNull();
    expect({ dup: intr.dados.duplicate, pode: intr.dados.pode_atualizar, prot: intr.dados.protocol }).toEqual({ dup: true, pode: false, prot: p1.dados.protocol });
    expect(await foto(p1.dados.protocol)).toEqual(antes);
    const dona = await rpcServico<{ duplicate: boolean; pode_atualizar: boolean }>("submit_candidatura", {
      _payload: payload({ doc, whatsapp: w, email: `qualquer-${marca}@ex.com` }), _tracking: {} });
    expect(dona.dados.pode_atualizar).toBe(true);
    expect((await foto(p1.dados.protocol)).n).toBe(antes.n + 1);
  });
  test("candidatura arquivada: o envio com o mesmo contato continua podendo reabrir", async () => {
    const doc = cpf(); const original = zap();
    const p1 = await enviar(payload({ doc, whatsapp: original }));
    await adm.unsafe(`update public.leads set archived_at = now() where protocol=$1`, [p1.dados.protocol]);
    const de_novo = await rpcServico<{ pode_atualizar: boolean }>("submit_candidatura", { _payload: payload({ doc, whatsapp: original }), _tracking: {} });
    expect(de_novo.dados.pode_atualizar).toBe(true);
    const re = await rpcServico<{ aberta: boolean; reaberta: boolean; mesmo_contato: boolean }>(
      "captacao_reenvio", { _protocolo: p1.dados.protocol, _payload: payload({ doc, whatsapp: original }) });
    expect(re.dados).toMatchObject({ aberta: true, reaberta: true, mesmo_contato: true });
  });

  test("0486: candidatura arquivada com outro WhatsApp e e-mail não muda nem reabre", async () => {
    const doc = cpf(); const original = zap();
    const p1 = await enviar(payload({ doc, whatsapp: original, email: `dona-${marca}@ex.com`, nome: "Ana", sobrenome: "Original" }));
    await adm.unsafe("update public.leads set archived_at=now() where protocol=$1", [p1.dados.protocol]);
    const antes = await lead(p1.dados.protocol);
    const intruso = payload({ doc, whatsapp: zap(), email: `intruso-${marca}@ex.com`, nome: "Outra", sobrenome: "Pessoa" });
    const sub = await rpcServico<{ pode_atualizar: boolean }>("submit_candidatura", { _payload: intruso, _tracking: {} });
    expect(sub.dados.pode_atualizar).toBe(false);
    const re = await rpcServico<{ aberta: boolean; reaberta: boolean; mesmo_contato: boolean }>(
      "captacao_reenvio", { _protocolo: p1.dados.protocol, _payload: intruso });
    expect(re.dados).toMatchObject({ aberta: false, reaberta: false, mesmo_contato: false });
    expect(await lead(p1.dados.protocol)).toEqual(antes);
  });
});

describe("0428: busca e ordem", () => {
  test("'ana' não traz quem não tem 'ana'; nome sem acento e com duas palavras; CPF completo", async () => {
    const doc = cpf();
    const pAna = (await enviar(payload({ doc, whatsapp: zap(), nome: "Ána", sobrenome: `Vitória ${marca}` }))).dados!.protocol;
    const pKa = (await enviar(payload({ doc: cpf(), whatsapp: zap(), nome: "Kawane", sobrenome: `Oliveira ${marca}` }))).dados!.protocol;
    const lista = async (q: string) => {
      const r = await rpc<{ itens: { protocolo: string }[] }>(master, "crm_list", { _f: { q }, _limit: 200 });
      expect(r.erro).toBeNull();
      return r.dados!.itens.map((i) => i.protocolo);
    };
    const porNome = await lista(`ana vitoria ${marca}`);
    expect(porNome).toContain(pAna);
    expect(porNome).not.toContain(pKa);
    expect(await lista(`ana ${marca}`)).not.toContain(pKa);
    expect(await lista(doc)).toEqual([pAna]);
  });

  test("ordem: novos e antigos invertem a Lista; Fila aceita os três modos", async () => {
    const a = (await enviar(payload({ doc: cpf(), whatsapp: zap(), nome: "Ordem", sobrenome: `Um ${marca}` }))).dados!.protocol;
    const b = (await enviar(payload({ doc: cpf(), whatsapp: zap(), nome: "Ordem", sobrenome: `Dois ${marca}` }))).dados!.protocol;
    await adm.unsafe(`update public.candidatura_submissions set created_at = now() - interval '2 days' where protocol=$1`, [a]);
    const lista = async (ordem: string) =>
      (await rpc<{ itens: { protocolo: string }[] }>(master, "crm_list", { _f: { q: `ordem ${marca}`, ordem }, _limit: 50 })).dados!.itens.map((i) => i.protocolo);
    expect(await lista("novos")).toEqual([b, a]);
    expect(await lista("antigos")).toEqual([a, b]);
    for (const ordem of ["prioridade", "novos", "antigos"]) {
      const r = await rpc<{ ordem: string; itens: { protocolo: string }[] }>(master, "crm_fila_atendimento", { _f: { q: `ordem ${marca}`, ordem } });
      expect(r.erro).toBeNull();
      expect(r.dados!.ordem).toBe(ordem);
    }
    const novos = await rpc<{ itens: { protocolo: string }[] }>(master, "crm_fila_atendimento", { _f: { q: `ordem ${marca}`, ordem: "novos" } });
    expect(novos.dados!.itens.map((i) => i.protocolo)).toEqual([b, a]);
  });
});
