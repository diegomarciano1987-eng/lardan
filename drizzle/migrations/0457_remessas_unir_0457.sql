-- 0457 (Diego, 03/12/2026) — Unir duas remessas da mesma praça/representante/acerto (caso 934 + 935, Ponta Grossa, Marcelo).
-- Regras: prévia primeiro; aplicação atômica e registrada linha a linha; desfazer pelo lote (só o que não mudou depois);
-- notas fiscais, títulos e histórico SmallData nunca são tocados; o número da remessa de origem fica reservado (cancelada).

CREATE TABLE public.remessa_unioes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote uuid NOT NULL UNIQUE,
  origem_remessa_id uuid NOT NULL REFERENCES public.remessas(id),
  destino_remessa_id uuid NOT NULL REFERENCES public.remessas(id),
  motivo text NOT NULL,
  resumo jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_por uuid,
  criado_em timestamptz NOT NULL DEFAULT now(),
  desfeita_em timestamptz,
  desfeita_por uuid,
  desfeita_motivo text,
  CONSTRAINT remessa_unioes_diferentes CHECK (origem_remessa_id <> destino_remessa_id)
);
CREATE UNIQUE INDEX remessa_unioes_origem_ativa ON public.remessa_unioes (origem_remessa_id) WHERE desfeita_em IS NULL;
CREATE INDEX remessa_unioes_destino_idx ON public.remessa_unioes (destino_remessa_id);
GRANT SELECT ON public.remessa_unioes TO authenticated;
GRANT ALL ON public.remessa_unioes TO service_role;
ALTER TABLE public.remessa_unioes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Equipe de maletas vê uniões de remessa" ON public.remessa_unioes
  FOR SELECT TO authenticated USING ((SELECT public.can_manage_kits(auth.uid())));

CREATE TABLE public.remessa_uniao_log (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lote uuid NOT NULL,
  tabela text NOT NULL,
  registro_id uuid NOT NULL,
  coluna text NOT NULL,
  antes text,
  depois text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  desfeito_em timestamptz
);
CREATE INDEX remessa_uniao_log_lote_idx ON public.remessa_uniao_log (lote, tabela, coluna);
GRANT ALL ON public.remessa_uniao_log TO service_role;
ALTER TABLE public.remessa_uniao_log ENABLE ROW LEVEL SECURITY;

