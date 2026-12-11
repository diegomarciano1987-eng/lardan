import { expect, test } from "bun:test";
import { lerArquivoPrivado } from "../src/lib/arquivo-privado.server";
import { arquivoLocalUrl } from "../src/lib/arquivo-local";

test("comprovante é uma cópia de bytes, nunca uma credencial de download", async () => {
  let permitido = true;
  const storage = { from: (_bucket: string) => ({ download: async (_path: string) => permitido
    ? { data: new Blob(["comprovante privado"], { type: "application/pdf" }), error: null }
    : { data: null, error: new Error("revogado") } }) };
  const url = await lerArquivoPrivado(storage, "extratos-bancarios", "comprovantes/privado.pdf");
  expect(url).toBe(`data:application/pdf;base64,${btoa("comprovante privado")}`);
  permitido = false;
  await expect(lerArquivoPrivado(storage, "extratos-bancarios", "comprovantes/privado.pdf")).rejects.toThrow("Não foi possível abrir");
});
test("documento privado abre localmente sem conceder acesso ao cofre", async () => {
  const url = await lerArquivoPrivado({ from: () => ({ download: async () => ({ data: new Blob(["foto"], { type: "image/png" }), error: null }) }) }, "candidatura-documentos", "documento.png");
  const local = arquivoLocalUrl(url);
  try {
    expect(local.startsWith("blob:")).toBe(true);
    expect(await (await fetch(local)).text()).toBe("foto");
  } finally { URL.revokeObjectURL(local); }
});