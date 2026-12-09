-- 0480 — vitrine: CPF de cliente já cadastrada só é reaproveitado quando o telefone também confere
DO $mig$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.vitrine_comprar(text,jsonb,jsonb,text,text)'::regprocedure);
  n := regexp_replace(d, '(como no documento\.'';\s*END IF;)', $a$\1
    -- 0480: cadastro com histórico exige o mesmo telefone (cadastro ou compra anterior); cadastro-casca da própria vitrine segue livre
    IF (EXISTS (SELECT 1 FROM contact_points cp WHERE cp.party_id = party)
        OR EXISTS (SELECT 1 FROM financial_titles ft WHERE ft.party_id = party AND coalesce(ft.id_externo, '') NOT LIKE 'pedido:%'))
       AND NOT EXISTS (SELECT 1 FROM contact_points cp WHERE cp.party_id = party AND cp.kind::text IN ('whatsapp', 'telefone')
                        AND length(regexp_replace(coalesce(cp.value, ''), '[^0-9]', '', 'g')) >= 8
                        AND right(regexp_replace(coalesce(cp.value, ''), '[^0-9]', '', 'g'), 8) = right(v_fone, 8))
       AND NOT EXISTS (SELECT 1 FROM sales_orders so WHERE so.pay_party_id = party
                        AND right(regexp_replace(coalesce(so.customer_phone, ''), '[^0-9]', '', 'g'), 8) = right(v_fone, 8)) THEN
      RAISE EXCEPTION 'Este CPF já tem cadastro com outro telefone. Use o WhatsApp do seu cadastro ou fale com a consultora pelo WhatsApp.';
    END IF;$a$);
  IF n = d THEN RAISE EXCEPTION '0480: trecho da vitrine não encontrado'; END IF;
  EXECUTE n;
END $mig$;