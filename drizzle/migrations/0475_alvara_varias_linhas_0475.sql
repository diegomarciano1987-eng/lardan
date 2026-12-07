-- 0475: alvará judicial recebido em 2+ linhas do extrato (ex.: 2 TEDs do mesmo processo).
-- Reaproveita o motor oficial (cob_judicial_alvara_receber) e a ligação N linhas → 1 baixa (fin_reconcile_baixa_existente).
CREATE OR REPLACE FUNCTION public.fin_mesa_alvara_conciliar_lote(_lines uuid[], _acordo uuid, _numero integer, _juros_confirmados bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ids uuid[]; l record; conta uuid; dia date; soma bigint:=0; n int:=0; ref text:=''; r jsonb; chave text; obs text;
  existente financial_reconciliations; ex cob_judicial_alvara_recebimentos; baixa uuid;
BEGIN
 IF NOT public.has_capability(auth.uid(),'finance.reconcile') OR NOT public.has_capability(auth.uid(),'finance.settlement.create') OR NOT public.cob_pode(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão para conciliar alvará.'; END IF;
 SELECT array_agg(x ORDER BY x) INTO ids FROM (SELECT DISTINCT x FROM unnest(_lines) x WHERE x IS NOT NULL) d;
 IF coalesce(array_length(ids,1),0)<2 THEN RAISE EXCEPTION 'Selecione duas ou mais entradas do extrato para o mesmo alvará.'; END IF;
 IF array_length(ids,1)>20 THEN RAISE EXCEPTION 'Selecione no máximo 20 entradas para um alvará.'; END IF;
 IF coalesce(_juros_confirmados,0)<0 THEN RAISE EXCEPTION 'Os juros confirmados não podem ser negativos.'; END IF;
 chave:='mesa:alvara:lote:'||md5(array_to_string(ids,','))||':'||_acordo||':'||_numero;
 obs:='Alvará judicial conciliado em '||array_length(ids,1)||' entradas · juros confirmados: '||coalesce(_juros_confirmados,0);
 PERFORM pg_advisory_xact_lock(hashtext(chave));
 SELECT * INTO existente FROM financial_reconciliations WHERE (idempotency_key=chave OR idempotency_key LIKE chave||':refeita:%') AND status='ativa' AND NOT is_reversal ORDER BY created_at DESC LIMIT 1;
 IF existente.id IS NOT NULL THEN
  IF existente.observacao IS DISTINCT FROM obs THEN RAISE EXCEPTION 'Esta conciliação já foi registrada com outros juros.'; END IF;
  IF NOT EXISTS(SELECT 1 FROM cob_judicial_alvara_recebimentos ar JOIN financial_settlements s ON s.id=ar.settlement_id WHERE ar.settlement_id=existente.settlement_id AND ar.acordo_id=_acordo AND ar.parcela_numero=_numero AND NOT EXISTS(SELECT 1 FROM financial_settlements rev WHERE rev.reversed_of=s.id)) THEN RAISE EXCEPTION 'A baixa vinculada foi estornada. Desfaça o vínculo antes de refazer.'; END IF;
  RETURN jsonb_build_object('id',existente.id,'settlement_id',existente.settlement_id,'repetido',true);
 END IF;
 FOR l IN SELECT * FROM financial_statement_lines WHERE id=ANY(ids) ORDER BY data,line_no,id FOR UPDATE LOOP
  IF l.kind<>'entrada' OR l.status NOT IN ('pendente','divergente') OR l.conciliado_cents<>0 THEN RAISE EXCEPTION 'Todas as linhas precisam ser entradas pendentes, sem conciliação parcial.'; END IF;
  IF conta IS NULL THEN conta:=l.financial_account_id; ELSIF conta<>l.financial_account_id THEN RAISE EXCEPTION 'As entradas precisam ser da mesma conta.'; END IF;
  soma:=soma+l.valor_cents; n:=n+1;
  IF dia IS NULL OR l.data>dia THEN dia:=l.data; END IF;
  ref:=ref||CASE WHEN ref='' THEN '' ELSE ' + ' END||coalesce(nullif(l.bank_id,''),l.id::text);
 END LOOP;
 IF n<>array_length(ids,1) THEN RAISE EXCEPTION 'Alguma entrada selecionada não foi encontrada no extrato.'; END IF;
 -- Alvará já registrado pela ficha de cobrança: só liga as entradas a essa baixa (sem novo dinheiro).
 SELECT ar.* INTO ex FROM cob_judicial_alvara_recebimentos ar WHERE ar.acordo_id=_acordo AND ar.parcela_numero=_numero
   AND NOT EXISTS(SELECT 1 FROM financial_settlements rev WHERE rev.reversed_of=ar.settlement_id) ORDER BY ar.created_at DESC LIMIT 1;
 IF ex.id IS NOT NULL THEN
  IF ex.conta_id<>conta OR ex.valor_cents<>soma THEN RAISE EXCEPTION 'Este alvará já foi registrado com outro valor ou em outra conta. Confira a baixa no Financeiro.'; END IF;
  baixa:=ex.settlement_id;
 ELSE
  r:=public.cob_judicial_alvara_receber(_acordo,_numero,conta,dia,ref,soma,coalesce(_juros_confirmados,0));
  baixa:=(r->>'settlement_id')::uuid;
 END IF;
 RETURN public.fin_reconcile_baixa_existente(ids,baixa,chave,obs);
END $function$;

REVOKE ALL ON FUNCTION public.fin_mesa_alvara_conciliar_lote(uuid[],uuid,integer,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fin_mesa_alvara_conciliar_lote(uuid[],uuid,integer,bigint) TO authenticated, service_role;