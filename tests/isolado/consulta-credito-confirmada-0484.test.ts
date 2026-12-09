/**
 * 0484 — Consulta de crédito automática do site só para quem comprovou o contato. Banco ISOLADO.
 *  1. Trava desligada (padrão): libera como sempre.
 *  2. Trava ligada: candidata do site sem resposta no WhatsApp não é liberada.
 *  3. A resposta dela libera e devolve a análise para a fila na hora.
 *  4. Teste aberto pela equipe libera sem resposta.
 *  5. Ninguém logado chama a conferência direto.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, rpcServico, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const ESPERA = "Aguardando a candidata responder no WhatsApp para a consulta de crédito sair sozinha.";
let alguem: Conta;
function cpf(): string {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (arr: number[]) => { const r = (arr.reduce((a, d, i) => a + d * (arr.length + 1 - i), 0) * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(n); return [...n, d1, dv([...n, d1])].join("");
}
const zap = () => `4398${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
async function candidata(): Promise<{ id: string; wa: string }> {
  const wa = zap();
  const r = await rpcServico<{ protocol: string }>("submit_candidatura", { _tracking: {}, _payload: {
    first_name: "Vera", last_name: `Prova ${marca}`, cpf: cpf(), whatsapp: wa, email: `v${wa}@ex.com`, city: "Londrina", uf: "PR", privacy_version: "v1", dream: "Casa" } });
  if (r.erro) throw new Error(r.erro);
  const [l] = (await adm.unsafe(`select id from public.leads where protocol=$1`, [r.dados.protocol])) as { id: string }[];
  return { id: l!.id, wa };
}
const liberada = async (lead: string) => ((await adm.unsafe(`select public.captacao_consulta_liberada($1) r`, [lead])) as { r: boolean }[])[0]!.r;
const trava = (v: boolean | null) => v === null
  ? adm.unsafe(`delete from public.captacao_config where chave='consulta_exige_whatsapp'`)
  : adm.unsafe(`insert into public.captacao_config (chave, valor) values ('consulta_exige_whatsapp', $1::text::jsonb) on conflict (chave) do update set valor = excluded.valor`, [JSON.stringify(v)]);

beforeAll(async () => { alguem = await criarConta({ nome: `c84-${marca}`, papeis: ["cobranca"], comParty: true }); });
afterAll(async () => { await trava(null); });

describe("Consulta automática só com contato comprovado (0484)", () => {
  test("1. trava desligada: libera como sempre", async () => {
    await trava(null);
    expect(await liberada((await candidata()).id)).toBe(true);
  });
  test("2 e 3. trava ligada: espera a resposta no WhatsApp; a resposta libera e reabre a fila", async () => {
    await trava(true);
    const c = await candidata();
    expect(await liberada(c.id)).toBe(false);
    await adm.unsafe(`insert into public.captacao_fila (lead_id, proxima_em, tentativas, erro) values ($1, now() + interval '15 minutes', 4, $2)
      on conflict (lead_id) do update set proxima_em = excluded.proxima_em, tentativas = 4, erro = excluded.erro, feito_em = null`, [c.id, ESPERA]);
    await adm.unsafe(`insert into public.lara_mensagens (lead_id, wa_id, direcao, tipo, texto, autor) values ($1, $2, 'saida', 'texto', 'Oi!', 'lara')`, [c.id, `55${c.wa}`]);
    expect(await liberada(c.id)).toBe(false); // mensagem nossa não comprova nada
    await adm.unsafe(`insert into public.lara_mensagens (lead_id, wa_id, direcao, tipo, texto, autor) values ($1, $2, 'entrada', 'texto', 'Sou eu', 'candidata')`, [c.id, `55${c.wa}`]);
    expect(await liberada(c.id)).toBe(true);
    const [f] = (await adm.unsafe(`select tentativas, erro, proxima_em <= now() agora from public.captacao_fila where lead_id=$1`, [c.id])) as { tentativas: number; erro: string | null; agora: boolean }[];
    expect(f).toEqual({ tentativas: 0, erro: null, agora: true });
  });
  test("4. teste aberto pela equipe libera sem resposta", async () => {
    await trava(true);
    const c = await candidata();
    await adm.unsafe(`update public.candidatura_testes set cancelado_em = now() where lead_id=$1 and cancelado_em is null`, [c.id]);
    await adm.unsafe(`insert into public.candidatura_testes (lead_id, token, origem, expira_em, concluido_em) values ($1, $2, 'equipe', now() + interval '1 day', now())`, [c.id, `tok-${marca}-${Math.random()}`]);
    expect(await liberada(c.id)).toBe(true);
  });
  test("5. usuário logado não chama a conferência direto", async () => {
    const c = await candidata();
    expect((await rpc(alguem, "captacao_consulta_liberada", { _lead: c.id })).ok).toBe(false);
  });
});
