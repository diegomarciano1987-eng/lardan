-- Diego, 03/12/2026: remessas 934 e 935 (Ponta Grossa, Marcelo, acerto 18/01/2027) unidas na 935.
-- Lote e533eb8a-abeb-4ac2-9738-ad6b16684581 — desfazer: SELECT public.remessas_unir_desfazer('<lote>', '<motivo>');
SELECT public.remessas_unir(
  (SELECT id FROM public.remessas WHERE numero = 934),
  (SELECT id FROM public.remessas WHERE numero = 935),
  'Diego 03/12/2026: 934 e 935 são Ponta Grossa e serão cobradas juntas pelo Marcelo');
