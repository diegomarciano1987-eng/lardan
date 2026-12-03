-- 0462 — Ajuste da 0461 (pacote 0455): notas do SmallData no formato real do histórico.
-- legado_notas guarda o movimento em "tipo" (R/D/V/P) e a situação no feminino ('autorizada', 'cancelada');
-- "operacao" lá é só entrada/saida. A 0461 lia operacao = 'venda' e status = 'autorizado', então no banco real
-- nenhuma venda do SmallData achava a sua nota e toda nota do SmallData caía em "com erro ou rejeição".
-- Só leitura: nenhuma linha é alterada. Mesma tradução do cockpit (0162/0202).
DO $patch$
DECLARE def text; novo text;
  sit text := $s$CASE n.situacao WHEN 'autorizada' THEN 'autorizado' WHEN 'cancelada' THEN 'cancelado' ELSE coalesce(n.situacao, 'autorizado') END$s$;
  a1 text := $a$n.kit = m.kit AND n.operacao = 'venda')::bigint$a$;
  a2 text := $a$n.kit = m.kit AND n.operacao = 'venda' ORDER BY n.emitida_em DESC LIMIT 1$a$;
  a3 text := $a$'status', coalesce(n.situacao, 'autorizado')$a$;
  b1 text := $a$coalesce(n.operacao, n.tipo), n.numero::text$a$;
  b2 text := $a$coalesce(n.situacao, 'autorizado'), 'producao'::text$a$;
BEGIN
  -- Vendas: nota de venda do SmallData = tipo 'V'; o valor fiscal soma só as autorizadas
  def := pg_get_functiondef('public.vendas_lista(date, date, integer, text, text, text)'::regprocedure);
  IF position($x$n.tipo = 'V'$x$ IN def) = 0 THEN
    IF position(a1 IN def) = 0 OR position(a2 IN def) = 0 OR position(a3 IN def) = 0 THEN
      RAISE EXCEPTION '0462: âncora de vendas_lista não encontrada.';
    END IF;
    novo := replace(def, a1, $n$n.kit = m.kit AND n.tipo = 'V' AND n.situacao = 'autorizada')::bigint$n$);
    novo := replace(novo, a2, $n$n.kit = m.kit AND n.tipo = 'V' ORDER BY (n.situacao = 'autorizada') DESC, n.emitida_em DESC LIMIT 1$n$);
    novo := replace(novo, a3, $n$'status', $n$ || sit);
    EXECUTE novo;
  END IF;

  -- Contabilidade: movimento pelo tipo (ou pelo CFOP quando o tipo falta) e situação traduzida
  def := pg_get_functiondef('public.contab_notas(date, date, text, text, text)'::regprocedure);
  IF position($x$WHEN 'R' THEN 'remessa'$x$ IN def) = 0 THEN
    IF position(b1 IN def) = 0 OR position(b2 IN def) = 0 THEN
      RAISE EXCEPTION '0462: âncora de contab_notas não encontrada.';
    END IF;
    novo := replace(def, b1, $n$CASE n.tipo WHEN 'R' THEN 'remessa' WHEN 'D' THEN 'devolucao' WHEN 'V' THEN 'venda' WHEN 'P' THEN 'perda'
             ELSE CASE WHEN n.cfop IN ('5917', '6917') THEN 'remessa' WHEN n.cfop IN ('1918', '2918') THEN 'devolucao'
                       WHEN n.cfop IN ('5114', '6114') THEN 'venda' WHEN n.cfop IN ('5927', '6949') THEN 'perda'
                       ELSE coalesce(n.operacao, 'outra') END END, n.numero::text$n$);
    novo := replace(novo, b2, sit || $n$, 'producao'::text$n$);
    EXECUTE novo;
  END IF;
END $patch$;