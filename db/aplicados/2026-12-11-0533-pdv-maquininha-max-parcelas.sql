-- 0533 — PDV: o máximo de parcelas da maquininha passa a travar a venda no crédito, e o caixa recebe a adquirente.
DO $mig$
DECLARE d text; n text; a text; b text;
BEGIN
  -- 1) pdv_estado devolve a adquirente de cada maquininha
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname = 'pdv_estado' AND p.pronamespace = 'public'::regnamespace;
  a := $t$jsonb_build_object('id',id,'nome',nome,'max_parcelas',max_parcelas)$t$;
  b := $t$jsonb_build_object('id',id,'nome',nome,'adquirente',adquirente,'max_parcelas',max_parcelas)$t$;
  IF position(b in d) = 0 THEN
    IF position(a in d) = 0 THEN RAISE EXCEPTION '0533: trecho das maquininhas não encontrado em pdv_estado'; END IF;
    EXECUTE replace(d, a, b);
  END IF;

  -- 2) pdv_venda_concluir recusa parcelas acima do máximo da maquininha
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname = 'pdv_venda_concluir' AND p.pronamespace = 'public'::regnamespace;
  a := $t$THEN RAISE EXCEPTION 'Escolha a maquininha do cartão.'; END IF;$t$;
  b := a || $t$
    IF pg->>'forma'='credito' AND coalesce(nullif(pg->>'parcelas','')::int,1) NOT BETWEEN 1 AND (select mq.max_parcelas from pdv_maquininhas mq where mq.id=(pg->>'maquininha_id')::uuid) THEN
      RAISE EXCEPTION 'Esta maquininha parcela em até %x.', (select mq.max_parcelas from pdv_maquininhas mq where mq.id=(pg->>'maquininha_id')::uuid); END IF;
    IF pg->>'forma'='debito' AND coalesce(nullif(pg->>'parcelas','')::int,1) <> 1 THEN RAISE EXCEPTION 'Débito não tem parcelas.'; END IF;$t$;
  IF position('Esta maquininha parcela em até' in d) = 0 THEN
    IF position(a in d) = 0 THEN RAISE EXCEPTION '0533: trecho da maquininha não encontrado em pdv_venda_concluir'; END IF;
    EXECUTE replace(d, a, b);
  END IF;
END $mig$;