-- Prévia (somente leitura): o que será movido e o que impede.
CREATE OR REPLACE FUNCTION public.remessas_unir_previa(_origem uuid, _destino uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); o remessas; d remessas; bloq jsonb := '[]'::jsonb;
BEGIN
  IF uid IS NOT NULL AND NOT (public.can_manage_kits(uid) OR public.has_role(uid, 'master')) THEN
    RAISE EXCEPTION 'Sem permissão para conferir a união de remessas.' USING errcode = '42501';
  END IF;
  SELECT * INTO o FROM remessas WHERE id = _origem;
  SELECT * INTO d FROM remessas WHERE id = _destino;
  IF o.id IS NULL OR d.id IS NULL THEN
    RETURN jsonb_build_object('bloqueios', jsonb_build_array('Remessa não encontrada.'));
  END IF;
  IF o.id = d.id THEN bloq := bloq || to_jsonb('Escolha duas remessas diferentes.'::text); END IF;
  IF o.status = 'cancelada' THEN bloq := bloq || to_jsonb(format('A remessa %s está cancelada.', o.numero)); END IF;
  IF d.status = 'cancelada' THEN bloq := bloq || to_jsonb(format('A remessa %s está cancelada.', d.numero)); END IF;
  IF o.praca_id IS DISTINCT FROM d.praca_id THEN bloq := bloq || to_jsonb('As remessas são de praças diferentes.'::text); END IF;
  IF o.representante_party_id IS DISTINCT FROM d.representante_party_id THEN
    bloq := bloq || to_jsonb('As remessas são de representantes diferentes.'::text);
  END IF;
  IF o.data_acerto IS DISTINCT FROM d.data_acerto THEN
    bloq := bloq || to_jsonb('As remessas têm datas de acerto diferentes.'::text);
  END IF;
  IF EXISTS (SELECT 1 FROM remessa_unioes u WHERE u.origem_remessa_id = _origem AND u.desfeita_em IS NULL) THEN
    bloq := bloq || to_jsonb(format('A remessa %s já foi unida a outra.', o.numero));
  END IF;
  RETURN jsonb_build_object(
    'bloqueios', bloq,
    'origem', jsonb_build_object('numero', o.numero, 'status', o.status, 'data_acerto', o.data_acerto),
    'destino', jsonb_build_object('numero', d.numero, 'status', d.status, 'data_acerto', d.data_acerto),
    'maletas_origem', (SELECT count(*) FROM kit_cycles WHERE remessa_id = _origem AND status::text <> 'cancelada'),
    'maletas_origem_canceladas', (SELECT count(*) FROM kit_cycles WHERE remessa_id = _origem AND status::text = 'cancelada'),
    'maletas_destino', (SELECT count(*) FROM kit_cycles WHERE remessa_id = _destino AND status::text <> 'cancelada'),
    'consultoras_nas_duas', coalesce((
      SELECT jsonb_agg(jsonb_build_object('party_id', p.id, 'consultora', '[Cód. ' || coalesce(p.code, '—') || '] ' || p.display_name,
               'vira_segunda', x.segunda_maleta_motivo IS NULL AND EXISTS (
                  SELECT 1 FROM kit_cycles y WHERE y.remessa_id = _destino AND y.consultora_party_id = x.consultora_party_id
                     AND y.status::text <> 'cancelada' AND y.segunda_maleta_motivo IS NULL)) ORDER BY p.display_name)
        FROM kit_cycles x JOIN parties p ON p.id = x.consultora_party_id
       WHERE x.remessa_id = _origem AND x.status::text <> 'cancelada'
         AND EXISTS (SELECT 1 FROM kit_cycles y WHERE y.remessa_id = _destino AND y.consultora_party_id = x.consultora_party_id
                        AND y.status::text <> 'cancelada')), '[]'::jsonb),
    'aberturas_repetidas', coalesce((
      SELECT jsonb_agg(DISTINCT x.abertura_numero) FROM kit_cycles x
       WHERE x.remessa_id = _origem AND x.abertura_numero IS NOT NULL
         AND EXISTS (SELECT 1 FROM kit_cycles y WHERE y.remessa_id = _destino AND y.abertura_numero = x.abertura_numero
                        AND y.representante_party_id IS NOT DISTINCT FROM x.representante_party_id)), '[]'::jsonb),
    'pre_baixas', (SELECT count(*) FROM kit_pre_baixas WHERE remessa_id = _origem),
    'pendencias_nota', (SELECT count(*) FROM maleta_troca_pendencias WHERE remessa_id = _origem),
    'informacoes', (SELECT count(*) FROM remessa_informacoes WHERE remessa_id = _origem),
    'checklist', (SELECT count(*) FROM rep_acerto_checklist WHERE remessa_id = _origem));
