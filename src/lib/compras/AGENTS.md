# Purchases (notas recebidas + pedido de compra)

- A "ciência" SEFAZ refuses after 10 days (status_sefaz 596 inside an HTTP 200 from Focus) is stored as fora_do_prazo and never resent; the screen asks for the supplier XML (Enviar XML). Why: the full XML will never arrive by itself for those notes.
- Supplier options for the order come from compras_fornecedores (stock.view). Why: suppliers has no direct client read, so a table select returns 403 and the field shows empty.
