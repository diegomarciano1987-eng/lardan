-- 0499 (Diego, 10/12/2026)
-- 1) Acerto: o leitor reconhece a peça pelo código de barras (com ou sem zeros na frente e com ou sem o "U" de unidade),
--    pela referência da etiqueta, pelo código antigo e, no anel, pelo código-base sem o aro.
-- 2) Transferir maleta pronta para outra remessa/praça e outra consultora numa operação só, sem levar a carteira da
--    consultora anterior junto.

CREATE OR REPLACE FUNCTION public.codigo_leitura_norm(_c text, _sem_u boolean DEFAULT false)
 RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $fn$
  SELECT CASE WHEN x ~ '^[0-9]+$' THEN coalesce(nullif(ltrim(x, '0'), ''), '0') ELSE x END
    FROM (SELECT CASE WHEN _sem_u AND u ~ '[0-9]U$' THEN left(u, length(u) - 1) ELSE u END AS x
            FROM (SELECT upper(regexp_replace(coalesce(_c, ''), '\s', '', 'g')) AS u) a) b
$fn$;

CREATE OR REPLACE FUNCTION public.acerto_codigos(_cycle uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE ids uuid[];
BEGIN
  IF NOT public.acerto_pode(_cycle) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'variant_id', v.id, 'anel', public.anel_eh_produto(p.id),
      'referencia', coalesce(nullif(btrim(v.reference_code), ''), nullif(btrim(p.reference_code), '')),
      'fortes', (SELECT coalesce(jsonb_agg(DISTINCT public.codigo_leitura_norm(x)), '[]'::jsonb)
                   FROM unnest(ARRAY[v.barcode, v.sku]) x WHERE nullif(btrim(x), '') IS NOT NULL),
      'referencias', (SELECT coalesce(jsonb_agg(DISTINCT public.codigo_leitura_norm(x)), '[]'::jsonb)
                        FROM unnest(ARRAY[v.reference_code, p.reference_code, p.internal_code]) x WHERE nullif(btrim(x), '') IS NOT NULL),
      'base', (SELECT coalesce(jsonb_agg(DISTINCT public.codigo_leitura_norm(x)), '[]'::jsonb)
                 FROM unnest(ARRAY[p.barcode, p.legacy_code::text,
                                   p.legacy_code::text || t.tam, p.legacy_code::text || ltrim(t.tam, '0')]
                             -- anel: códigos-base do produto (variantes sem aro), sozinhos e com o aro no fim
                             || coalesce((SELECT array_agg(y.c) FROM product_variants x
                                           CROSS JOIN LATERAL unnest(ARRAY[x.barcode, x.barcode || t.tam, x.barcode || ltrim(t.tam, '0')]) y(c)
                                          WHERE t.tam IS NOT NULL AND x.product_id = p.id AND x.id <> v.id AND x.is_active
                                            AND public.anel_tamanho_norm(x.size) IS NULL AND nullif(btrim(x.barcode), '') IS NOT NULL), '{}'::text[])) x
                WHERE nullif(btrim(x), '') IS NOT NULL)))
      FROM (SELECT b.variant_id FROM kit_balances b WHERE b.cycle_id = ANY (ids)
            UNION
            SELECT it.variant_id FROM kit_pre_baixa_itens it JOIN kit_pre_baixas x ON x.id = it.pre_baixa_id WHERE x.cycle_id = ANY (ids)
            UNION
            SELECT i.variant_id FROM kit_compositions kc JOIN kit_composition_items i ON i.composition_id = kc.id WHERE kc.cycle_id = ANY (ids)) s
      JOIN product_variants v ON v.id = s.variant_id
      JOIN products p ON p.id = v.product_id
      LEFT JOIN LATERAL (SELECT public.anel_tamanho_norm(v.size) AS tam) t ON true), '[]'::jsonb);
END $fn$;

