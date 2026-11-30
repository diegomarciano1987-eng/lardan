/**
 * 0439 — A Lara ouve: o áudio do WhatsApp é baixado da Meta, transcrito e descartado.
 * Só o texto fica na conversa; o arquivo nunca é guardado. Falha aqui não derruba a conversa:
 * a rotina tenta de novo e, se não der, a Lara pede para a candidata escrever.
 */
import { transcribeAudio } from "@lovable.dev/ai-gateway";

export const MODELO_TRANSCRICAO = "openai/gpt-transcribe";
/** 8 MB cobre áudios longos de WhatsApp (ogg/opus) sem pesar no servidor. */
const LIMITE_BYTES = 8 * 1024 * 1024;
const EXTENSAO: Record<string, string> = {
  "audio/ogg": "ogg", "audio/opus": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "m4a", "audio/amr": "amr", "audio/wav": "wav", "audio/webm": "webm",
};

export async function transcreverMidia(midiaId: string): Promise<string> {
  const { baixarMidia } = await import("./meta.server");
  const { dados, mime } = await baixarMidia(midiaId, LIMITE_BYTES);
  const tipo = (mime.split(";")[0] ?? "").trim().toLowerCase() || "audio/ogg";
  const arquivo = new File([dados], `audio.${EXTENSAO[tipo] ?? "ogg"}`, { type: tipo });
  const resposta = await transcribeAudio({ model: MODELO_TRANSCRICAO, file: arquivo, language: "pt" });
  const texto = typeof resposta === "string" ? resposta : resposta.text;
  return (texto ?? "").replace(/\s+/g, " ").trim().slice(0, 4000);
}
