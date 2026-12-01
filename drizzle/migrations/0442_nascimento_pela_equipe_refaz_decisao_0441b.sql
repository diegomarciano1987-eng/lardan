-- 0441b — a data de nascimento preenchida pela equipe na ficha também refaz a decisão (antes ficava parada na Análise)
CREATE OR REPLACE FUNCTION public.candidatura_nascimento_definir(_lead uuid, _data date, _usuario uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _usuario IS NOT NULL AND NOT public.has_capability(_usuario, 'candidaturas.edit') THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  IF _data IS NULL OR _data <= DATE '1900-01-01' OR _data > current_date THEN RAISE EXCEPTION 'Data de nascimento inválida.'; END IF;
  UPDATE leads SET data_nascimento = _data WHERE id = _lead;
  IF NOT FOUND THEN RAISE EXCEPTION 'Candidatura não encontrada.'; END IF;
  IF _usuario IS NOT NULL THEN
    PERFORM public.crm_log(_lead, 'dados', 'Data de nascimento informada pela equipe', NULL, '{}'::jsonb, _usuario);
    -- 0441: com a data, a regra por idade vale sobre o score já consultado e a decisão é refeita sozinha
    IF EXISTS (SELECT 1 FROM leads l WHERE l.id = _lead AND l.outcome = 'aberta' AND l.archived_at IS NULL)
       AND EXISTS (SELECT 1 FROM candidatura_testes t WHERE t.lead_id = _lead AND t.concluido_em IS NOT NULL AND t.cancelado_em IS NULL)
       AND coalesce((public.candidatura_credito_reaplicar(_lead)->>'mudou')::boolean, false) THEN
      INSERT INTO captacao_fila (lead_id, proxima_em, tentativas) VALUES (_lead, now(), 0)
      ON CONFLICT (lead_id) DO UPDATE SET feito_em = NULL, tentativas = 0, proxima_em = now(), erro = NULL;
    END IF;
  END IF;
END $function$;