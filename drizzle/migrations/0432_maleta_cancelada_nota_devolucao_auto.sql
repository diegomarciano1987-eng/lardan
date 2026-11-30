CREATE OR REPLACE FUNCTION public.tg_maleta_cancelada_pendencia_fiscal()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e record; v_maleta text; v_nome text; c kit_cycles;
BEGIN
  SELECT * INTO c FROM kit_cycles WHERE id = NEW.id;
  IF c.status::text <> 'cancelada' THEN RETURN NULL; END IF;
  SELECT code INTO v_maleta FROM kits WHERE id = c.kit_id;
  SELECT display_name INTO v_nome FROM parties WHERE id = c.consultora_party_id;
  FOR e IN SELECT * FROM fiscal_focus_envios f
            WHERE f.cycle_id = c.id AND f.operacao = 'remessa' AND f.status = 'autorizado' AND f.anulada_em IS NULL
              AND NOT EXISTS (SELECT 1 FROM maleta_troca_pendencias p WHERE p.cycle_id = c.id AND p.status = 'aberta'
                               AND (p.nota_ref = f.ref OR p.nota_chave = f.chave_nfe OR p.nota_numero = f.numero::text)) LOOP
    INSERT INTO maleta_troca_pendencias (cycle_id, remessa_id, maleta, consultora_anterior_party_id, consultora_anterior_nome,
           nota_numero, nota_chave, nota_ref, status, criado_por, origem, motivo)
    VALUES (c.id, c.remessa_id, v_maleta, coalesce(e.party_id, c.consultora_party_id), v_nome, e.numero::text, e.chave_nfe, e.ref,
            'aberta', c.updated_by, 'devolucao',
            'Maleta cancelada com nota de remessa autorizada: nota de devolução automática. ' || coalesce(c.cancel_reason, ''));
  END LOOP;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.tg_maleta_cancelada_pendencia_fiscal() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_maleta_cancelada_pendencia_fiscal ON public.kit_cycles;
CREATE CONSTRAINT TRIGGER zz_maleta_cancelada_pendencia_fiscal AFTER UPDATE OF status ON public.kit_cycles
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (NEW.status::text = 'cancelada' AND OLD.status::text <> 'cancelada')
  EXECUTE FUNCTION public.tg_maleta_cancelada_pendencia_fiscal();

-- Backfill: maletas já canceladas com nota viva e sem pendência aberta
DO $$
DECLARE r record; v_nome text;
BEGIN
  FOR r IN SELECT c.id, c.remessa_id, c.consultora_party_id, c.updated_by, c.cancel_reason, k.code, f.numero, f.chave_nfe, f.ref, f.party_id
             FROM kit_cycles c JOIN kits k ON k.id = c.kit_id
             JOIN fiscal_focus_envios f ON f.cycle_id = c.id AND f.operacao = 'remessa' AND f.status = 'autorizado' AND f.anulada_em IS NULL
            WHERE c.status::text = 'cancelada'
              AND NOT EXISTS (SELECT 1 FROM maleta_troca_pendencias p WHERE p.cycle_id = c.id) LOOP
    SELECT display_name INTO v_nome FROM parties WHERE id = r.consultora_party_id;
    INSERT INTO maleta_troca_pendencias (cycle_id, remessa_id, maleta, consultora_anterior_party_id, consultora_anterior_nome,
           nota_numero, nota_chave, nota_ref, status, criado_por, origem, motivo)
    VALUES (r.id, r.remessa_id, r.code, coalesce(r.party_id, r.consultora_party_id), v_nome, r.numero::text, r.chave_nfe, r.ref,
            'aberta', r.updated_by, 'devolucao',
            'Maleta cancelada com nota de remessa autorizada: nota de devolução automática. ' || coalesce(r.cancel_reason, ''));
  END LOOP;
END $$;