END $$;
REVOKE ALL ON FUNCTION public.remessas_unir_previa(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remessas_unir_previa(uuid, uuid) TO authenticated, service_role;

-- Aplicação: Master (ou serviço). Move tudo da origem para o destino e encerra a origem.
CREATE OR REPLACE FUNCTION public.remessas_unir(_origem uuid, _destino uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); o remessas; d remessas; v_lote uuid := gen_random_uuid(); v_prev jsonb;
        c record; v_next int; v_seg text; v_ab int; v_lab text; v_obs text;
        n_mal int := 0; n_seg int := 0; n_ren int := 0; n_pb int := 0; n_pend int := 0; n_info int := 0; n_chk int := 0;
        v_res jsonb; v_hoje text := to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY');
BEGIN
  IF uid IS NOT NULL AND NOT public.has_role(uid, 'master') THEN
    RAISE EXCEPTION 'Só o Master une remessas.' USING errcode = '42501';
  END IF;
  IF length(btrim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Informe o motivo (mínimo 5 letras).'; END IF;
  PERFORM 1 FROM remessas WHERE id IN (_origem, _destino) ORDER BY id FOR UPDATE;
  SELECT * INTO o FROM remessas WHERE id = _origem;
  SELECT * INTO d FROM remessas WHERE id = _destino;
  v_prev := public.remessas_unir_previa(_origem, _destino);
  IF jsonb_array_length(v_prev->'bloqueios') > 0 THEN RAISE EXCEPTION '%', v_prev->'bloqueios'->>0; END IF;

  INSERT INTO remessa_unioes (lote, origem_remessa_id, destino_remessa_id, motivo, criado_por)
  VALUES (v_lote, _origem, _destino, btrim(_motivo), uid);

  -- 1) Números de abertura repetidos: renumera a maleta do destino cuja etiqueta não traz o número,
  --    para a etiqueta física "ABERTURA N" da outra continuar valendo.
  SELECT coalesce(max(abertura_numero), 0) INTO v_next FROM kit_cycles WHERE remessa_id IN (_origem, _destino);
  FOR c IN SELECT x.id, x.abertura_numero FROM kit_cycles x JOIN kits k ON k.id = x.kit_id
            WHERE x.remessa_id = _destino AND x.abertura_numero IS NOT NULL AND coalesce(k.label, '') !~ '^ABERTURA'
              AND EXISTS (SELECT 1 FROM kit_cycles y WHERE y.remessa_id = _origem AND y.abertura_numero = x.abertura_numero
                             AND y.representante_party_id IS NOT DISTINCT FROM x.representante_party_id)
            ORDER BY x.abertura_numero, x.created_at, x.id LOOP
    v_next := v_next + 1;
    UPDATE kit_cycles SET abertura_numero = v_next WHERE id = c.id;
    INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
    VALUES (v_lote, 'kit_cycles', c.id, 'abertura_numero', c.abertura_numero::text, v_next::text);
    n_ren := n_ren + 1;
  END LOOP;

  -- 2) Maletas da origem passam para o destino.
  FOR c IN SELECT x.*, k.label kit_label FROM kit_cycles x JOIN kits k ON k.id = x.kit_id
            WHERE x.remessa_id = _origem ORDER BY x.created_at, x.id LOOP
    v_seg := c.segunda_maleta_motivo;
    IF c.status::text <> 'cancelada' AND c.consultora_party_id IS NOT NULL AND c.segunda_maleta_motivo IS NULL
       AND EXISTS (SELECT 1 FROM kit_cycles y WHERE y.remessa_id = _destino AND y.consultora_party_id = c.consultora_party_id
                      AND y.status::text <> 'cancelada' AND y.segunda_maleta_motivo IS NULL) THEN
      v_seg := format('Remessas %s e %s unidas: segunda maleta da mesma consultora', o.numero, d.numero);
      INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
      VALUES (v_lote, 'kit_cycles', c.id, 'segunda_maleta_motivo', NULL, v_seg);
      n_seg := n_seg + 1;
    END IF;
    UPDATE kit_cycles SET remessa_id = _destino, segunda_maleta_motivo = v_seg, updated_by = coalesce(uid, updated_by)
     WHERE id = c.id RETURNING abertura_numero INTO v_ab;
    INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
    VALUES (v_lote, 'kit_cycles', c.id, 'remessa_id', _origem::text, _destino::text);
    IF v_ab IS DISTINCT FROM c.abertura_numero THEN
      INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
      VALUES (v_lote, 'kit_cycles', c.id, 'abertura_numero', c.abertura_numero::text, v_ab::text);
      n_ren := n_ren + 1;
    END IF;
    SELECT label INTO v_lab FROM kits WHERE id = c.kit_id;
    IF v_lab IS DISTINCT FROM c.kit_label THEN
      INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
      VALUES (v_lote, 'kits', c.kit_id, 'label', c.kit_label, v_lab);
    END IF;
    INSERT INTO kit_events (cycle_id, kind, from_status, to_status, actor_user_id, payload, reason)
    VALUES (c.id, 'remessa.unida', c.status, c.status, uid,
            jsonb_build_object('de_remessa', o.numero, 'para_remessa', d.numero, 'lote', v_lote,
                               'segunda_maleta', v_seg IS DISTINCT FROM c.segunda_maleta_motivo), btrim(_motivo));
    n_mal := n_mal + 1;
  END LOOP;

  -- 3) O que acompanha a remessa.
  FOR c IN SELECT id FROM kit_pre_baixas WHERE remessa_id = _origem LOOP
    UPDATE kit_pre_baixas SET remessa_id = _destino WHERE id = c.id;
    INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
    VALUES (v_lote, 'kit_pre_baixas', c.id, 'remessa_id', _origem::text, _destino::text);
    n_pb := n_pb + 1;
  END LOOP;
  FOR c IN SELECT id FROM maleta_troca_pendencias WHERE remessa_id = _origem LOOP
    UPDATE maleta_troca_pendencias SET remessa_id = _destino WHERE id = c.id;
    INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
    VALUES (v_lote, 'maleta_troca_pendencias', c.id, 'remessa_id', _origem::text, _destino::text);
    n_pend := n_pend + 1;
  END LOOP;
  FOR c IN SELECT i.id FROM remessa_informacoes i WHERE i.remessa_id = _origem
              AND NOT EXISTS (SELECT 1 FROM remessa_informacoes j WHERE j.remessa_id = _destino AND j.consultora_party_id = i.consultora_party_id) LOOP
    UPDATE remessa_informacoes SET remessa_id = _destino WHERE id = c.id;
    INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
    VALUES (v_lote, 'remessa_informacoes', c.id, 'remessa_id', _origem::text, _destino::text);
    n_info := n_info + 1;
  END LOOP;
  FOR c IN SELECT i.consultora_party_id FROM rep_acerto_checklist i WHERE i.remessa_id = _origem
              AND NOT EXISTS (SELECT 1 FROM rep_acerto_checklist j WHERE j.remessa_id = _destino AND j.consultora_party_id = i.consultora_party_id) LOOP
    UPDATE rep_acerto_checklist SET remessa_id = _destino WHERE remessa_id = _origem AND consultora_party_id = c.consultora_party_id;
    INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
    VALUES (v_lote, 'rep_acerto_checklist', c.consultora_party_id, 'remessa_id', _origem::text, _destino::text);
    n_chk := n_chk + 1;
  END LOOP;

  -- 4) A origem é encerrada (número fica reservado) e o destino ganha a anotação.
  v_obs := concat_ws(E'\n', nullif(btrim(coalesce(o.observacoes, '')), ''),
                     format('Unida à remessa %s em %s. Motivo: %s', d.numero, v_hoje, btrim(_motivo)));
  INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois) VALUES
    (v_lote, 'remessas', _origem, 'status', o.status, 'cancelada'),
    (v_lote, 'remessas', _origem, 'observacoes', o.observacoes, v_obs);
  UPDATE remessas SET status = 'cancelada', observacoes = v_obs, updated_at = now() WHERE id = _origem;
  v_obs := concat_ws(E'\n', nullif(btrim(coalesce(d.observacoes, '')), ''),
                     format('Recebeu as maletas da remessa %s em %s (remessas unidas).', o.numero, v_hoje));
  INSERT INTO remessa_uniao_log (lote, tabela, registro_id, coluna, antes, depois)
  VALUES (v_lote, 'remessas', _destino, 'observacoes', d.observacoes, v_obs);
  UPDATE remessas SET observacoes = v_obs, updated_at = now() WHERE id = _destino;

  v_res := jsonb_build_object('lote', v_lote, 'origem', o.numero, 'destino', d.numero, 'maletas_movidas', n_mal,
             'segundas_maletas', n_seg, 'aberturas_renumeradas', n_ren, 'pre_baixas', n_pb, 'pendencias_nota', n_pend,
             'informacoes', n_info, 'checklist', n_chk);
  UPDATE remessa_unioes SET resumo = v_res WHERE lote = v_lote;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'remessa.unida', 'remessas', _destino::text, v_res || jsonb_build_object('motivo', btrim(_motivo)));
  RETURN v_res;
