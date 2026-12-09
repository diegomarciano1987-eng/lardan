DO $mig$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.submit_candidatura(jsonb,jsonb)'::regprocedure);
  n := replace(d,
$old$    -- 0483: só a própria candidata (WhatsApp ou e-mail igual) ou uma candidatura encerrada recebe o envio novo
    v_pode := v_lead.cpf_digits IS NULL OR v_lead.whatsapp_norm = v_wa OR (v_email IS NOT NULL AND v_lead.email_norm = v_email)
      OR ((v_lead.archived_at IS NOT NULL OR v_lead.outcome <> 'aberta') AND v_lead.outcome <> 'ganha' AND public.crm_lead_maleta(v_lead) IS NULL);$old$,
$new$    -- 0486: mesmo encerrada, só reabre quando WhatsApp ou e-mail confirma que é a mesma pessoa.
    v_pode := v_lead.cpf_digits IS NULL OR v_lead.whatsapp_norm = v_wa OR (v_email IS NOT NULL AND v_lead.email_norm = v_email);$new$);
  IF n = d THEN RAISE EXCEPTION '0486: regra de duplicidade da candidatura não encontrada'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.captacao_reenvio(text,jsonb)'::regprocedure);
  n := replace(d, 'IF NOT v_reabrir AND NOT v_mesma THEN', 'IF NOT v_mesma THEN');
  IF n = d THEN RAISE EXCEPTION '0486: trava de contato do reenvio não encontrada'; END IF;
  n := replace(n,
    'RETURN jsonb_build_object(''aberta'', true, ''reaberta'', false, ''mesmo_contato'', false, ''motivo'', ''contato_diferente'');',
    'RETURN jsonb_build_object(''aberta'', NOT v_reabrir, ''reaberta'', false, ''mesmo_contato'', false, ''motivo'', ''contato_diferente'');');
  EXECUTE n;

  d := pg_get_functiondef('public.vitrine_comprar(text,jsonb,jsonb,text,text)'::regprocedure);
  n := replace(d,
$old$    -- 0480: cadastro com histórico exige o mesmo telefone (cadastro ou compra anterior); cadastro-casca da própria vitrine segue livre
    IF (EXISTS (SELECT 1 FROM contact_points cp WHERE cp.party_id = party)
        OR EXISTS (SELECT 1 FROM financial_titles ft WHERE ft.party_id = party AND coalesce(ft.id_externo, '') NOT LIKE 'pedido:%'))
       AND NOT EXISTS (SELECT 1 FROM contact_points cp WHERE cp.party_id = party AND cp.kind::text IN ('whatsapp', 'telefone')$old$,
$new$    -- 0486: todo CPF já cadastrado exige o telefone do cadastro ou de uma compra anterior.
    IF NOT EXISTS (SELECT 1 FROM contact_points cp WHERE cp.party_id = party AND cp.kind::text IN ('whatsapp', 'telefone')$new$);
  IF n = d THEN RAISE EXCEPTION '0486: conferência de telefone da vitrine não encontrada'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.pdv_cliente_salvar(text,jsonb)'::regprocedure);
  n := replace(d,
$old$    IF v_da_loja THEN
      UPDATE parties SET birth_date=coalesce(birth_date,nasc), doc=coalesce(parties.doc,v_doc), doc_digits=coalesce(parties.doc_digits,v_doc) WHERE id=pid;$old$,
$new$    -- 0486: um CPF isolado não revela o nome nem cria vínculo; o telefone do cadastro confirma a cliente.
    IF NOT v_da_loja
       AND NOT EXISTS (SELECT 1 FROM pdv_clientes pc WHERE pc.party_id=pid AND pc.unidade_id=s.unidade_id)
       AND NOT EXISTS (SELECT 1 FROM contact_points cp WHERE cp.party_id=pid AND cp.kind::text IN ('whatsapp','telefone')
                       AND regexp_replace(coalesce(cp.value_norm,cp.value),'\D','','g') IN (tel,'55'||tel)) THEN
      RAISE EXCEPTION 'Este CPF já tem cadastro. Informe o mesmo WhatsApp do cadastro para vincular a cliente.';
    END IF;
    IF v_da_loja THEN
      UPDATE parties SET birth_date=coalesce(birth_date,nasc), doc=coalesce(parties.doc,v_doc), doc_digits=coalesce(parties.doc_digits,v_doc) WHERE id=pid;$new$);
  IF n = d THEN RAISE EXCEPTION '0486: ponto de proteção do cadastro PDV não encontrado'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.fin_statement_file_register(jsonb)'::regprocedure);
  n := replace(d,
$old$  select f.id as file_id, i.id as import_id, coalesce(i.total_linhas,0) as total into v_ex$old$,
$new$  if coalesce(_payload->>'financial_account_id','') !~ '^[0-9a-f-]{36}$'
     or coalesce(_payload->>'storage_path','') !~ '^[0-9a-f-]{36}/[^/].*$'
     or (_payload->>'storage_path') not like ((_payload->>'financial_account_id') || '/%')
     or position('..' in coalesce(_payload->>'storage_path','')) > 0 then
    raise exception 'Arquivo fora da conta selecionada';
  end if;
  select f.id as file_id, i.id as import_id, coalesce(i.total_linhas,0) as total into v_ex$new$);
  IF n = d THEN RAISE EXCEPTION '0486: registro de arquivo do extrato não encontrado'; END IF;
  EXECUTE n;
END $mig$;
