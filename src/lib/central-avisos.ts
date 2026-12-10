/**
 * 0520 — Central de avisos (sino do topo). Leitura e "lido" passam só pelas rotinas do banco,
 * que mostram a cada pessoa apenas os avisos que ela tem permissão para ver.
 */
import { supabase } from "@/integrations/supabase/client";

export type CategoriaAviso = "financeiro" | "anomalia" | "comercial" | "captacao";
export type GravidadeAviso = "info" | "atencao" | "critico";
export interface Aviso {
  id: string;
  categoria: CategoriaAviso;
  gravidade: GravidadeAviso;
  titulo: string;
  texto: string;
  link: string | null;
  criado_em: string;
  lido: boolean;
}
export interface MeusAvisos { gerado_em: string | null; nao_lidos: number; itens: Aviso[] }

export const ROTULO_CATEGORIA: Record<CategoriaAviso, string> = {
  financeiro: "Financeiro",
  anomalia: "Anomalias",
  comercial: "Comercial",
  captacao: "Captação",
};

async function rpc<T>(fn: string, args: object = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new Error(error.message);
  return data as unknown as T;
}

export const meusAvisos = () => rpc<MeusAvisos>("central_avisos_meus");
export const marcarAvisosLidos = (ids?: string[]) => rpc<number>("central_avisos_marcar_lidos", ids ? { _ids: ids } : {});

/** "agora", "há 12 min", "há 3 h", "ontem", "há 4 dias". */
export function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60_000));
  if (min < 2) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}
