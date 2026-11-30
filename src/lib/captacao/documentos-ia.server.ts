/**
 * 0435 — Somente servidor. Lê os 4 documentos da candidata com a IA (fotos privadas, sem guardar nada fora do Lardan)
 * e devolve a leitura para a regra de documentos-ia.ts decidir. Qualquer falha fica na fila para tentar de novo.
 */
import { streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { decidirConferencia, type Cadastro, type Conferencia, type LeituraDocumentos } from "./documentos-ia";

export const MODELO_CONFERENCIA = "openai/gpt-6.1-sol";
const BUCKET = "candidatura-documentos";
export type ArquivoDoc = { id: string; tipo: "documento" | "comprovante" | "selfie" | "fachada"; path: string; mime: string };

const Leitura = z.object({
  documento: z.object({ legivel: z.boolean(), tem_foto: z.boolean(), nome_lido: z.string(), cpf_lido: z.string(), parece_original: z.boolean() }),
  comprovante: z.object({ legivel: z.boolean(), eh_comprovante: z.boolean(), cidade_lida: z.string(), uf_lida: z.string() }),
  selfie: z.object({ tem_rosto: z.boolean(), segura_documento: z.boolean(), mesma_pessoa: z.enum(["sim", "nao", "incerto"]) }),
  fachada: z.object({ eh_frente_de_imovel: z.boolean() }),
});

const obj = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const B = { type: "boolean" } as const;
const S = { type: "string" } as const;
const ESQUEMA = obj({
  documento: obj({ legivel: B, tem_foto: B, nome_lido: S, cpf_lido: S, parece_original: B }),
  comprovante: obj({ legivel: B, eh_comprovante: B, cidade_lida: S, uf_lida: S }),
  selfie: obj({ tem_rosto: B, segura_documento: B, mesma_pessoa: { type: "string", enum: ["sim", "nao", "incerto"] } }),
  fachada: obj({ eh_frente_de_imovel: B }),
});

const ROTULO: Record<ArquivoDoc["tipo"], string> = {
  documento: "FOTO 1 — documento com foto (RG, CNH ou outro documento oficial):",
  comprovante: "FOTO 2 — comprovante de residência:",
  selfie: "FOTO 3 — selfie segurando o documento:",
  fachada: "FOTO 4 — frente da casa:",
};

const INSTRUCOES =
  "Você confere 4 fotos enviadas por uma candidata a revendedora de semijoias no Brasil. É uma conferência simples, sem perícia: só relate o que está visível. " +
  "Responda apenas com o JSON pedido.\n" +
  "documento: legivel = dá para ler nome e números; tem_foto = o documento mostra a foto de uma pessoa; nome_lido = o nome completo do TITULAR exatamente como está escrito " +
  "(não o nome dos pais; vazio se não der para ler); cpf_lido = os 11 dígitos do CPF do titular como aparecem no documento (vazio se o documento não mostra CPF ou não dá para ler; " +
  "nunca deduza nem complete dígitos); parece_original = false só se for claramente foto de uma tela, montagem, ou tiver texto visivelmente sobreposto ou recortado.\n" +
  "comprovante: eh_comprovante = é uma conta (luz, água, internet, telefone, banco) ou correspondência oficial com endereço; cidade_lida e uf_lida = cidade e UF do endereço de entrega " +
  "(vazio se não der para ler).\n" +
  "selfie: tem_rosto = aparece o rosto de uma pessoa; segura_documento = ela segura um documento junto ao rosto; mesma_pessoa = compare o rosto com a foto do documento da FOTO 1: " +
  "'sim', 'nao' só se for claramente outra pessoa, ou 'incerto'.\n" +
  "fachada: eh_frente_de_imovel = a foto mostra a frente/entrada de uma casa, prédio ou portão.";

async function baixar(d: ArquivoDoc) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const r = await supabaseAdmin.storage.from(BUCKET).download(d.path);
  if (r.error || !r.data) throw new Error(`Não foi possível abrir a foto (${d.tipo}).`);
  const buf = Buffer.from(await r.data.arrayBuffer());
  return `data:${d.mime};base64,${buf.toString("base64")}`;
}

export async function lerDocumentos(docs: ArquivoDoc[]): Promise<LeituraDocumentos> {
  const conteudo: (
    | { type: "input_text"; text: string }
    | { type: "input_image"; image_url: string; detail: "high" }
    | { type: "input_file"; filename: string; file_data: string }
  )[] = [];
  for (const tipo of ["documento", "comprovante", "selfie", "fachada"] as const) {
    const d = docs.find((x) => x.tipo === tipo);
    if (!d) throw new Error("Faltam fotos para conferir.");
    if (/heic|heif/.test(d.mime)) throw new Error("FORMATO: foto em formato do iPhone (HEIC) que a conferência automática não abre.");
    const dados = await baixar(d);
    conteudo.push({ type: "input_text", text: ROTULO[tipo] });
    conteudo.push(d.mime === "application/pdf" ? { type: "input_file", filename: "comprovante.pdf", file_data: dados } : { type: "input_image", image_url: dados, detail: "high" });
  }
  const fluxo = await streamResponse({
    model: MODELO_CONFERENCIA,
    reasoning: { effort: "low" },
    instructions: INSTRUCOES,
    input: [{ role: "user", content: conteudo }],
    text: { format: { type: "json_schema", name: "conferencia_documentos", strict: true, schema: ESQUEMA } },
  });
  let texto = "";
  for await (const ev of fluxo) {
    if (ev.type === "response.output_text.delta") texto += ev.delta;
  }
  return Leitura.parse(JSON.parse(texto));
}

export async function conferirDocumentos(docs: ArquivoDoc[], cadastro: Cadastro): Promise<Conferencia> {
  return decidirConferencia(await lerDocumentos(docs), cadastro);
}
