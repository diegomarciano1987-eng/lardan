-- Diego, 08/12/2026 (0477) — executado pelo assistente a pedido do Diego; ações com usuário ficam em nome do Master dele.
-- 1) Remessa 958 (Ventania) nasceu sem representante: ligada ao Daniel de Freitas Maciel (29 maletas conferidas; 1 já entregue ficou como estava).
SELECT public.remessa_representante_definir(
  (SELECT id FROM public.remessas WHERE numero = 958), 'cb395a2e-8c08-4123-89d6-7dcb838ea373'::uuid,
  'Diego 08/12/2026: remessa 958 (Ventania) foi criada sem o representante da praça; Daniel de Freitas Maciel atende essas consultoras');
-- 2) As 29 saíram para o Daniel pela rotina oficial (ele confirma o recebimento no app e entrega em mãos).
--    SELECT public.remessa_expedir_representante((SELECT id FROM public.remessas WHERE numero = 958));  -- 29 maletas
-- 3) Remessa 957 (Marcelo): MAL-00966, MAL-01008, MAL-01026 e MAL-01028 tinham "liberação direta" de 04/12 sem aceite;
--    voltaram para a custódia dele pela rotina oficial, com motivo.
--    SELECT public.kit_devolver_custodia_representante('<ciclo>', 'Diego 08/12/2026: entrega direta marcada por engano em 04/12; ...');
