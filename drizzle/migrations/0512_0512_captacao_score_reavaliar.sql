-- 0512 — Reavaliação das candidatas do site paradas na Análise só pelo score, depois que a regra por idade mudou (Diego, 10/12).
-- Só serviço. Usa a consulta já paga (até 30 dias); nunca consulta de novo. Quem passa segue pelo caminho oficial (captacao_decidir).
CREATE OR REPLACE FUNCTION public.captacao_score_reavaliar(_executar boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; v_min int; v_mot text; v_dec jsonb; saida jsonb := '[]'::jsonb; fora jsonb := '[]'::jsonb;
BEGIN
  PERFORM public.fiscal_focus_exigir_servidor();
  FOR r IN
    SELECT l.id, l.full_name, c.id AS consulta, c.score, c.idade, c.score_minimo, c.resultado, c.motivo, c.consultado_em, c.situacao
      FROM leads l
      JOIN LATERAL (SELECT d.* FROM captacao_decisoes d WHERE d.lead_id = l.id ORDER BY d.decidido_em DESC LIMIT 1) d ON true
      JOIN LATERAL (SELECT c.* FROM candidatura_credito_consultas c WHERE c.lead_id = l.id ORDER BY c.consultado_em DESC LIMIT 1) c ON true
     WHERE l.outcome = 'aberta' AND l.archived_at IS NULL AND public.captacao_canal(l) = 'site'
       AND d.decisao = 'revisao' AND cardinality(d.motivos) = 1 AND d.motivos[1] LIKE 'Crédito: Score % abaixo de %'
       AND public.crm_lead_maleta(l) IS NULL
     ORDER BY c.consultado_em
  LOOP
    SELECT score_min INTO v_min FROM candidatura_credito_regras WHERE r.idade BETWEEN idade_min AND idade_max ORDER BY idade_min LIMIT 1;
    IF r.situacao <> 'ok' OR r.score IS NULL OR r.idade IS NULL OR v_min IS NULL OR r.score < v_min THEN
      fora := fora || jsonb_build_object('lead', r.id, 'nome', r.full_name, 'score', r.score, 'minimo', v_min, 'porque', 'score continua abaixo da regra');
      CONTINUE;
    END IF;
    IF r.consultado_em < now() - interval '30 days' THEN
      fora := fora || jsonb_build_object('lead', r.id, 'nome', r.full_name, 'score', r.score, 'minimo', v_min, 'porque', 'consulta com mais de 30 dias: precisa de nova consulta');
      CONTINUE;
    END IF;
    v_mot := 'Score ' || r.score || ' ≥ ' || v_min || ' (mínimo para ' || r.idade || ' anos).';
    IF _executar THEN
      UPDATE candidatura_credito_consultas SET score_minimo = v_min, resultado = 'aprovada_regra', motivo = v_mot WHERE id = r.consulta;
      PERFORM public.crm_log(r.id, 'credito', 'Regra de crédito nova aplicada ao score já consultado: dentro da regra', v_mot, '{}'::jsonb, NULL);
      INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
      VALUES (NULL, 'candidatura.credito_regra_reaplicada', 'leads', r.id::text,
              jsonb_build_object('consulta', r.consulta, 'origem', 'reavaliacao_score',
                                 'antes', jsonb_build_object('resultado', r.resultado, 'motivo', r.motivo, 'score_minimo', r.score_minimo),
                                 'depois', jsonb_build_object('resultado', 'aprovada_regra', 'motivo', v_mot, 'score_minimo', v_min)));
      v_dec := public.captacao_decidir(r.id);
    END IF;
    saida := saida || jsonb_build_object('lead', r.id, 'nome', r.full_name, 'score', r.score, 'minimo', v_min, 'idade', r.idade,
                                         'decisao', CASE WHEN _executar THEN v_dec->>'decisao' END);
  END LOOP;
  RETURN jsonb_build_object('executado', _executar, 'passam', saida, 'continuam', fora);
END $function$;
REVOKE ALL ON FUNCTION public.captacao_score_reavaliar(boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.captacao_score_reavaliar(boolean) TO service_role;