END $$;
REVOKE ALL ON FUNCTION public.remessas_unir(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remessas_unir(uuid, uuid, text) TO authenticated, service_role;

-- Desfazer pelo lote: devolve só o que continua como a união deixou.
CREATE OR REPLACE FUNCTION public.remessas_unir_desfazer(_lote uuid, _motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); u remessa_unioes; l record; v_n int; n_ok int := 0; n_pulou int := 0;
        v_ab text; v_tem_ab boolean; v_seg boolean;
BEGIN
  IF uid IS NOT NULL AND NOT public.has_role(uid, 'master') THEN
    RAISE EXCEPTION 'Só o Master desfaz a união de remessas.' USING errcode = '42501';
  END IF;
  IF length(btrim(coalesce(_motivo, ''))) < 5 THEN RAISE EXCEPTION 'Informe o motivo (mínimo 5 letras).'; END IF;
  SELECT * INTO u FROM remessa_unioes WHERE lote = _lote FOR UPDATE;
  IF u.id IS NULL THEN RAISE EXCEPTION 'União não encontrada.'; END IF;
  IF u.desfeita_em IS NOT NULL THEN RAISE EXCEPTION 'Esta união já foi desfeita.'; END IF;

  -- remessas primeiro (a origem volta a existir)
  FOR l IN SELECT * FROM remessa_uniao_log WHERE lote = _lote AND tabela = 'remessas' AND desfeito_em IS NULL ORDER BY seq DESC LOOP
    IF l.coluna = 'status' THEN
      UPDATE remessas SET status = l.antes, updated_at = now() WHERE id = l.registro_id AND status = l.depois;
    ELSE
      UPDATE remessas SET observacoes = l.antes, updated_at = now() WHERE id = l.registro_id AND observacoes IS NOT DISTINCT FROM l.depois;
    END IF;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n > 0 THEN UPDATE remessa_uniao_log SET desfeito_em = now() WHERE seq = l.seq; n_ok := n_ok + 1; ELSE n_pulou := n_pulou + 1; END IF;
  END LOOP;

  -- maletas movidas: remessa, segunda maleta e número de abertura voltam juntos
  FOR l IN SELECT * FROM remessa_uniao_log WHERE lote = _lote AND tabela = 'kit_cycles' AND coluna = 'remessa_id' AND desfeito_em IS NULL ORDER BY seq DESC LOOP
    SELECT antes, true INTO v_ab, v_tem_ab FROM remessa_uniao_log
     WHERE lote = _lote AND tabela = 'kit_cycles' AND coluna = 'abertura_numero' AND registro_id = l.registro_id AND desfeito_em IS NULL LIMIT 1;
    v_tem_ab := coalesce(v_tem_ab, false);
    v_seg := EXISTS (SELECT 1 FROM remessa_uniao_log WHERE lote = _lote AND tabela = 'kit_cycles' AND coluna = 'segunda_maleta_motivo'
                        AND registro_id = l.registro_id AND desfeito_em IS NULL);
    UPDATE kit_cycles k SET remessa_id = l.antes::uuid,
           segunda_maleta_motivo = CASE WHEN v_seg THEN NULL ELSE k.segunda_maleta_motivo END,
           abertura_numero = CASE WHEN v_tem_ab THEN v_ab::int ELSE k.abertura_numero END
     WHERE k.id = l.registro_id AND k.remessa_id = l.depois::uuid;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n > 0 THEN
      UPDATE remessa_uniao_log SET desfeito_em = now() WHERE lote = _lote AND tabela = 'kit_cycles' AND registro_id = l.registro_id AND desfeito_em IS NULL;
      INSERT INTO kit_events (cycle_id, kind, from_status, to_status, actor_user_id, payload, reason)
      SELECT k.id, 'remessa.uniao_desfeita', k.status, k.status, uid, jsonb_build_object('lote', _lote), btrim(_motivo)
        FROM kit_cycles k WHERE k.id = l.registro_id;
      n_ok := n_ok + 1;
    ELSE n_pulou := n_pulou + 1; END IF;
  END LOOP;

  -- aberturas renumeradas no destino
  FOR l IN SELECT * FROM remessa_uniao_log WHERE lote = _lote AND tabela = 'kit_cycles' AND coluna = 'abertura_numero' AND desfeito_em IS NULL ORDER BY seq DESC LOOP
    UPDATE kit_cycles SET abertura_numero = l.antes::int WHERE id = l.registro_id AND abertura_numero = l.depois::int;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n > 0 THEN UPDATE remessa_uniao_log SET desfeito_em = now() WHERE seq = l.seq; n_ok := n_ok + 1; ELSE n_pulou := n_pulou + 1; END IF;
  END LOOP;

  -- demais registros
  FOR l IN SELECT * FROM remessa_uniao_log WHERE lote = _lote AND desfeito_em IS NULL AND tabela NOT IN ('remessas', 'kit_cycles') ORDER BY seq DESC LOOP
    IF l.tabela = 'kits' THEN
      UPDATE kits SET label = l.antes WHERE id = l.registro_id AND label IS NOT DISTINCT FROM l.depois;
    ELSIF l.tabela = 'kit_pre_baixas' THEN
      UPDATE kit_pre_baixas SET remessa_id = l.antes::uuid WHERE id = l.registro_id AND remessa_id = l.depois::uuid;
    ELSIF l.tabela = 'maleta_troca_pendencias' THEN
      UPDATE maleta_troca_pendencias SET remessa_id = l.antes::uuid WHERE id = l.registro_id AND remessa_id = l.depois::uuid;
    ELSIF l.tabela = 'remessa_informacoes' THEN
      UPDATE remessa_informacoes SET remessa_id = l.antes::uuid WHERE id = l.registro_id AND remessa_id = l.depois::uuid;
    ELSIF l.tabela = 'rep_acerto_checklist' THEN
      UPDATE rep_acerto_checklist SET remessa_id = l.antes::uuid WHERE consultora_party_id = l.registro_id AND remessa_id = l.depois::uuid;
    ELSE
      CONTINUE;
    END IF;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n > 0 THEN UPDATE remessa_uniao_log SET desfeito_em = now() WHERE seq = l.seq; n_ok := n_ok + 1; ELSE n_pulou := n_pulou + 1; END IF;
  END LOOP;

  UPDATE remessa_unioes SET desfeita_em = now(), desfeita_por = uid, desfeita_motivo = btrim(_motivo) WHERE lote = _lote;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'remessa.uniao_desfeita', 'remessas', u.destino_remessa_id::text,
          jsonb_build_object('lote', _lote, 'motivo', btrim(_motivo), 'desfeitos', n_ok, 'nao_desfeitos', n_pulou));
  RETURN jsonb_build_object('lote', _lote, 'desfeitos', n_ok, 'nao_desfeitos', n_pulou);
END $$;
REVOKE ALL ON FUNCTION public.remessas_unir_desfazer(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remessas_unir_desfazer(uuid, text) TO authenticated, service_role;