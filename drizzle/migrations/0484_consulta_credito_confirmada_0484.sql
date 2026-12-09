-- 0484 — consulta de crédito automática do site só para quem comprovou o contato (chave captacao_config.consulta_exige_whatsapp; ausente = desligada).
CREATE OR REPLACE FUNCTION public.captacao_consulta_liberada(_lead uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  select
    coalesce((select c.valor = 'true'::jsonb from public.captacao_config c where c.chave = 'consulta_exige_whatsapp'), false) is not true
    or exists (select 1 from public.leads l where l.id = _lead and l.representante_origem = 'manual')
    or exists (select 1 from public.candidatura_testes t
                where t.lead_id = _lead and t.concluido_em is not null and t.cancelado_em is null and t.origem in ('equipe', 'representante'))
    or exists (select 1 from public.lara_mensagens m where m.lead_id = _lead and m.direcao = 'entrada')
    or exists (select 1 from public.candidatura_credito_consultas q
                where q.lead_id = _lead and q.situacao <> 'erro' and q.consultado_em >= now() - interval '30 days')
$$;
REVOKE ALL ON FUNCTION public.captacao_consulta_liberada(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captacao_consulta_liberada(uuid) TO service_role;

-- A resposta dela no WhatsApp devolve a análise que estava esperando para a fila, na hora.
CREATE OR REPLACE FUNCTION public.captacao_fila_ao_responder()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.direcao = 'entrada' AND NEW.lead_id IS NOT NULL THEN
    UPDATE public.captacao_fila SET proxima_em = now(), criado_em = now(), tentativas = 0, erro = NULL
     WHERE lead_id = NEW.lead_id AND feito_em IS NULL AND erro LIKE 'Aguardando a candidata responder no WhatsApp%';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.captacao_fila_ao_responder() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS captacao_fila_ao_responder ON public.lara_mensagens;
CREATE TRIGGER captacao_fila_ao_responder AFTER INSERT ON public.lara_mensagens
FOR EACH ROW EXECUTE FUNCTION public.captacao_fila_ao_responder();