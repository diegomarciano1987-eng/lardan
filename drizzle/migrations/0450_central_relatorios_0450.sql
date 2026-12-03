CREATE OR REPLACE FUNCTION public.rel_exigir()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_capability(auth.uid(), 'finance.dashboard.view') OR public.has_capability(auth.uid(), 'finance.view')) THEN RAISE EXCEPTION 'Sem permissão para a Central de Relatórios.' USING errcode='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.rel_exigir() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_exigir() TO authenticated;
CREATE OR REPLACE FUNCTION public.rel_vendas_base(_de date,_ate date,_praca uuid DEFAULT NULL,_rep uuid DEFAULT NULL)
RETURNS TABLE(fonte text,chave text,data date,party_id uuid,nome text,codigo text,praca_id uuid,rep_party_id uuid,pecas_enviadas integer,pecas_vendidas integer,enviado_cents bigint,vendido_cents bigint,comissao_cents bigint,remessa integer,codcli integer,kit integer,pre_baixa_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT * FROM (
 SELECT 'smalldata'::text,m.remessa||'/'||m.codcli||'/'||m.kit,m.fechamento,lc.party_id,coalesce(pp.display_name,lc.nome,'Cód. '||m.codcli),coalesce(pp.code,m.codcli::text),lp.praca_id,lr.party_id,
 coalesce(m.pecas_enviadas,0),coalesce(m.pecas_vendidas,0),coalesce(m.valor_enviado_cents,0)::bigint,coalesce(m.valor_venda_cents,0)::bigint,NULL::bigint,m.remessa,m.codcli,m.kit,NULL::uuid
 FROM legado_maletas m JOIN legado_remessas r ON r.numero=m.remessa LEFT JOIN legado_consultoras lc ON lc.codcli=m.codcli LEFT JOIN parties pp ON pp.id=lc.party_id LEFT JOIN legado_pracas lp ON lp.codigo=r.praca LEFT JOIN legado_representantes lr ON lr.codigo=r.representante
 WHERE m.tipo='remessa' AND m.fechamento BETWEEN _de AND _ate AND m.pecas_enviadas>0 AND NOT coalesce(lc.interna,false)
 AND NOT EXISTS(SELECT 1 FROM remessas rr JOIN kit_cycles k ON k.remessa_id=rr.id AND k.status<>'cancelada' WHERE rr.numero=m.remessa)
 UNION ALL
 SELECT 'cloud',p.id::text,(coalesce(p.encerrada_em,p.conferida_em,p.fechada_em) AT TIME ZONE 'America/Sao_Paulo')::date,c.consultora_party_id,pa.display_name,pa.code,coalesce(rm.praca_id,cp.praca_id),coalesce(rm.representante_party_id,cp.representative_party_id),coalesce(c.quantity_total,0),coalesce((SELECT sum(i.qtd_vendida) FROM kit_pre_baixa_itens i WHERE i.pre_baixa_id=p.id),0)::int,coalesce(c.reference_total_cents,0)::bigint,coalesce(p.vendido_final_cents,p.total_vendido_cents,0)::bigint,p.comissao_cents::bigint,rm.numero,NULL,NULL,p.id
 FROM kit_pre_baixas p JOIN kit_cycles c ON c.id=p.cycle_id JOIN parties pa ON pa.id=c.consultora_party_id LEFT JOIN remessas rm ON rm.id=c.remessa_id LEFT JOIN consultant_profiles cp ON cp.party_id=c.consultora_party_id
 WHERE p.status NOT IN('aberta','cancelada') AND (coalesce(p.encerrada_em,p.conferida_em,p.fechada_em) AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN _de AND _ate
 ) b(fonte,chave,data,party_id,nome,codigo,praca_id,rep_party_id,pecas_enviadas,pecas_vendidas,enviado_cents,vendido_cents,comissao_cents,remessa,codcli,kit,pre_baixa_id)
 WHERE (_praca IS NULL OR b.praca_id=_praca) AND (_rep IS NULL OR b.rep_party_id=_rep)
$$;
REVOKE ALL ON FUNCTION public.rel_vendas_base(date,date,uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.rel_vendas_itens(_de date,_ate date,_praca uuid DEFAULT NULL,_rep uuid DEFAULT NULL)
RETURNS TABLE(chave text,nome text,referencia text,categoria text,product_id uuid,qtd bigint,valor_cents bigint,party_id uuid,fonte text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 WITH b AS(SELECT * FROM public.rel_vendas_base(_de,_ate,_praca,_rep))
 SELECT coalesce(lp.product_id::text,'sd:'||mv.produto),coalesce(pr.name,lp.nome,'Produto '||mv.produto),coalesce(pr.reference_code,lp.referencia),coalesce(cat.name,initcap(lower(nullif(btrim(lp.categoria),''))),'Sem categoria'),lp.product_id,mv.quantidade::bigint,(mv.quantidade::bigint*mv.valor_unitario_cents)::bigint,b.party_id,'smalldata'
 FROM b JOIN legado_maleta_vendidos mv ON mv.remessa=b.remessa AND mv.codcli=b.codcli AND mv.kit=b.kit LEFT JOIN legado_produtos lp ON lp.codigo=mv.produto LEFT JOIN products pr ON pr.id=lp.product_id LEFT JOIN categories cat ON cat.id=pr.category_id WHERE b.fonte='smalldata'
 UNION ALL
 SELECT pr.id::text,pr.name,pr.reference_code,coalesce(cat.name,'Sem categoria'),pr.id,it.qtd_vendida::bigint,(it.qtd_vendida::bigint*it.preco_cents)::bigint,b.party_id,'cloud'
 FROM b JOIN kit_pre_baixa_itens it ON it.pre_baixa_id=b.pre_baixa_id AND it.qtd_vendida>0 JOIN product_variants v ON v.id=it.variant_id JOIN products pr ON pr.id=v.product_id LEFT JOIN categories cat ON cat.id=pr.category_id WHERE b.fonte='cloud'
$$;
REVOKE ALL ON FUNCTION public.rel_vendas_itens(date,date,uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.rel_origem_rotulo(_sistema text,_origem text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN _sistema='maleta_perdida' THEN 'Maletas perdidas' WHEN _sistema='fiado_historico' THEN 'Fiado histórico (parcelado)' WHEN _sistema='pre_baixa' THEN 'Acertos de maleta (Cloud)' WHEN _sistema='asaas' THEN 'Cobranças Asaas' WHEN _sistema IN('planilha','planilha_contas_a_receber') THEN 'Importado de planilha' WHEN _sistema='extrato' THEN 'Criado na conciliação' WHEN _origem='consultora' THEN 'Pedidos do app da consultora' WHEN _origem='pdv' THEN 'PDV / balcão' ELSE 'Lançado à mão / outros' END $$;
CREATE OR REPLACE FUNCTION public.rel_painel(_de date,_ate date,_cde date DEFAULT NULL,_cate date DEFAULT NULL,_praca uuid DEFAULT NULL,_rep uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; s_de date; fo jsonb; foc jsonb; k jsonb; kc jsonb; serie jsonb; dre jsonb; dre_c jsonb; aging jsonb; top jsonb; pracas jsonb; cats jsonb; prods jsonb; rua jsonb;
BEGIN
 PERFORM public.rel_exigir();
 IF _de IS NULL OR _ate IS NULL OR _de>_ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
 IF _cde IS NULL OR _cate IS NULL THEN _cate:=_de-1; _cde:=_cate-(_ate-_de); END IF;
 s_de:=(date_trunc('month',_ate)-interval '11 months')::date;
 SELECT jsonb_build_object('vendido_cents',coalesce(sum(vendido_cents),0),'enviado_cents',coalesce(sum(enviado_cents),0),'maletas',count(*),'revendedoras',count(DISTINCT coalesce(party_id::text,chave)),'pecas_vendidas',coalesce(sum(pecas_vendidas),0),'pecas_enviadas',coalesce(sum(pecas_enviadas),0),'comissao_acertos_cents',coalesce(sum(comissao_cents),0),'vendido_cloud_cents',coalesce(sum(vendido_cents) FILTER(WHERE fonte='cloud'),0),'vendido_smalldata_cents',coalesce(sum(vendido_cents) FILTER(WHERE fonte='smalldata'),0)) INTO k FROM public.rel_vendas_base(_de,_ate,_praca,_rep);
 SELECT jsonb_build_object('vendido_cents',coalesce(sum(vendido_cents),0),'enviado_cents',coalesce(sum(enviado_cents),0),'maletas',count(*),'revendedoras',count(DISTINCT coalesce(party_id::text,chave)),'pecas_vendidas',coalesce(sum(pecas_vendidas),0),'pecas_enviadas',coalesce(sum(pecas_enviadas),0)) INTO kc FROM public.rel_vendas_base(_cde,_cate,_praca,_rep);
 fo:=public.fin_overview(_de,_ate);
 SELECT jsonb_build_object('recebido_periodo_cents',coalesce(sum(CASE WHEN is_reversal THEN -abs(valor_cents) ELSE valor_cents END) FILTER(WHERE direction='receivable'),0),'pago_periodo_cents',coalesce(sum(CASE WHEN is_reversal THEN -abs(valor_cents) ELSE valor_cents END) FILTER(WHERE direction='payable'),0)) INTO foc FROM financial_settlements WHERE data BETWEEN _cde AND least(_cate,hoje);
 SELECT jsonb_build_object('receita_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='receita'),0),'deducoes_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='deducao'),0),'custos_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='custo'),0),'despesas_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='despesa'),0),'comissao_consultoras_cents',coalesce(sum(valor_cents) FILTER(WHERE codigo LIKE '4.3.2%'),0),'comissao_representantes_cents',coalesce(sum(valor_cents) FILTER(WHERE codigo LIKE '4.3.1%'),0)) INTO dre FROM public.fin_dre_base(_de,_ate,'competencia',NULL,NULL);
 SELECT jsonb_build_object('receita_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='receita'),0),'deducoes_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='deducao'),0),'custos_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='custo'),0),'despesas_cents',coalesce(sum(valor_cents) FILTER(WHERE natureza='despesa'),0)) INTO dre_c FROM public.fin_dre_base(_cde,_cate,'competencia',NULL,NULL);
 WITH meses AS(SELECT to_char(g,'YYYY-MM') mes FROM generate_series(s_de,date_trunc('month',_ate)::date,interval '1 month') g),
 v AS(SELECT to_char(data,'YYYY-MM') mes,sum(vendido_cents) vendido,sum(enviado_cents) enviado,count(*) maletas,count(DISTINCT coalesce(party_id::text,chave)) revendedoras FROM public.rel_vendas_base(s_de,(date_trunc('month',_ate)+interval '1 month - 1 day')::date,_praca,_rep) GROUP BY 1),
 f AS(SELECT to_char(data,'YYYY-MM') mes,sum(CASE WHEN is_reversal THEN -abs(valor_cents) ELSE valor_cents END) FILTER(WHERE direction='receivable') recebido,sum(CASE WHEN is_reversal THEN -abs(valor_cents) ELSE valor_cents END) FILTER(WHERE direction='payable') pago FROM financial_settlements WHERE data BETWEEN s_de AND least((date_trunc('month',_ate)+interval '1 month - 1 day')::date,hoje) GROUP BY 1),
 d AS(SELECT to_char(data,'YYYY-MM') mes,sum(valor_cents) FILTER(WHERE natureza='receita')-coalesce(sum(valor_cents) FILTER(WHERE natureza='deducao'),0) receita,sum(valor_cents) FILTER(WHERE natureza IN('custo','despesa')) gastos,sum(valor_cents) FILTER(WHERE codigo LIKE '4.3.2%') comissao FROM public.fin_dre_base(s_de,(date_trunc('month',_ate)+interval '1 month - 1 day')::date,'competencia',NULL,NULL) GROUP BY 1)
 SELECT jsonb_agg(jsonb_build_object('mes',m.mes,'vendido_cents',coalesce(v.vendido,0),'enviado_cents',coalesce(v.enviado,0),'maletas',coalesce(v.maletas,0),'revendedoras',coalesce(v.revendedoras,0),'sell_through',CASE WHEN coalesce(v.enviado,0)>0 THEN round(100.0*v.vendido/v.enviado,1) END,'recebido_cents',coalesce(f.recebido,0),'pago_cents',coalesce(f.pago,0),'receita_cents',coalesce(d.receita,0),'gastos_cents',coalesce(d.gastos,0),'resultado_cents',coalesce(d.receita,0)-coalesce(d.gastos,0),'comissao_cents',coalesce(d.comissao,0)) ORDER BY m.mes) INTO serie FROM meses m LEFT JOIN v USING(mes) LEFT JOIN f USING(mes) LEFT JOIN d USING(mes);
 WITH a AS(SELECT x.saldo_cents,hoje-x.vencimento atraso,public.rel_origem_rotulo(t.sistema_origem,t.origem) origem,x.party_id FROM public.cob_parcelas_abertas() x JOIN financial_titles t ON t.id=x.title_id WHERE x.saldo_cents>0)
 SELECT jsonb_build_object('carteira_cents',coalesce(sum(saldo_cents),0),'vencido_cents',coalesce(sum(saldo_cents) FILTER(WHERE atraso>0),0),'maletas_perdidas_cents',coalesce(sum(saldo_cents) FILTER(WHERE origem='Maletas perdidas'),0),'vencido_sem_perdidas_cents',coalesce(sum(saldo_cents) FILTER(WHERE atraso>0 AND origem<>'Maletas perdidas'),0),'vencido_30_sem_perdidas_cents',coalesce(sum(saldo_cents) FILTER(WHERE atraso>30 AND origem<>'Maletas perdidas'),0),'carteira_sem_perdidas_cents',coalesce(sum(saldo_cents) FILTER(WHERE origem<>'Maletas perdidas'),0),'devedoras',count(DISTINCT party_id) FILTER(WHERE atraso>0),
 'faixas',(SELECT jsonb_agg(jsonb_build_object('faixa',f.rot,'ordem',f.o,'cents',coalesce((SELECT sum(a2.saldo_cents) FROM a a2 WHERE a2.atraso BETWEEN f.ini AND f.fim AND a2.origem<>'Maletas perdidas'),0),'perdidas_cents',coalesce((SELECT sum(a2.saldo_cents) FROM a a2 WHERE a2.atraso BETWEEN f.ini AND f.fim AND a2.origem='Maletas perdidas'),0)) ORDER BY f.o) FROM(VALUES(0,'A vencer',-100000,0),(1,'1–30',1,30),(2,'31–90',31,90),(3,'91–180',91,180),(4,'181–365',181,365),(5,'+365',366,1000000)) f(o,rot,ini,fim)),
 'origens',(SELECT jsonb_agg(jsonb_build_object('origem',origem,'cents',c,'vencido_cents',vc) ORDER BY c DESC) FROM(SELECT origem,sum(saldo_cents) c,sum(saldo_cents) FILTER(WHERE atraso>0) vc FROM a GROUP BY 1) o)) INTO aging FROM a;
 SELECT coalesce(jsonb_agg(x ORDER BY(x->>'vendido_cents')::bigint DESC),'[]'::jsonb) INTO top FROM(SELECT jsonb_build_object('nome',max(nome),'codigo',max(codigo),'vendido_cents',sum(vendido_cents),'maletas',count(*),'sell_through',CASE WHEN sum(enviado_cents)>0 THEN round(100.0*sum(vendido_cents)/sum(enviado_cents),1) END) x FROM public.rel_vendas_base(_de,_ate,_praca,_rep) GROUP BY coalesce(party_id::text,chave) ORDER BY sum(vendido_cents) DESC LIMIT 10) t;
 SELECT coalesce(jsonb_agg(x ORDER BY(x->>'vendido_cents')::bigint DESC),'[]'::jsonb) INTO pracas FROM(SELECT jsonb_build_object('praca',coalesce(cp.nome,'Sem praça'),'vendido_cents',sum(b.vendido_cents),'maletas',count(*),'sell_through',CASE WHEN sum(b.enviado_cents)>0 THEN round(100.0*sum(b.vendido_cents)/sum(b.enviado_cents),1) END) x FROM public.rel_vendas_base(_de,_ate,_praca,_rep) b LEFT JOIN cob_pracas cp ON cp.id=b.praca_id GROUP BY cp.nome ORDER BY sum(b.vendido_cents) DESC LIMIT 12) t;
 SELECT coalesce(jsonb_agg(jsonb_build_object('categoria',categoria,'qtd',q,'valor_cents',v) ORDER BY v DESC),'[]'::jsonb) INTO cats FROM(SELECT categoria,sum(qtd) q,sum(valor_cents) v FROM public.rel_vendas_itens(_de,_ate,_praca,_rep) GROUP BY 1) c;
 SELECT coalesce(jsonb_agg(jsonb_build_object('nome',nome,'referencia',referencia,'categoria',categoria,'qtd',q,'valor_cents',v) ORDER BY q DESC),'[]'::jsonb) INTO prods FROM(SELECT max(nome) nome,max(referencia) referencia,max(categoria) categoria,sum(qtd) q,sum(valor_cents) v FROM public.rel_vendas_itens(_de,_ate,_praca,_rep) GROUP BY chave ORDER BY sum(qtd) DESC,sum(valor_cents) DESC LIMIT 10) p;
 SELECT jsonb_build_object('cloud_cents',coalesce((SELECT sum(c.reference_total_cents) FROM kit_cycles c WHERE c.status IN('expedida','transito','recebida','operacao','acerto') AND c.consultora_party_id IS NOT NULL),0),'cloud_maletas',(SELECT count(*) FROM kit_cycles c WHERE c.status IN('expedida','transito','recebida','operacao','acerto') AND c.consultora_party_id IS NOT NULL),'smalldata_cents',coalesce((SELECT sum(m.valor_enviado_cents) FROM legado_maletas m WHERE m.tipo='remessa' AND m.fechamento IS NULL AND NOT EXISTS(SELECT 1 FROM remessas rr JOIN kit_cycles k ON k.remessa_id=rr.id AND k.status<>'cancelada' WHERE rr.numero=m.remessa)),0),'smalldata_maletas',(SELECT count(*) FROM legado_maletas m WHERE m.tipo='remessa' AND m.fechamento IS NULL AND NOT EXISTS(SELECT 1 FROM remessas rr JOIN kit_cycles k ON k.remessa_id=rr.id AND k.status<>'cancelada' WHERE rr.numero=m.remessa))) INTO rua;
 RETURN jsonb_build_object('periodo',jsonb_build_object('de',_de,'ate',_ate,'cde',_cde,'cate',_cate,'hoje',hoje),'vendas',k,'vendas_cmp',kc,'financeiro',fo,'financeiro_cmp',foc,'dre',dre,'dre_cmp',dre_c,'serie',coalesce(serie,'[]'::jsonb),'carteira',aging,'top_vendedoras',top,'pracas',pracas,'categorias',cats,'top_produtos',prods,'estoque_rua',rua);
END $$;
REVOKE ALL ON FUNCTION public.rel_painel(date,date,date,date,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_painel(date,date,date,date,uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.rel_ranking_vendedoras(_de date,_ate date,_cde date DEFAULT NULL,_cate date DEFAULT NULL,_praca uuid DEFAULT NULL,_rep uuid DEFAULT NULL,_criterio text DEFAULT 'vendido',_limite integer DEFAULT 50,_min_maletas integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE res jsonb; tot jsonb;
BEGIN
 PERFORM public.rel_exigir(); IF _de IS NULL OR _ate IS NULL OR _de>_ate THEN RAISE EXCEPTION 'Período inválido.'; END IF;
 IF _criterio NOT IN('vendido','sell_through','maletas','ticket','pecas','crescimento') THEN RAISE EXCEPTION 'Critério inválido.'; END IF;
 IF _cde IS NULL OR _cate IS NULL THEN _cate:=_de-1; _cde:=_cate-(_ate-_de); END IF;
 _limite:=least(greatest(coalesce(_limite,50),1),2000);
 WITH a AS(SELECT coalesce(party_id::text,chave) k,max(party_id::text)::uuid party_id,max(nome) nome,max(codigo) codigo,count(*) maletas,sum(vendido_cents) vendido,sum(enviado_cents) enviado,sum(pecas_vendidas) pecas,max(data) ultimo,max(praca_id::text)::uuid praca_id,max(rep_party_id::text)::uuid rep_id,string_agg(DISTINCT fonte,',') fontes FROM public.rel_vendas_base(_de,_ate,_praca,_rep) GROUP BY 1),
 c AS(SELECT coalesce(party_id::text,chave) k,sum(vendido_cents) vendido FROM public.rel_vendas_base(_cde,_cate,_praca,_rep) GROUP BY 1),c_rank AS(SELECT k,rank() OVER(ORDER BY vendido DESC) pos FROM c),
 m AS(SELECT a.*,c.vendido vendido_cmp,cr.pos pos_cmp,CASE WHEN a.enviado>0 THEN round(100.0*a.vendido/a.enviado,1) END st,CASE WHEN a.maletas>0 THEN a.vendido/a.maletas END ticket,CASE WHEN coalesce(c.vendido,0)>0 THEN round(100.0*(a.vendido-c.vendido)/c.vendido,1) END cresc FROM a LEFT JOIN c USING(k) LEFT JOIN c_rank cr USING(k) WHERE a.maletas>=greatest(coalesce(_min_maletas,1),1)),
 o AS(SELECT m.*,row_number() OVER(ORDER BY CASE _criterio WHEN 'vendido' THEN m.vendido::numeric WHEN 'sell_through' THEN m.st WHEN 'maletas' THEN m.maletas WHEN 'ticket' THEN m.ticket WHEN 'pecas' THEN m.pecas WHEN 'crescimento' THEN m.cresc END DESC NULLS LAST,m.vendido DESC) pos,sum(m.vendido) OVER() total_vendido FROM m),o2 AS(SELECT o.*,sum(o.vendido) OVER(ORDER BY o.pos) acumulado FROM o)
 SELECT jsonb_agg(jsonb_build_object('posicao',o.pos,'party_id',o.party_id,'nome',o.nome,'codigo',o.codigo,'praca',cp.nome,'representante',rp.display_name,'maletas',o.maletas,'enviado_cents',o.enviado,'vendido_cents',o.vendido,'sell_through',o.st,'ticket_cents',o.ticket,'pecas',o.pecas,'ultimo_acerto',o.ultimo,'fontes',o.fontes,'vendido_cmp_cents',o.vendido_cmp,'crescimento_pct',o.cresc,'posicao_cmp',o.pos_cmp,'participacao_pct',CASE WHEN o.total_vendido>0 THEN round(100.0*o.vendido/o.total_vendido,2) END,'acumulado_pct',CASE WHEN o.total_vendido>0 THEN round(100.0*o.acumulado/o.total_vendido,1) END) ORDER BY o.pos) INTO res FROM o2 o LEFT JOIN cob_pracas cp ON cp.id=o.praca_id LEFT JOIN parties rp ON rp.id=o.rep_id WHERE o.pos<=_limite;
 SELECT jsonb_build_object('vendedoras',count(*),'vendido_cents',coalesce(sum(vendido_cents),0)) INTO tot FROM(SELECT coalesce(party_id::text,chave),sum(vendido_cents) vendido_cents FROM public.rel_vendas_base(_de,_ate,_praca,_rep) GROUP BY 1) x;
 RETURN jsonb_build_object('linhas',coalesce(res,'[]'::jsonb),'total',tot,'criterio',_criterio,'periodo',jsonb_build_object('de',_de,'ate',_ate,'cde',_cde,'cate',_cate));
END $$;
REVOKE ALL ON FUNCTION public.rel_ranking_vendedoras(date,date,date,date,uuid,uuid,text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_ranking_vendedoras(date,date,date,date,uuid,uuid,text,integer,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.rel_produtos(_de date,_ate date,_praca uuid DEFAULT NULL,_rep uuid DEFAULT NULL,_categoria text DEFAULT NULL,_ordem text DEFAULT 'qtd',_limite integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE res jsonb; cats jsonb;
BEGIN
 PERFORM public.rel_exigir(); IF _de IS NULL OR _ate IS NULL OR _de>_ate THEN RAISE EXCEPTION 'Período inválido.'; END IF; _limite:=least(greatest(coalesce(_limite,50),1),1000);
 WITH i AS(SELECT * FROM public.rel_vendas_itens(_de,_ate,_praca,_rep)),p AS(SELECT chave,max(nome) nome,max(referencia) referencia,max(categoria) categoria,sum(qtd) qtd,sum(valor_cents) valor,count(DISTINCT party_id) vendedoras FROM i WHERE _categoria IS NULL OR categoria=_categoria GROUP BY chave),t AS(SELECT sum(qtd) q,sum(valor) v FROM p)
 SELECT jsonb_agg(jsonb_build_object('posicao',x.pos,'nome',x.nome,'referencia',x.referencia,'categoria',x.categoria,'qtd',x.qtd,'valor_cents',x.valor,'vendedoras',x.vendedoras,'preco_medio_cents',CASE WHEN x.qtd>0 THEN x.valor/x.qtd END,'participacao_pct',CASE WHEN(SELECT v FROM t)>0 THEN round(100.0*x.valor/(SELECT v FROM t),2) END) ORDER BY x.pos) INTO res FROM(SELECT p.*,row_number() OVER(ORDER BY CASE WHEN _ordem='valor' THEN p.valor ELSE p.qtd END DESC,p.valor DESC) pos FROM p) x WHERE x.pos<=_limite;
 SELECT jsonb_agg(jsonb_build_object('categoria',categoria,'qtd',q,'valor_cents',v,'produtos',n) ORDER BY v DESC) INTO cats FROM(SELECT categoria,sum(qtd) q,sum(valor_cents) v,count(DISTINCT chave) n FROM public.rel_vendas_itens(_de,_ate,_praca,_rep) GROUP BY 1) c;
 RETURN jsonb_build_object('linhas',coalesce(res,'[]'::jsonb),'categorias',coalesce(cats,'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.rel_produtos(date,date,uuid,uuid,text,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_produtos(date,date,uuid,uuid,text,text,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.rel_contas(_direcao text,_de date,_ate date,_situacao text DEFAULT 'aberto',_busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; res jsonb; tot jsonb; b text:=nullif(btrim(_busca),'');
BEGIN
 PERFORM public.rel_exigir(); IF _direcao NOT IN('receivable','payable') THEN RAISE EXCEPTION 'Direção inválida.'; END IF; IF _situacao NOT IN('aberto','vencido','pago','todos') THEN RAISE EXCEPTION 'Situação inválida.'; END IF;
 WITH l AS(SELECT t.numero,t.descricao,coalesce(pp.display_name,pp.legal_name) pessoa,ca.codigo conta_codigo,ca.nome conta_nome,i.vencimento,i.numero parcela,i.valor_cents,public.fin_installment_saldo(i.id) saldo,i.settlement_status,public.rel_origem_rotulo(t.sistema_origem,t.origem) origem,t.id title_id FROM financial_installments i JOIN financial_titles t ON t.id=i.title_id LEFT JOIN parties pp ON pp.id=coalesce(t.pagador_party_id,t.party_id) LEFT JOIN LATERAL(SELECT c.codigo,c.nome FROM chart_of_accounts c WHERE c.id=t.chart_account_id) ca ON true WHERE t.direction=_direcao::fin_direction AND t.status NOT IN('cancelado','rascunho') AND i.vencimento BETWEEN _de AND _ate AND NOT public.fin_pedido_consultora_aguardando(t.id) AND(b IS NULL OR public.busca_casa(t.descricao,b) OR public.busca_casa(t.numero,b) OR public.busca_casa(coalesce(pp.display_name,pp.legal_name,''),b))),
 f AS(SELECT * FROM l WHERE _situacao='todos' OR(_situacao='aberto' AND saldo>0) OR(_situacao='vencido' AND saldo>0 AND vencimento<hoje) OR(_situacao='pago' AND saldo<=0))
 SELECT(SELECT jsonb_agg(jsonb_build_object('titulo',numero,'descricao',descricao,'pessoa',pessoa,'conta',conta_codigo,'conta_nome',conta_nome,'vencimento',vencimento,'parcela',parcela,'valor_cents',valor_cents,'saldo_cents',saldo,'situacao',settlement_status,'atraso',CASE WHEN saldo>0 AND vencimento<hoje THEN hoje-vencimento ELSE 0 END,'origem',origem) ORDER BY vencimento,numero) FROM(SELECT * FROM f ORDER BY vencimento,numero LIMIT 3000) x),
 (SELECT jsonb_build_object('valor_cents',coalesce(sum(valor_cents),0),'saldo_cents',coalesce(sum(saldo) FILTER(WHERE saldo>0),0),'vencido_cents',coalesce(sum(saldo) FILTER(WHERE saldo>0 AND vencimento<hoje),0),'parcelas',count(*),'por_conta',(SELECT jsonb_agg(jsonb_build_object('conta',coalesce(cc,'Sem conta'),'saldo_cents',s) ORDER BY s DESC) FROM(SELECT coalesce(conta_codigo||' '||conta_nome,NULL) cc,sum(saldo) s FROM f WHERE saldo>0 GROUP BY 1 ORDER BY 2 DESC LIMIT 12) y),'por_semana',(SELECT jsonb_agg(jsonb_build_object('semana',w,'saldo_cents',s) ORDER BY w) FROM(SELECT date_trunc('week',vencimento)::date w,sum(saldo) s FROM f WHERE saldo>0 GROUP BY 1) z)) FROM f) INTO res,tot;
 RETURN jsonb_build_object('linhas',coalesce(res,'[]'::jsonb),'totais',tot);
END $$;
REVOKE ALL ON FUNCTION public.rel_contas(text,date,date,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_contas(text,date,date,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.rel_cobranca(_de date,_ate date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; rec jsonb; recup jsonb; prom jsonb; dup jsonb; devedores jsonb;
BEGIN
 PERFORM public.rel_exigir();
 SELECT coalesce(jsonb_agg(jsonb_build_object('origem',origem,'cents',v) ORDER BY v DESC),'[]'::jsonb) INTO rec FROM(SELECT public.rel_origem_rotulo(t.sistema_origem,t.origem) origem,sum(CASE WHEN s.is_reversal THEN -abs(al.valor_cents) ELSE al.valor_cents END) v FROM financial_allocations al JOIN financial_settlements s ON s.id=al.settlement_id JOIN financial_installments i ON i.id=al.installment_id JOIN financial_titles t ON t.id=i.title_id WHERE s.direction='receivable' AND s.data BETWEEN _de AND least(_ate,hoje) GROUP BY 1) x;
 SELECT jsonb_build_object('recebido_de_vencidos_cents',coalesce(sum(v),0),'faixas',jsonb_build_object('1-90',coalesce(sum(v) FILTER(WHERE atraso BETWEEN 1 AND 90),0),'91-365',coalesce(sum(v) FILTER(WHERE atraso BETWEEN 91 AND 365),0),'+365',coalesce(sum(v) FILTER(WHERE atraso>365),0))) INTO recup FROM(SELECT CASE WHEN s.is_reversal THEN -abs(al.valor_cents) ELSE al.valor_cents END v,_de-i.vencimento atraso FROM financial_allocations al JOIN financial_settlements s ON s.id=al.settlement_id JOIN financial_installments i ON i.id=al.installment_id JOIN financial_titles t ON t.id=i.title_id WHERE s.direction='receivable' AND s.data BETWEEN _de AND least(_ate,hoje) AND i.vencimento<_de AND t.direction='receivable') x;
 SELECT jsonb_build_object('quantidade',count(*),'prometido_cents',coalesce(sum(valor_cents),0),'por_status',(SELECT jsonb_object_agg(status,n) FROM(SELECT status,count(*) n FROM cob_promessas WHERE data_prometida BETWEEN _de AND _ate GROUP BY 1) z)) INTO prom FROM cob_promessas WHERE data_prometida BETWEEN _de AND _ate;
 SELECT coalesce(jsonb_agg(x ORDER BY(x->>'excesso_cents')::bigint DESC,(x->>'asaas_cents')::bigint DESC),'[]'::jsonb) INTO dup FROM(SELECT jsonb_build_object('party_id',a.party_id,'pessoa',coalesce(p.display_name,a.nome),'cobrancas',a.n,'asaas_cents',a.v,'divida_cloud_cents',coalesce(d.saldo,0),'excesso_cents',greatest(a.v-coalesce(d.saldo,0),0),'vencimentos',a.vencs) x FROM(SELECT coalesce(ch.party_id,cu.party_id) party_id,max(cu.name) nome,count(*) n,sum(ch.value_cents) v,string_agg(to_char(ch.due_date,'DD/MM/YY')||' '||to_char(ch.value_cents/100.0,'FM999G990D00'),' · ' ORDER BY ch.due_date) vencs FROM asaas_charges ch JOIN asaas_accounts ac ON ac.id=ch.account_id AND ac.environment='producao' LEFT JOIN asaas_customers cu ON cu.account_id=ch.account_id AND cu.external_id=ch.customer_external_id WHERE ch.external_status IN('PENDING','OVERDUE') AND ch.installment_external_id IS NULL AND ch.reconcile_status<>'ignorado' GROUP BY 1) a LEFT JOIN parties p ON p.id=a.party_id LEFT JOIN(SELECT x.party_id,sum(x.saldo_cents) saldo FROM public.cob_parcelas_abertas() x WHERE x.saldo_cents>0 GROUP BY 1) d ON d.party_id=a.party_id WHERE a.n>1 OR a.v>coalesce(d.saldo,0)+100 LIMIT 300) y;
 SELECT coalesce(jsonb_agg(jsonb_build_object('pessoa',nome,'vencido_cents',v,'maior_atraso',at,'parcelas',n) ORDER BY v DESC),'[]'::jsonb) INTO devedores FROM(SELECT coalesce(p.display_name,'—') nome,sum(x.saldo_cents) v,max(hoje-x.vencimento) at,count(*) n FROM public.cob_parcelas_abertas() x JOIN financial_titles t ON t.id=x.title_id LEFT JOIN parties p ON p.id=x.party_id WHERE x.saldo_cents>0 AND x.vencimento<hoje AND coalesce(t.sistema_origem,'')<>'maleta_perdida' GROUP BY x.party_id,p.display_name ORDER BY sum(x.saldo_cents) DESC LIMIT 50) z;
 RETURN jsonb_build_object('recebido_por_origem',rec,'recuperacao',recup,'promessas',prom,'asaas_suspeitas',dup,'maiores_devedoras',devedores);
END $$;
REVOKE ALL ON FUNCTION public.rel_cobranca(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_cobranca(date,date) TO authenticated;
CREATE OR REPLACE FUNCTION public.rel_dre_mensal(_de date,_ate date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE res jsonb;
BEGIN
 PERFORM public.rel_exigir(); IF NOT public.has_capability(auth.uid(),'finance.dre.view') THEN RAISE EXCEPTION 'Sem permissão para a DRE.' USING errcode='42501'; END IF;
 IF _de IS NULL OR _ate IS NULL OR _de>_ate OR _ate-_de>1100 THEN RAISE EXCEPTION 'Período inválido (até 3 anos).'; END IF;
 WITH meses AS(SELECT to_char(g,'YYYY-MM') mes FROM generate_series(date_trunc('month',_de)::date,_ate,interval '1 month') g),d AS(SELECT to_char(data,'YYYY-MM') mes,sum(valor_cents) FILTER(WHERE natureza='receita') receita,sum(valor_cents) FILTER(WHERE natureza='deducao') deducoes,sum(valor_cents) FILTER(WHERE natureza='custo') custos,sum(valor_cents) FILTER(WHERE natureza='despesa') despesas,sum(valor_cents) FILTER(WHERE codigo LIKE '4.3.2%') com_consultoras,sum(valor_cents) FILTER(WHERE codigo LIKE '4.3.1%') com_reps FROM public.fin_dre_base(date_trunc('month',_de)::date,_ate,'competencia',NULL,NULL) GROUP BY 1),c AS(SELECT to_char(data,'YYYY-MM') mes,sum(comissao_cents) calculada,sum(vendido_cents) FILTER(WHERE fonte='cloud') vendido_cloud FROM public.rel_vendas_base(date_trunc('month',_de)::date,_ate,NULL,NULL) WHERE fonte='cloud' GROUP BY 1)
 SELECT jsonb_agg(jsonb_build_object('mes',m.mes,'receita_cents',coalesce(d.receita,0),'deducoes_cents',coalesce(d.deducoes,0),'custos_cents',coalesce(d.custos,0),'despesas_cents',coalesce(d.despesas,0),'resultado_cents',coalesce(d.receita,0)-coalesce(d.deducoes,0)-coalesce(d.custos,0)-coalesce(d.despesas,0),'comissao_consultoras_cents',coalesce(d.com_consultoras,0),'comissao_representantes_cents',coalesce(d.com_reps,0),'comissao_pct_receita',CASE WHEN coalesce(d.receita,0)>0 THEN round(100.0*coalesce(d.com_consultoras,0)/d.receita,1) END,'comissao_calculada_acertos_cents',coalesce(c.calculada,0),'vendido_cloud_cents',coalesce(c.vendido_cloud,0),'alerta_comissao',coalesce(c.calculada,0)>0 AND coalesce(d.com_consultoras,0)=0) ORDER BY m.mes) INTO res FROM meses m LEFT JOIN d USING(mes) LEFT JOIN c USING(mes);
 RETURN coalesce(res,'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.rel_dre_mensal(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_dre_mensal(date,date) TO authenticated;
CREATE OR REPLACE FUNCTION public.rel_opcoes()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 PERFORM public.rel_exigir(); RETURN jsonb_build_object('pracas',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'nome',nome) ORDER BY nome) FROM cob_pracas WHERE ativo),'[]'::jsonb),'representantes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'nome',p.display_name) ORDER BY p.display_name) FROM parties p WHERE EXISTS(SELECT 1 FROM party_roles r WHERE r.party_id=p.id AND r.role='representante')),'[]'::jsonb),'categorias',coalesce((SELECT jsonb_agg(DISTINCT x ORDER BY x) FROM(SELECT name x FROM categories WHERE status<>'arquivado' UNION SELECT initcap(lower(btrim(categoria))) FROM legado_produtos WHERE coalesce(btrim(categoria),'')<>'') c),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.rel_opcoes() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rel_opcoes() TO authenticated;
CREATE OR REPLACE FUNCTION public.fin_cheques_conciliados_sem_marcar(_aplicar boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; res jsonb:='[]'::jsonb; n int:=0;
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_capability(auth.uid(),'finance.bank.manage') THEN RAISE EXCEPTION 'Sem permissão para movimentar cheques' USING errcode='42501'; END IF;
 FOR r IN WITH cand AS(
 SELECT c.id cheque,c.numero,c.valor_cents,i.id inst,t.numero titulo,s.data,count(*) OVER(PARTITION BY c.id) n_c,count(*) OVER(PARTITION BY i.id) n_i
 FROM fin_cheques c JOIN financial_settlements s ON s.financial_account_id=c.deposito_account_id AND s.direction='receivable' AND NOT coalesce(s.is_reversal,false) AND NOT EXISTS(SELECT 1 FROM financial_settlements x WHERE x.reversed_of=s.id) JOIN financial_allocations al ON al.settlement_id=s.id AND al.valor_cents=c.valor_cents JOIN financial_installments i ON i.id=al.installment_id JOIN financial_titles t ON t.id=i.title_id AND t.direction='receivable' AND t.status<>'cancelado'
 WHERE c.status='depositado' AND length(regexp_replace(c.numero,'\D','','g'))>=3 AND(c.installment_id IS NULL OR c.installment_id=i.id) AND t.descricao ~* ('(^|\D)0*'||ltrim(regexp_replace(c.numero,'\D','','g'),'0')||'(\D|$)') AND public.fin_installment_saldo(i.id)<=0)
 SELECT * FROM cand WHERE n_c=1 AND n_i=1
 LOOP
 n:=n+1; res:=res||jsonb_build_object('cheque_id',r.cheque,'numero',r.numero,'valor_cents',r.valor_cents,'titulo',r.titulo,'baixa_em',r.data);
 IF _aplicar THEN
 UPDATE fin_cheques SET status='compensado',installment_id=r.inst,updated_at=now() WHERE id=r.cheque;
 INSERT INTO fin_cheque_eventos(cheque_id,de,para,motivo,detalhe,created_by) VALUES(r.cheque,'depositado','compensado','Compensado: o depósito já tinha sido conciliado na baixa do título '||coalesce(r.titulo,''),jsonb_build_object('automatico',true,'retroativo',true,'sem_lancamento',true,'installment_id',r.inst,'titulo',r.titulo),auth.uid());
 INSERT INTO audit_logs(actor_id,action,entity,entity_id,payload) VALUES(auth.uid(),'cheque.compensado','fin_cheques',r.cheque::text,jsonb_build_object('retroativo',true,'titulo',r.titulo,'valor_cents',r.valor_cents,'migracao','0450'));
 END IF;
 END LOOP;
 RETURN jsonb_build_object('quantidade',n,'aplicado',_aplicar,'cheques',res);
END $$;
REVOKE ALL ON FUNCTION public.fin_cheques_conciliados_sem_marcar(boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_cheques_conciliados_sem_marcar(boolean) TO authenticated;
DO $$ DECLARE r jsonb; antes_mov bigint; antes_baixas bigint; antes_aloc bigint; BEGIN
 SELECT count(*) INTO antes_mov FROM financial_account_movements; SELECT count(*) INTO antes_baixas FROM financial_settlements; SELECT count(*) INTO antes_aloc FROM financial_allocations;
 r:=public.fin_cheques_conciliados_sem_marcar(true);
 IF antes_mov<>(SELECT count(*) FROM financial_account_movements) OR antes_baixas<>(SELECT count(*) FROM financial_settlements) OR antes_aloc<>(SELECT count(*) FROM financial_allocations) THEN RAISE EXCEPTION 'Conferência retroativa alterou movimentos, baixas ou alocações'; END IF;
 RAISE NOTICE '0450: cheques depositados já conciliados marcados como compensados: %',r->'quantidade';
END $$;