-- Código lido que não está na lista: diz que peça é e se ela está em outra maleta da mesma remessa.
CREATE OR REPLACE FUNCTION public.acerto_codigo_fora(_cycle uuid, _code text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE ids uuid[]; rem uuid; n text := public.codigo_leitura_norm(_code); n2 text := public.codigo_leitura_norm(_code, true); vs uuid[]; pecas jsonb; onde jsonb;
BEGIN
  IF NOT public.acerto_pode(_cycle) THEN RAISE EXCEPTION 'Sem acesso a esta maleta.' USING errcode = '42501'; END IF;
  IF n = '' THEN RETURN jsonb_build_object('pecas', '[]'::jsonb, 'onde', '[]'::jsonb); END IF;
  ids := public.pre_baixa_grupo_ciclos(_cycle);
  SELECT remessa_id INTO rem FROM kit_cycles WHERE id = _cycle;
  SELECT array_agg(q.id) INTO vs FROM (
    SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id
     WHERE v.is_active AND (
           n IN (public.codigo_leitura_norm(v.barcode), public.codigo_leitura_norm(v.sku),
                 public.codigo_leitura_norm(v.reference_code), public.codigo_leitura_norm(p.reference_code),
                 public.codigo_leitura_norm(p.internal_code), public.codigo_leitura_norm(p.barcode),
                 public.codigo_leitura_norm(p.legacy_code::text))
           -- o "U" de unidade no fim só vale para peça que não é anel
           OR (NOT public.anel_eh_produto(p.id) AND n2 IN (
                 public.codigo_leitura_norm(v.barcode, true), public.codigo_leitura_norm(v.sku, true),
                 public.codigo_leitura_norm(v.reference_code, true), public.codigo_leitura_norm(p.reference_code, true),
                 public.codigo_leitura_norm(p.internal_code, true), public.codigo_leitura_norm(p.barcode, true),
                 public.codigo_leitura_norm(p.legacy_code::text, true))))
     ORDER BY (public.codigo_leitura_norm(v.barcode) = n) DESC, v.is_default DESC LIMIT 12) q;
  IF vs IS NULL THEN RETURN jsonb_build_object('pecas', '[]'::jsonb, 'onde', '[]'::jsonb); END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id', v.id, 'nome', p.name, 'variante', v.label,
           'referencia', coalesce(nullif(btrim(v.reference_code), ''), nullif(btrim(p.reference_code), '')))), '[]'::jsonb) INTO pecas
    FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ANY (vs);
  SELECT coalesce(jsonb_agg(DISTINCT jsonb_build_object('maleta', k.code,
           'consultora', CASE WHEN pa.id IS NULL THEN 'sem consultora' ELSE '[Cód. ' || coalesce(pa.code, '—') || '] ' || pa.display_name END)), '[]'::jsonb) INTO onde
    FROM kit_cycles c JOIN kits k ON k.id = c.kit_id LEFT JOIN parties pa ON pa.id = c.consultora_party_id
   WHERE rem IS NOT NULL AND c.remessa_id = rem AND NOT (c.id = ANY (ids))
     AND c.status::text NOT IN ('cancelada', 'encerrada', 'rascunho')
     AND (EXISTS (SELECT 1 FROM kit_balances b WHERE b.cycle_id = c.id AND b.variant_id = ANY (vs) AND greatest(b.qty_allocated, b.qty_accepted) > 0)
          OR EXISTS (SELECT 1 FROM kit_compositions kc JOIN kit_composition_items i ON i.composition_id = kc.id
                      WHERE kc.cycle_id = c.id AND i.variant_id = ANY (vs) AND i.quantity > 0));
  RETURN jsonb_build_object('pecas', pecas, 'onde', onde);
END $fn$;

