ALTER TABLE public.kit_cycles ADD COLUMN IF NOT EXISTS acerto_data_manual date;
CREATE OR REPLACE FUNCTION public.maleta_data_manual_preservar() RETURNS trigger LANGUAGE plpgsql SET search_path TO public AS $$ BEGIN IF NEW.acerto_data_manual IS NOT NULL THEN NEW.due_at := ((NEW.acerto_data_manual + time '18:00') AT TIME ZONE 'America/Sao_Paulo'); END IF; RETURN NEW; END $$;
CREATE TRIGGER zz_acerto_data_manual BEFORE INSERT OR UPDATE OF due_at, acerto_data_manual ON public.kit_cycles FOR EACH ROW EXECUTE FUNCTION public.maleta_data_manual_preservar();
CREATE OR REPLACE FUNCTION public.maleta_data_acerto_definir(_cycle uuid, _data date, _motivo text, _esperada date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE c public.kit_cycles; anterior date; uid uuid := auth.uid();
BEGIN
 IF uid IS NULL OR NOT public.has_role(uid,'master') OR NOT public.access_segundo_fator_sessao_ok() THEN RAISE EXCEPTION 'Somente Master pode alterar a data do acerto.' USING errcode='42501'; END IF;
 IF _data IS NULL OR length(btrim(coalesce(_motivo,''))) < 5 OR length(_motivo)>500 THEN RAISE EXCEPTION 'Informe a data e um motivo de 5 a 500 caracteres.'; END IF;
 SELECT * INTO c FROM public.kit_cycles WHERE id=_cycle FOR UPDATE;
 IF c.id IS NULL THEN RAISE EXCEPTION 'Maleta não encontrada.'; END IF;
 IF c.status IN ('encerrada','cancelada') THEN RAISE EXCEPTION 'Esta maleta já foi encerrada ou cancelada.'; END IF;
 anterior := public.kit_data_acerto(c);
 IF anterior IS DISTINCT FROM _esperada THEN RAISE EXCEPTION 'A data mudou. Atualize a maleta antes de salvar.' USING errcode='P0409'; END IF;
 IF anterior=_data THEN RETURN jsonb_build_object('de',anterior,'para',_data,'repetida',true); END IF;
 UPDATE public.kit_cycles SET acerto_data_manual=_data, due_at=((_data + time '18:00') AT TIME ZONE 'America/Sao_Paulo'), updated_by=uid, updated_at=now() WHERE id=_cycle;
 INSERT INTO public.kit_events(cycle_id,kind,actor_user_id,payload) VALUES(_cycle,'acerto.data_alterada',uid,jsonb_build_object('de',anterior,'para',_data,'motivo',btrim(_motivo)));
 INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,payload) VALUES(uid,'maleta.data_acerto_alterada','kit_cycles',_cycle::text,jsonb_build_object('de',anterior,'para',_data,'motivo',btrim(_motivo)));
 RETURN jsonb_build_object('de',anterior,'para',_data,'repetida',false);
END $$;
REVOKE ALL ON FUNCTION public.maleta_data_acerto_definir(uuid,date,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.maleta_data_acerto_definir(uuid,date,text,date) TO authenticated;
CREATE OR REPLACE FUNCTION public.kit_acrescimo_via_alterar(_movement uuid, _via text, _motivo text, _esperada text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE m public.kit_movements; uid uuid := auth.uid();
BEGIN
 IF uid IS NULL OR NOT (public.has_capability(uid,'kit.manage') OR public.has_capability(uid,'kit.acrescimo')) OR NOT public.access_segundo_fator_sessao_ok() THEN RAISE EXCEPTION 'Sem permissão para alterar a entrega.' USING errcode='42501'; END IF;
 IF _via IS NULL OR _via NOT IN ('correios','representante','retirada','extra') THEN RAISE EXCEPTION 'Selecione uma forma de entrega válida.'; END IF;
 IF length(btrim(coalesce(_motivo,'')))<5 OR length(_motivo)>500 THEN RAISE EXCEPTION 'Informe um motivo de 5 a 500 caracteres.'; END IF;
 SELECT * INTO m FROM public.kit_movements WHERE id=_movement FOR UPDATE;
 IF m.id IS NULL THEN RAISE EXCEPTION 'Lote não encontrado.'; END IF;
 IF NOT public.kit_cycle_in_scope(m.cycle_id) THEN RAISE EXCEPTION 'Maleta fora da carteira.' USING errcode='42501'; END IF;
 IF m.type::text <> 'acrescimo' OR m.status::text='cancelado' OR m.entrega_via='remarcada' THEN RAISE EXCEPTION 'Este movimento não permite alterar a entrega.'; END IF;
 IF m.entrega_via IS DISTINCT FROM _esperada THEN RAISE EXCEPTION 'A entrega mudou. Atualize a maleta.' USING errcode='P0409'; END IF;
 IF m.entrega_via=_via THEN RETURN jsonb_build_object('via',_via,'repetida',true); END IF;
 IF EXISTS(SELECT 1 FROM public.extras_correios_envios WHERE movement_id=_movement AND status NOT IN ('erro','cancelada')) THEN RAISE EXCEPTION 'Este lote já tem envio nos Correios. Cancele a pré-postagem antes de alterar; envios postados não podem mudar de forma.'; END IF;
 UPDATE public.kit_movements SET entrega_via=_via WHERE id=_movement;
 INSERT INTO public.audit_logs(actor_id,action,entity,entity_id,payload) VALUES(uid,'extras.entrega_alterada','kit_movements',_movement::text,jsonb_build_object('de',m.entrega_via,'para',_via,'motivo',btrim(_motivo),'cycle_id',m.cycle_id));
 RETURN jsonb_build_object('via',_via,'repetida',false);
END $$;
REVOKE ALL ON FUNCTION public.kit_acrescimo_via_alterar(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.kit_acrescimo_via_alterar(uuid,text,text,text) TO authenticated;
DO $$ DECLARE d text; n text; BEGIN
 d:=pg_get_functiondef('public.captacao_montagem_painel()'::regprocedure);
 n:=replace(d,'l.full_name AS nome, p.code','l.full_name AS nome, l.whatsapp AS telefone, p.code');
 IF n=d THEN RAISE EXCEPTION 'Não encontrou o campo de nome da captação.'; END IF; EXECUTE n;
 d:=pg_get_functiondef('public.kit_detail(uuid)'::regprocedure);
 n:=replace(d,'''ciclo'', to_jsonb(c),','''ciclo'', to_jsonb(c), ''data_acerto'', public.kit_data_acerto(c),');
 IF n=d THEN RAISE EXCEPTION 'Não encontrou ciclo no detalhe.'; END IF; EXECUTE n;
 d:=pg_get_functiondef('public.kit_pedido_dados(uuid)'::regprocedure);
 n:=replace(d,'coalesce(r.data_acerto, (kc.due_at AT TIME ZONE ''America/Sao_Paulo'')::date)','public.kit_data_acerto(kc)');
 IF n=d THEN RAISE EXCEPTION 'Não encontrou data no pedido.'; END IF; EXECUTE n;
END $$;