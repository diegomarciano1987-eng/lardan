-- 0483 — PDV e candidatura do site não alteram o cadastro de outra pessoa escolhida só pelo CPF.

CREATE OR REPLACE FUNCTION public.pdv_cliente_salvar(_token_hash text, _c jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s pdv_sessoes; m pdv_membros; uid uuid; pid uuid;
  nome text := nullif(trim(left(_c->>'nome',150)),'');
  v_doc text := nullif(regexp_replace(coalesce(_c->>'doc',''),'\D','','g'),'');
  tel text := nullif(regexp_replace(coalesce(_c->>'telefone',''),'\D','','g'),'');
  mail text := nullif(lower(trim(left(_c->>'email',255))),'');
  insta text := nullif(regexp_replace(trim(left(coalesce(_c->>'instagram',''),60)),'^@+',''),'');
  nasc date; cep text := nullif(regexp_replace(coalesce(_c->>'cep',''),'\D','','g'),'');
  -- 0483: a loja só altera o cadastro oficial de quem ela mesma cadastrou; os demais ela apenas liga à sua lista.
  v_da_loja boolean := false;
BEGIN
  s := public.pdv_sessao(_token_hash); m := public.pdv_exigir_operadora(s);
  SELECT user_id INTO uid FROM pdv_membros WHERE id=m.id;
  IF nome IS NULL THEN RAISE EXCEPTION 'Informe o nome da cliente.'; END IF;
  IF v_doc IS NOT NULL AND length(v_doc)<>11 THEN RAISE EXCEPTION 'CPF deve ter 11 dígitos.'; END IF;
  IF tel IS NOT NULL AND length(tel) NOT IN (10,11) THEN RAISE EXCEPTION 'WhatsApp deve ter DDD + número (10 ou 11 dígitos).'; END IF;
  IF mail IS NOT NULL AND mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido.'; END IF;
  IF nullif(_c->>'nascimento','') IS NOT NULL THEN nasc := (_c->>'nascimento')::date; END IF;
  pid := nullif(_c->>'party_id','')::uuid;
  IF pid IS NOT NULL AND NOT EXISTS(select 1 from pdv_clientes where party_id=pid and unidade_id=s.unidade_id) THEN pid := null; END IF;
  IF pid IS NULL AND v_doc IS NOT NULL THEN SELECT id INTO pid FROM parties WHERE doc_digits=v_doc AND is_active ORDER BY created_at LIMIT 1; END IF;
  IF pid IS NULL AND tel IS NOT NULL THEN
    SELECT c.party_id INTO pid FROM pdv_clientes c JOIN contact_points cp ON cp.party_id=c.party_id
     WHERE c.unidade_id=s.unidade_id AND regexp_replace(coalesce(cp.value_norm,cp.value),'\D','','g') IN (tel,'55'||tel) LIMIT 1;
  END IF;
  IF pid IS NULL THEN
    INSERT INTO parties(kind,display_name,legal_name,doc,doc_digits,birth_date,status,created_by)
    VALUES ('pessoa',nome,nome,v_doc,v_doc,nasc,'ativo',uid) RETURNING id INTO pid;
    v_da_loja := true;
  ELSE
    v_da_loja := EXISTS (
      SELECT 1 FROM parties p
        JOIN pdv_membros mm ON mm.user_id = p.created_by AND mm.unidade_id = s.unidade_id
        JOIN pdv_clientes c ON c.party_id = p.id AND c.unidade_id = s.unidade_id
       WHERE p.id = pid);
    IF v_da_loja THEN
      UPDATE parties SET birth_date=coalesce(birth_date,nasc), doc=coalesce(parties.doc,v_doc), doc_digits=coalesce(parties.doc_digits,v_doc) WHERE id=pid;
    END IF;
  END IF;
  IF v_da_loja THEN
    IF NOT EXISTS(select 1 from party_roles where party_id=pid and role='cliente') THEN
      INSERT INTO party_roles(party_id,role,created_by) VALUES (pid,'cliente',uid); END IF;
    IF tel IS NOT NULL AND NOT EXISTS(select 1 from contact_points where party_id=pid and regexp_replace(coalesce(value_norm,value),'\D','','g') IN (tel,'55'||tel)) THEN
      INSERT INTO contact_points(party_id,kind,value,label) VALUES (pid,'whatsapp',tel,'PDV'); END IF;
    IF mail IS NOT NULL AND NOT EXISTS(select 1 from contact_points where party_id=pid and lower(value)=mail) THEN
      INSERT INTO contact_points(party_id,kind,value,label) VALUES (pid,'email',mail,'PDV'); END IF;
    IF cep IS NOT NULL AND length(cep)=8 AND NOT EXISTS(select 1 from party_addresses where party_id=pid) THEN
      INSERT INTO party_addresses(party_id,label,postal_code,street,street_number,complement,district,city,uf,is_primary)
      VALUES (pid,'Principal',cep,nullif(left(_c->>'rua',150),''),nullif(left(_c->>'numero',20),''),nullif(left(_c->>'complemento',80),''),nullif(left(_c->>'bairro',80),''),nullif(left(_c->>'cidade',80),''),nullif(upper(left(_c->>'uf',2)),''),true);
    END IF;
  END IF;
  INSERT INTO pdv_clientes(unidade_id,party_id,instagram,email,observacoes,criado_por)
  VALUES (s.unidade_id,pid,insta,mail,nullif(left(_c->>'observacoes',500),''),m.id)
  ON CONFLICT (unidade_id,party_id) DO UPDATE SET instagram=coalesce(excluded.instagram,pdv_clientes.instagram), email=coalesce(excluded.email,pdv_clientes.email), observacoes=coalesce(excluded.observacoes,pdv_clientes.observacoes), updated_at=now();
  RETURN jsonb_build_object('party_id',pid,'nome',(select display_name from parties where id=pid));
END $function$;

-- submit_candidatura: reenvio com o mesmo CPF e outro contato não toca na candidatura em andamento.
DO $do$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
   WHERE ns.nspname = 'public' AND p.proname = 'submit_candidatura';
  IF d IS NULL THEN RAISE EXCEPTION 'submit_candidatura não encontrada'; END IF;
  IF position('v_pode boolean' in d) > 0 THEN RETURN; END IF;

  n := regexp_replace(d, 'v_rep uuid;', 'v_rep uuid;' || E'\n  v_pode boolean := true;');
  IF n = d THEN RAISE EXCEPTION '0483: declaração não encontrada'; END IF; d := n;

  n := regexp_replace(d, 'v_dup := true;\s+UPDATE public\.leads SET',
    'v_dup := true;' || E'\n' ||
    '    -- 0483: só a própria candidata (WhatsApp ou e-mail igual) ou uma candidatura encerrada recebe o envio novo' || E'\n' ||
    '    v_pode := v_lead.cpf_digits IS NULL OR v_lead.whatsapp_norm = v_wa OR (v_email IS NOT NULL AND v_lead.email_norm = v_email)' || E'\n' ||
    '      OR ((v_lead.archived_at IS NOT NULL OR v_lead.outcome <> ''aberta'') AND v_lead.outcome <> ''ganha'' AND public.crm_lead_maleta(v_lead) IS NULL);' || E'\n' ||
    '    IF v_pode THEN' || E'\n' ||
    '    UPDATE public.leads SET');
  IF n = d THEN RAISE EXCEPTION '0483: início do UPDATE não encontrado'; END IF; d := n;

  n := regexp_replace(d, 'RETURNING \* INTO v_lead;(\s+INSERT INTO public\.candidatura_submissions \(lead_id, protocol, payload, tracking, ip, user_agent, is_duplicate\))',
    'RETURNING * INTO v_lead;' || E'\n    END IF;' || '\1');
  IF n = d THEN RAISE EXCEPTION '0483: fim do UPDATE não encontrado'; END IF; d := n;

  n := replace(d, '''Mesma pessoa identificada por CPF, WhatsApp ou e-mail. O histórico anterior foi mantido.''',
    'CASE WHEN v_pode THEN ''Mesma pessoa identificada por CPF, WhatsApp ou e-mail. O histórico anterior foi mantido.'' ELSE ''Mesmo CPF com outro WhatsApp e outro e-mail. A candidatura não foi alterada; confira com a candidata.'' END');
  IF n = d THEN RAISE EXCEPTION '0483: texto do histórico não encontrado'; END IF; d := n;

  n := replace(d, 'jsonb_build_object(''protocol'', v_lead.protocol, ''duplicate'', true)',
    'jsonb_build_object(''protocol'', v_lead.protocol, ''duplicate'', true, ''pode_atualizar'', v_pode)');
  IF n = d THEN RAISE EXCEPTION '0483: retorno não encontrado'; END IF; d := n;

  EXECUTE d;
END $do$;