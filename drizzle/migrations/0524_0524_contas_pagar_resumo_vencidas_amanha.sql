-- 0524 (Diego, 10/12/2026) — e-mail das contas a pagar: além das que vencem hoje (topo), a lista das vencidas
-- e a das que vencem amanhã, cada uma com o seu título. Só leitura; mesma regra de saldo (fin_installment_saldo).
CREATE OR REPLACE FUNCTION public.contas_pagar_resumo(_dia date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH abertas AS (
    SELECT i.id AS installment_id, t.id AS title_id, t.numero AS titulo_numero, t.descricao, t.documento,
           i.numero AS parcela, i.total_parcelas, i.vencimento, i.valor_cents,
           public.fin_installment_saldo(i.id) AS saldo_cents,
           pa.display_name AS favorecido, cc.nome AS centro, ca.codigo || ' ' || ca.nome AS conta, pm.nome AS forma
      FROM financial_installments i
      JOIN financial_titles t ON t.id = i.title_id
      LEFT JOIN parties pa ON pa.id = t.party_id
      LEFT JOIN cost_centers cc ON cc.id = t.cost_center_id
      LEFT JOIN chart_of_accounts ca ON ca.id = t.chart_account_id
      LEFT JOIN payment_methods pm ON pm.id = t.payment_method_id
     WHERE t.direction = 'payable' AND t.status = 'ativo'
       AND i.settlement_status IN ('nao_liquidado','parcial')
       AND i.vencimento <= _dia + 1
  ), a AS (
    SELECT *, jsonb_build_object(
              'title_id', title_id, 'installment_id', installment_id, 'numero', titulo_numero, 'descricao', descricao,
              'documento', documento, 'parcela', parcela, 'total_parcelas', total_parcelas, 'valor_cents', valor_cents,
              'saldo_cents', saldo_cents, 'favorecido', favorecido, 'centro', centro, 'conta', conta, 'forma', forma,
              'vencimento', vencimento) AS item
      FROM abertas WHERE saldo_cents > 0)
  SELECT jsonb_build_object(
    'dia', _dia,
    'hoje', coalesce((SELECT jsonb_agg(item ORDER BY saldo_cents DESC, descricao) FROM a WHERE vencimento = _dia), '[]'::jsonb),
    'hoje_qtd', (SELECT count(*) FROM a WHERE vencimento = _dia),
    'hoje_cents', coalesce((SELECT sum(saldo_cents) FROM a WHERE vencimento = _dia), 0),
    'vencidas', coalesce((SELECT jsonb_agg(item ORDER BY vencimento, saldo_cents DESC) FROM (SELECT * FROM a WHERE vencimento < _dia ORDER BY vencimento, saldo_cents DESC LIMIT 40) v), '[]'::jsonb),
    'vencidas_qtd', (SELECT count(*) FROM a WHERE vencimento < _dia),
    'vencidas_cents', coalesce((SELECT sum(saldo_cents) FROM a WHERE vencimento < _dia), 0),
    'vencida_mais_antiga', (SELECT min(vencimento) FROM a WHERE vencimento < _dia),
    'amanha', coalesce((SELECT jsonb_agg(item ORDER BY saldo_cents DESC, descricao) FROM a WHERE vencimento = _dia + 1), '[]'::jsonb),
    'amanha_qtd', (SELECT count(*) FROM a WHERE vencimento = _dia + 1),
    'amanha_cents', coalesce((SELECT sum(saldo_cents) FROM a WHERE vencimento = _dia + 1), 0));
$function$;