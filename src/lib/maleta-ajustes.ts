import { supabase } from '@/integrations/supabase/client';
import type { ViaExtra } from '@/lib/maletas';

export async function alterarEntregaExtra(movement: string, via: ViaExtra, motivo: string, esperada: string | null) {
  const { data, error } = await supabase.rpc('kit_acrescimo_via_alterar', { _movement: movement, _via: via, _motivo: motivo, _esperada: esperada } as never);
  if (error) throw error;
  return data;
}
export async function alterarDataAcerto(cycle: string, dataAcerto: string, motivo: string, esperada: string | null) {
  const { data, error } = await supabase.rpc('maleta_data_acerto_definir', { _cycle: cycle, _data: dataAcerto, _motivo: motivo, _esperada: esperada } as never);
  if (error) throw error;
  return data;
}