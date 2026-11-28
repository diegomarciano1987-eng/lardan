CREATE OR REPLACE FUNCTION public.captacao_fila_pegar(_n integer DEFAULT 10)
RETURNS SETOF uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  RETURN QUERY
  UPDATE captacao_fila f SET tentativas = f.tentativas + 1,
         proxima_em = now() + make_interval(mins => least(15, 2 * (f.tentativas + 1)))
   WHERE f.lead_id IN (SELECT q.lead_id FROM captacao_fila q JOIN leads l ON l.id = q.lead_id
                        WHERE q.feito_em IS NULL AND q.proxima_em <= now() AND q.criado_em > now() - interval '3 days'
                          AND l.outcome = 'aberta' AND l.archived_at IS NULL
                        ORDER BY q.proxima_em LIMIT least(greatest(coalesce(_n, 10), 1), 50) FOR UPDATE OF q SKIP LOCKED)
  RETURNING f.lead_id;
END $$;
REVOKE ALL ON FUNCTION public.captacao_fila_pegar(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captacao_fila_pegar(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.captacao_fila_saude()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.crm_require('candidaturas.view');
  RETURN (
    SELECT jsonb_build_object(
      'esperando', count(*),
      'com_erro', count(*) FILTER (WHERE q.erro IS NOT NULL),
      'desde', min(q.criado_em) FILTER (WHERE q.erro IS NOT NULL),
      'ultimo_erro', (SELECT q2.erro FROM captacao_fila q2 JOIN leads l2 ON l2.id = q2.lead_id
                       WHERE q2.feito_em IS NULL AND q2.erro IS NOT NULL AND l2.outcome = 'aberta'
                       ORDER BY q2.proxima_em DESC LIMIT 1),
      'proxima', min(q.proxima_em))
    FROM captacao_fila q JOIN leads l ON l.id = q.lead_id
   WHERE q.feito_em IS NULL AND l.outcome = 'aberta' AND l.archived_at IS NULL AND q.criado_em > now() - interval '3 days');
END $$;
REVOKE ALL ON FUNCTION public.captacao_fila_saude() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.captacao_fila_saude() TO authenticated;

CREATE OR REPLACE FUNCTION public.captacao_fila_tentar_agora()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  PERFORM public.crm_require('candidaturas.edit');
  UPDATE captacao_fila q SET proxima_em = now(), criado_em = greatest(q.criado_em, now() - interval '2 days')
    FROM leads l
   WHERE l.id = q.lead_id AND q.feito_em IS NULL AND l.outcome = 'aberta' AND l.archived_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (auth.uid(), 'captacao.fila.tentar_agora', 'captacao_fila', NULL, jsonb_build_object('candidatas', n));
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.captacao_fila_tentar_agora() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.captacao_fila_tentar_agora() TO authenticated;

UPDATE public.captacao_fila q SET proxima_em = now(), criado_em = greatest(q.criado_em, now() - interval '2 days')
  FROM public.leads l
 WHERE l.id = q.lead_id AND q.feito_em IS NULL AND q.erro IS NOT NULL AND l.outcome = 'aberta' AND l.archived_at IS NULL
   AND q.criado_em > now() - interval '7 days';