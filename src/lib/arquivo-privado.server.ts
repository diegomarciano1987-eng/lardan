/** Download on each authenticated request; never issue transferable storage access. */
export async function lerArquivoPrivado(
  storage: { from: (bucket: string) => { download: (path: string) => PromiseLike<{ data: Blob | null; error: unknown }> } },
  bucket: string,
  path: string,
): Promise<string> {
  const { data, error } = await storage.from(bucket).download(path);
  if (error || !data) throw new Error("Não foi possível abrir o arquivo.");
  const bytes = new Uint8Array(await data.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const mime = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(data.type) ? data.type : "application/octet-stream";
  return `data:${mime};base64,${btoa(binary)}`;
}