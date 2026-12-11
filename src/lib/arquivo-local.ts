/** Local browser copy of already-authorized bytes, not a storage credential. */
export function arquivoLocalUrl(url: string): string {
  if (!url.startsWith("data:")) return url;
  const match = /^data:([^;]+);base64,(.*)$/.exec(url);
  if (!match?.[1] || match[2] === undefined) throw new Error("Arquivo inválido.");
  const binary = atob(match[2]);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: match[1] }));
}