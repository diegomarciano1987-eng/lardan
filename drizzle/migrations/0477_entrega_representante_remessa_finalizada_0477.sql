-- 0477 (Diego, 08/12/2026)
-- 1) Maleta de remessa com representante nunca é entregue direto pela equipe: sai para o representante,
--    ele confirma, entrega em mãos e a consultora aceita. (Marcelo, remessa 957: 9 "liberações diretas".)
-- 2) Remessa finalizada continua finalizada, mas aceita maleta nova (consultora de última hora).
-- 3) Remessa criada sem representante recebe o representante depois, com motivo (Daniel, remessa 958).

CREATE OR REPLACE FUNCTION public.kit_entrega_pelo_representante(_cycle uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM kit_cycles c LEFT JOIN remessas r ON r.id = c.remessa_id
     WHERE c.id = _cycle AND c.representante_party_id IS NOT NULL
       AND coalesce(r.tipo_envio, 'pessoal') <> 'correio'
       AND NOT EXISTS (SELECT 1 FROM correios_envios e WHERE e.cycle_id = c.id AND e.status NOT IN ('cancelada', 'erro')))
$function$;
REVOKE EXECUTE ON FUNCTION public.kit_entrega_pelo_representante(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kit_entrega_pelo_representante(uuid) TO authenticated, service_role;


-- Rotinas grandes: troca só o trecho, a partir da definição instalada; falha se o trecho não for achado exatamente uma vez.
DO $mig$
DECLARE
  d text; alvo text; novo text; fn text; n int;
  trocas text[][] := ARRAY[
    ARRAY['kit_liberar_consultora',
      E'    RAISE EXCEPTION ''Esta maleta não tem consultora definida.'';\n  END IF;\n',
      E'    RAISE EXCEPTION ''Esta maleta não tem consultora definida.'';\n  END IF;\n  -- 0477: remessa com representante — a equipe não entrega direto\n  IF public.kit_entrega_pelo_representante(_cycle) THEN\n    RAISE EXCEPTION ''Esta maleta é entregue pelo representante %. Use "Entregar ao representante": ele confirma no app, entrega em mãos e a consultora aceita.'',\n      coalesce((SELECT display_name FROM public.parties WHERE id = c.representante_party_id), '''');\n  END IF;\n'],
    ARRAY['kit_expedir',
      E'  destino := CASE WHEN rota = ''representante''',
      E'  -- 0477: remessa com representante — nada de entrega direta à consultora\n  IF rota <> ''representante'' AND public.kit_entrega_pelo_representante(_cycle) THEN\n    RAISE EXCEPTION ''Esta maleta é entregue pelo representante %. Escolha "Via representante".'',\n      coalesce((SELECT display_name FROM public.parties WHERE id = c.representante_party_id), '''');\n  END IF;\n  destino := CASE WHEN rota = ''representante'''],
    ARRAY['remessa_abrir_maleta',
      E'IF r.status IN (''fechada'',''cancelada'') THEN RAISE EXCEPTION ''Esta remessa está %.'', r.status; END IF;',
      E'IF r.status = ''cancelada'' THEN RAISE EXCEPTION ''Esta remessa está cancelada.''; END IF; -- 0477: finalizada aceita maleta nova'],
    ARRAY['remessa_abrir_maleta',
      E'jsonb_build_object(''numero'', r.numero, ''cycle'', v_cycle',
      E'jsonb_build_object(''remessa_finalizada'', r.status = ''fechada'', ''numero'', r.numero, ''cycle'', v_cycle'],
    ARRAY['remessa_abrir_maleta_representante',
      E'IF r.status IN (''fechada'', ''cancelada'') THEN RAISE EXCEPTION ''Esta remessa está %.'', r.status; END IF;',
      E'IF r.status = ''cancelada'' THEN RAISE EXCEPTION ''Esta remessa está cancelada.''; END IF; -- 0477: finalizada aceita maleta nova'],
    ARRAY['remessa_abrir_maleta_representante',
      E'jsonb_build_object(''numero'', r.numero, ''cycle'', v_cycle',
      E'jsonb_build_object(''remessa_finalizada'', r.status = ''fechada'', ''numero'', r.numero, ''cycle'', v_cycle'],
    ARRAY['remessa_abrir_segunda_maleta',
      E'IF r.status IN (''fechada'', ''cancelada'') THEN RAISE EXCEPTION ''Esta remessa está %.'', r.status; END IF;',
      E'IF r.status = ''cancelada'' THEN RAISE EXCEPTION ''Esta remessa está cancelada.''; END IF; -- 0477: finalizada aceita maleta nova'],
    ARRAY['remessa_abrir_segunda_maleta',
      E'jsonb_build_object(''numero'', r.numero, ''cycle'', v_cycle',
      E'jsonb_build_object(''remessa_finalizada'', r.status = ''fechada'', ''numero'', r.numero, ''cycle'', v_cycle'],
    ARRAY['remessa_vincular_consultora',
      E'IF r.status IN (''fechada'',''cancelada'') THEN RAISE EXCEPTION ''Esta remessa está %.'', r.status; END IF;',
      E'IF r.status = ''cancelada'' THEN RAISE EXCEPTION ''Esta remessa está cancelada.''; END IF; -- 0477: finalizada aceita maleta nova']
  ];
BEGIN
  FOR i IN 1 .. array_length(trocas, 1) LOOP
    fn := trocas[i][1]; alvo := trocas[i][2]; novo := trocas[i][3];
    SELECT count(*) INTO n FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = fn;
    IF n <> 1 THEN RAISE EXCEPTION '0477: rotina % com % definições', fn, n; END IF;
    SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = fn;
    n := (length(d) - length(replace(d, alvo, ''))) / length(alvo);
    IF n <> 1 THEN RAISE EXCEPTION '0477: trecho de % achado % vez(es)', fn, n; END IF;
    EXECUTE replace(d, alvo, novo);
  END LOOP;
END $mig$;

CREATE OR REPLACE FUNCTION public.remessa_representante_definir(_remessa uuid, _representante uuid, _motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); r remessas; v_motivo text := btrim(coalesce(_motivo, '')); v_nome text; c record; n int := 0; fora int := 0;
BEGIN
  IF uid IS NULL THEN
    IF coalesce(auth.role(), '') IN ('anon', 'authenticated') OR coalesce(current_setting('role', true), '') IN ('anon', 'authenticated') THEN RAISE EXCEPTION 'Faça login.' USING errcode = '42501'; END IF;
  ELSIF NOT public.can_manage_kits(uid) OR NOT public.kit_ve_rede() OR NOT public.colab_rem_ok(_remessa) THEN
    RAISE EXCEPTION 'Sem permissão para esta remessa.' USING errcode = '42501';
  END IF;
  IF length(v_motivo) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (mínimo 5 letras).'; END IF;
  SELECT * INTO r FROM remessas WHERE id = _remessa FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Remessa não encontrada.'; END IF;
  IF r.status = 'cancelada' THEN RAISE EXCEPTION 'Esta remessa está cancelada.'; END IF;
  IF r.direta THEN RAISE EXCEPTION 'Maleta direta não tem representante.'; END IF;
  IF r.representante_party_id = _representante THEN RETURN jsonb_build_object('repetida', true, 'maletas', 0); END IF;
  IF r.representante_party_id IS NOT NULL THEN RAISE EXCEPTION 'Esta remessa já tem representante. A troca não é feita por aqui.'; END IF;
  SELECT p.display_name INTO v_nome FROM parties p
   WHERE p.id = _representante AND p.status NOT IN ('bloqueado', 'desligado')
     AND EXISTS (SELECT 1 FROM party_roles pr WHERE pr.party_id = p.id AND pr.role = 'representante');
  IF v_nome IS NULL THEN RAISE EXCEPTION 'Escolha um representante (não bloqueado nem desligado).'; END IF;

  UPDATE remessas SET representante_party_id = _representante WHERE id = _remessa;
  FOR c IN SELECT id, status FROM kit_cycles WHERE remessa_id = _remessa AND representante_party_id IS NULL AND status <> 'cancelada' ORDER BY created_at LOOP
    IF c.status IN ('rascunho', 'montagem', 'conferida') THEN
      UPDATE kit_cycles SET representante_party_id = _representante WHERE id = c.id;
      INSERT INTO kit_events (cycle_id, kind, actor_user_id, reason, payload)
      VALUES (c.id, 'maleta.representante_definido', uid, v_motivo, jsonb_build_object('representante', _representante, 'remessa', r.numero));
      n := n + 1;
    ELSE
      fora := fora + 1; -- já saiu direto para a consultora: fica como está
    END IF;
  END LOOP;
  INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload)
  VALUES (uid, 'remessa.representante_definido', 'remessas', _remessa::text,
          jsonb_build_object('numero', r.numero, 'representante', _representante, 'nome', v_nome, 'motivo', v_motivo, 'maletas', n, 'ja_entregues', fora));
  RETURN jsonb_build_object('representante', v_nome, 'maletas', n, 'ja_entregues', fora);
END $function$;
REVOKE EXECUTE ON FUNCTION public.remessa_representante_definir(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remessa_representante_definir(uuid, uuid, text) TO authenticated, service_role;

-- 0477: a sugestão de representante na Nova remessa olha o PAPEL de representante ativo, não a situação
-- geral da pessoa (Daniel estava "inativo" como consultora e deixou de ser sugerido: remessa 958 nasceu sem representante).
CREATE OR REPLACE FUNCTION public.remessa_rep_sugerido(_praca uuid)
 RETURNS TABLE(party_id uuid, nome text, consultoras bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.id, r.display_name, count(*)
  from consultant_profiles cp
  join parties r on r.id = cp.representative_party_id and r.status not in ('bloqueado', 'desligado')
  join party_roles pr on pr.party_id = r.id and pr.role = 'representante' and pr.status = 'ativo'
  where cp.praca_id = _praca and _praca is not null
    and (select public.has_capability(auth.uid(), 'kit.manage'))
  group by r.id, r.display_name
  order by count(*) desc, r.display_name
$function$;