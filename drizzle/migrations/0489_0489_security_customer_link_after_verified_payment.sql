CREATE OR REPLACE TRIGGER zz_cliente_rede_pagamento
AFTER INSERT OR UPDATE OF pay_party_id, client_id, payment_status ON public.sales_orders
FOR EACH ROW EXECUTE FUNCTION public.cliente_rede_trg();