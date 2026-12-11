import { beforeEach, expect, mock, test } from "bun:test";

type Handler = (args: { data: { id?: string; lead?: string; envioId?: string; motivo?: string }; context: unknown }) => Promise<unknown>;
mock.module("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (handler: Handler) => handler };
  return builder;
} }));
mock.module("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
let permitido = true, revogarAoBaixar = false, downloads = 0;
const storage = { from: () => ({ download: async () => {
  downloads++;
  if (revogarAoBaixar) permitido = false;
  return { data: new Blob(["arquivo protegido"], { type: "application/pdf" }), error: null };
} }) };
mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  storage,
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { storage_path: "comprovantes/prova.pdf" } }) }) }) }),
} }));
const context = { userId: crypto.randomUUID(), supabase: { rpc: async (name: string) => {
  if (name === "cob_pode_ler") return { data: permitido, error: null };
  if (!permitido) return { data: null, error: { message: "sem_permissao" } };
  return { data: { aprovada: true, link: null, itens: [{ id: "doc", tipo: "comprovante", path: "prova.pdf", mime: "application/pdf" }] }, error: null };
} } };
const { abrirComprovante } = await import("../src/lib/cobranca.functions");
const { documentosDaCandidata } = await import("../src/lib/captacao/documentos.functions");
const { correiosEtiqueta, correiosCancelarEnvio } = await import("../src/lib/correios/correios.functions");
const abrir = abrirComprovante as unknown as Handler;
const documentos = documentosDaCandidata as unknown as Handler;
beforeEach(() => { permitido = true; revogarAoBaixar = false; downloads = 0; });

test("comprovante: retirada da permissão bloqueia novo download antes do cofre", async () => {
  permitido = false;
  await expect(abrir({ data: { id: crypto.randomUUID() }, context })).rejects.toThrow("Sem permissão");
  expect(downloads).toBe(0);
});
test("comprovante: retirada durante o download impede devolver o arquivo", async () => {
  revogarAoBaixar = true;
  await expect(abrir({ data: { id: crypto.randomUUID() }, context })).rejects.toThrow("Sem permissão");
  expect(downloads).toBe(1);
});
test("documentos: acesso permitido devolve arquivo, não link assinado", async () => {
  const result = await documentos({ data: { lead: crypto.randomUUID() }, context }) as { itens: { url: string }[] };
  expect(result.itens[0]?.url).toBe(`data:application/pdf;base64,${btoa("arquivo protegido")}`);
});
test("documentos: retirada durante a leitura bloqueia a resposta", async () => {
  revogarAoBaixar = true;
  await expect(documentos({ data: { lead: crypto.randomUUID() }, context })).rejects.toThrow("Sem permissão");
  expect(downloads).toBe(1);
});
const foraDaCarteira = { userId: crypto.randomUUID(), supabase: { rpc: async (name: string) => ({ data: name === "correios_pode", error: null }) } };
test("etiqueta: permissão geral não permite ler envio de outra carteira", async () => {
  await expect((correiosEtiqueta as unknown as Handler)({ data: { envioId: crypto.randomUUID() }, context: foraDaCarteira })).rejects.toThrow("Sem permissão para este envio");
  expect(downloads).toBe(0);
});
test("cancelamento: envio de outra carteira é recusado antes dos Correios", async () => {
  await expect((correiosCancelarEnvio as unknown as Handler)({ data: { envioId: crypto.randomUUID(), motivo: "Correção" }, context: foraDaCarteira })).rejects.toThrow("Sem permissão para este envio");
  expect(downloads).toBe(0);
});