-- Transferência completa: remessa (praça e representante) + consultora, numa transação só.
CREATE OR REPLACE FUNCTION public.remessa_maleta_transferir_destino(_cycle uuid, _remessa uuid, _consultora uuid, _motivo text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE uid uuid := auth.uid(); c kit_cycles; r_old remessas; r_new remessas; s jsonb; cp consultant_profiles;
        r1 jsonb := '{}'::jsonb; r2 jsonb := '{}'::jsonb; r3 jsonb := '{}'::jsonb; v_nome text; muda_remessa boolean; v_motivo text := btrim(coalesce(_motivo, ''));
BEGIN
  IF uid IS NULL OR NOT (public.can_manage_kits(uid) OR public.has_role(uid, 'master')) THEN
    RAISE EXCEPTION 'Sem permissão para transferir maletas.' USING errcode = '42501';
  END IF;
  IF public.kit_cycle_in_scope(_cycle) IS NOT TRUE THEN RAISE EXCEPTION 'Esta maleta não está no seu alcance.' USING errcode = '42501'; END IF;
  IF length(v_motivo) < 5 THEN RAISE EXCEPTION 'Informe o motivo da transferência (mínimo 5 letras).'; END IF;
  SELECT * INTO c FROM kit_cycles WHERE id = _cycle FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Maleta não encontrada.'; END IF;
  muda_remessa := _remessa IS NOT NULL AND _remessa IS DISTINCT FROM c.remessa_id;
  IF NOT muda_remessa AND c.consultora_party_id IS NOT DISTINCT FROM _consultora THEN
    RAISE EXCEPTION 'Nada para transferir: a maleta já está nesta remessa e com este destino.';
  END IF;
  s := public.maleta_transferir_situacao(_cycle);
  IF s->>'bloqueio' IS NOT NULL THEN RAISE EXCEPTION '%', s->>'bloqueio'; END IF;
  SELECT * INTO r_old FROM remessas WHERE id = c.remessa_id;
  SELECT * INTO r_new FROM remessas WHERE id = coalesce(_remessa, c.remessa_id);
  IF muda_remessa THEN
    IF r_new.id IS NULL THEN RAISE EXCEPTION 'Remessa de destino não encontrada.'; END IF;
    IF NOT public.colab_rem_ok(_remessa) THEN RAISE EXCEPTION 'A remessa de destino não está no seu alcance.' USING errcode = '42501'; END IF;
  END IF;

  -- a consultora de destino entra na praça da remessa quando ainda não tem praça (mesma regra da abertura de maleta)
  IF _consultora IS NOT NULL AND r_new.id IS NOT NULL THEN
    SELECT * INTO cp FROM consultant_profiles WHERE party_id = _consultora;
    IF cp.party_id IS NULL OR NOT public.colab_party_ok(_consultora) THEN
      RAISE EXCEPTION 'Consultora fora da carteira.' USING errcode = '42501';
    END IF;
    IF cp.praca_id IS DISTINCT FROM r_new.praca_id
       AND NOT (r_new.representante_party_id IS NOT NULL AND cp.representative_party_id IS NOT DISTINCT FROM r_new.representante_party_id) THEN
      IF public.colab_restrita() THEN RAISE EXCEPTION 'Esta consultora não pertence à praça da remessa.' USING errcode = '42501'; END IF;
      PERFORM public.remessa_vincular_consultora(r_new.id, _consultora);
    END IF;
  END IF;

  IF muda_remessa THEN
    -- 1. sai da consultora atual ANTES de trocar a remessa: a carteira dela não acompanha a maleta
    IF c.consultora_party_id IS NOT NULL AND c.consultora_party_id IS DISTINCT FROM _consultora THEN
      IF coalesce(r_old.representante_party_id, c.representante_party_id) IS NULL THEN
        RAISE EXCEPTION 'Esta maleta não tem representante na remessa atual. Troque só a remessa (Remessa e devolução) ou só a consultora.';
      END IF;
      r1 := public.maleta_transferir_exec(_cycle, NULL, NULL, true, v_motivo, NULL, 'equipe');
    END IF;
    -- 2. remessa, praça e representante novos (custódia e número de abertura seguem a remessa)
    r2 := public.remessa_maleta_mudar_remessa(_cycle, _remessa, v_motivo);
  END IF;

  -- 3. entra na consultora nova (ou fica como abertura do representante)
  SELECT * INTO c FROM kit_cycles WHERE id = _cycle;
  IF c.consultora_party_id IS DISTINCT FROM _consultora THEN
    r3 := public.maleta_transferir_exec(_cycle, _consultora, NULL, _consultora IS NULL, v_motivo, NULL, 'equipe');
  END IF;

  -- a pendência da nota aberta no passo 1 passa a apontar para quem ficou com a maleta, na remessa nova
  SELECT display_name INTO v_nome FROM parties WHERE id = _consultora;
  SELECT * INTO c FROM kit_cycles WHERE id = _cycle;
  UPDATE maleta_troca_pendencias
     SET consultora_nova_party_id = _consultora,
         consultora_nova_nome = coalesce(v_nome, CASE WHEN c.abertura_numero IS NOT NULL THEN 'ABERTURA ' || lpad(c.abertura_numero::text, 2, '0') ELSE 'abertura' END),
         remessa_id = c.remessa_id
   WHERE cycle_id = _cycle AND status = 'aberta';

  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'maleta.transferida_destino', 'kit_cycles', _cycle::text,
          jsonb_build_object('de_remessa', r_old.numero, 'para_remessa', r_new.numero, 'mudou_remessa', muda_remessa,
                             'consultora_anterior', s->>'consultora_party_id', 'consultora_nova', _consultora, 'motivo', v_motivo));

  RETURN r3 || jsonb_build_object(
    'consultora_party_id', _consultora, 'consultora_nova', v_nome,
    'consultora_anterior', coalesce(r1->>'consultora_anterior', r3->>'consultora_anterior', s->>'consultora'),
    'abertura_numero', c.abertura_numero,
    'pendencia_fiscal', coalesce((r1->>'pendencia_fiscal')::boolean, false) OR coalesce((r3->>'pendencia_fiscal')::boolean, false),
    'nota_numero', coalesce(r1->>'nota_numero', r3->>'nota_numero'),
    'zapsign_cancelar', coalesce(r1->'zapsign_cancelar', '[]'::jsonb) || coalesce(r3->'zapsign_cancelar', '[]'::jsonb),
    'tinha_promissoria', coalesce((r1->>'tinha_promissoria')::boolean, false) OR coalesce((r3->>'tinha_promissoria')::boolean, false),
    'entregas_canceladas', coalesce((r1->>'entregas_canceladas')::int, 0) + coalesce((r3->>'entregas_canceladas')::int, 0),
    'voltou_do_recebimento', coalesce((r1->>'voltou_do_recebimento')::boolean, false) OR coalesce((r3->>'voltou_do_recebimento')::boolean, false),
    'mudou_remessa', muda_remessa, 'remessa', r_new.numero,
    'praca', (SELECT pr.nome FROM cob_pracas pr WHERE pr.id = r_new.praca_id),
    'representante_nome', (SELECT display_name FROM parties WHERE id = r_new.representante_party_id),
    'custodia_mudou', coalesce((r2->>'custodia_mudou')::boolean, false));
END $fn$;

REVOKE ALL ON FUNCTION public.codigo_leitura_norm(text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.acerto_codigos(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.acerto_codigo_fora(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remessa_maleta_transferir_destino(uuid, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.codigo_leitura_norm(text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.acerto_codigos(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.acerto_codigo_fora(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remessa_maleta_transferir_destino(uuid, uuid, uuid, text) TO authenticated, service_role;