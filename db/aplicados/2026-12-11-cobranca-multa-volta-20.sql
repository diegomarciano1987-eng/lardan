-- 11/12/2026 — Diego: voltar a multa por atraso para os 20% definidos pela Larissa (o 2% de mais cedo foi engano dele).
WITH antes AS (SELECT to_jsonb(c) j FROM cob_config c),
upd AS (UPDATE cob_config SET multa_pct = 20, updated_by = '934884cf-48c0-42ed-bb8f-d0f6ec330d7f', updated_at = now() WHERE id AND multa_pct = 2 RETURNING multa_pct, juros_mes_pct, carencia_dias)
INSERT INTO audit_logs(actor_id, action, entity, entity_id, payload)
SELECT '934884cf-48c0-42ed-bb8f-d0f6ec330d7f', 'cob_config_salvar', 'cob_config', null,
  jsonb_build_object('antes', (SELECT j FROM antes), 'multa', u.multa_pct, 'juros', u.juros_mes_pct, 'carencia', u.carencia_dias, 'origem', 'Diego em 11/12/2026: voltar para os 20% definidos pela Larissa')
FROM upd u;
