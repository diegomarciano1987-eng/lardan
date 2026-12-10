-- Diego, 10/12/2026: "Marca como ativo tudo" — colaboradoras que estavam como inativo/em análise voltam a ativo.
-- Aplicado em produção em 10/12/2026. Viviane (código 1005) ganhou o papel de colaboradora para aparecer na lista.
WITH alvo AS (
  SELECT p.id, p.status AS antes FROM public.parties p
   WHERE p.status::text IN ('inativo','em_analise')
     AND (EXISTS (SELECT 1 FROM public.party_roles r WHERE r.party_id = p.id AND r.role = 'colaborador')
          OR EXISTS (SELECT 1 FROM public.colab_acessos c WHERE c.party_id = p.id))
), papel AS (
  INSERT INTO public.party_roles (party_id, role)
  SELECT c.party_id, 'colaborador'::public.party_role_kind FROM public.colab_acessos c
   WHERE NOT EXISTS (SELECT 1 FROM public.party_roles r WHERE r.party_id = c.party_id AND r.role = 'colaborador')
  RETURNING party_id
), muda AS (
  UPDATE public.parties p SET status = 'ativo', is_active = true, updated_at = now()
    FROM alvo a WHERE p.id = a.id
  RETURNING p.id
)
INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, payload)
SELECT NULL, 'colaborador.ativadas_em_lote', 'parties', 'colaboradoras',
       jsonb_build_object('pedido', 'Diego, 10/12/2026: marcar todas as colaboradoras como ativas',
                          'cadastros', (SELECT jsonb_agg(jsonb_build_object('id', id, 'antes', antes)) FROM alvo),
                          'papel_incluido', (SELECT coalesce(jsonb_agg(party_id), '[]'::jsonb) FROM papel),
                          'alterados', (SELECT count(*) FROM muda));
