/**
 * Cria (ou devolve o em aberto) o link do teste logo depois da candidatura do site.
 * 0428: no reenvio só é chamado quando captacao_reenvio confirmou a mesma pessoa (WhatsApp/e-mail) ou reabriu
 * uma candidatura encerrada (testes antigos arquivados) — o link de outra pessoa nunca é entregue.
 */
export async function criarTesteDoSite(protocolo: string, site: { experiencia_venda?: string | undefined; horas_semana?: string | undefined }, aceite: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("candidatura_teste_site", { _protocolo: protocolo, _site: site as never, _aceite: aceite });
  if (error) { console.error("[candidatura] teste do site não criado:", error.message); return null; }
  return (data as string | null) ?? null;
}
