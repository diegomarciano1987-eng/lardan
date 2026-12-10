import { supabase } from "@/integrations/supabase/client";

/**
 * Ativa ou desativa uma colaboradora (0518): situação do cadastro, papel de
 * colaboradora e código de acesso mudam juntos, com registro de quem fez.
 * Só Master ou Diretoria; a regra é conferida no banco.
 */
export async function definirSituacaoColaborador(partyId: string, ativo: boolean) {
  const { error } = await supabase.rpc("colaborador_situacao_definir", { _party: partyId, _ativo: ativo });
  if (error) throw new Error(error.message);
}
