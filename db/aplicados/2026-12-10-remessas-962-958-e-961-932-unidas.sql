-- Diego, 10/12/2026: remessa 962 unida na 958 (Ventania, Daniel, acerto 01/02/2027) e 961 na 932 (Arapongas - Apucarana, Guilherme, acerto 11/01/2027).
-- Lotes: 962→958 a6ca474e-bbbc-439d-ab0f-5d572c71487e · 961→932 03b8f1c0-2599-4d8d-95ce-a354df8098e9
-- Desfazer: SELECT public.remessas_unir_desfazer('<lote>', '<motivo>');
SELECT public.remessas_unir((SELECT id FROM public.remessas WHERE numero = 962), (SELECT id FROM public.remessas WHERE numero = 958),
  'Diego 10/12/2026: juntar a remessa 962 dentro da 958 (Ventania, Daniel, acerto 01/02/2027)');
SELECT public.remessas_unir((SELECT id FROM public.remessas WHERE numero = 961), (SELECT id FROM public.remessas WHERE numero = 932),
  'Diego 10/12/2026: juntar a remessa 961 dentro da 932 (Arapongas - Apucarana, Guilherme, acerto 11/01/2027)');
