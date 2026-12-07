-- 0476 (Diego, 07/12/2026): número da cobrança + aba "Cobrança" no financeiro da consultora.
CREATE SEQUENCE IF NOT EXISTS public.cob_numero_seq;

CREATE TABLE public.cob_numeros (
  party_id uuid PRIMARY KEY REFERENCES public.parties(id),
  numero bigint NOT NULL UNIQUE DEFAULT nextval('public.cob_numero_seq'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.cob_numeros TO service_role;
ALTER TABLE public.cob_numeros ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.cob_numeros IS 'Número fixo da cobrança por pessoa (COB-NNNNN). Somente rotinas; leitura via consultora_cobranca_ficha.';

-- quem já teve movimento de cobrança recebe o número na ordem em que entrou
INSERT INTO public.cob_numeros (party_id, created_at)
SELECT x.party_id, min(x.em)
  FROM (
    SELECT party_id, created_at AS em FROM public.cob_casos
    UNION ALL SELECT party_id, created_at FROM public.cob_interacoes
    UNION ALL SELECT party_id, created_at FROM public.cob_tarefas
    UNION ALL SELECT party_id, created_at FROM public.cob_promessas
    UNION ALL SELECT party_id, created_at FROM public.cob_simulacoes
  ) x
 GROUP BY x.party_id
 ORDER BY min(x.em), x.party_id
ON CONFLICT (party_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.cob_numero_garantir_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.cob_numeros (party_id) VALUES (NEW.party_id) ON CONFLICT (party_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cob_numero_garantir_trg() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER zz_cob_numero AFTER INSERT ON public.cob_casos FOR EACH ROW EXECUTE FUNCTION public.cob_numero_garantir_trg();
CREATE TRIGGER zz_cob_numero AFTER INSERT ON public.cob_interacoes FOR EACH ROW EXECUTE FUNCTION public.cob_numero_garantir_trg();
CREATE TRIGGER zz_cob_numero AFTER INSERT ON public.cob_tarefas FOR EACH ROW EXECUTE FUNCTION public.cob_numero_garantir_trg();
CREATE TRIGGER zz_cob_numero AFTER INSERT ON public.cob_promessas FOR EACH ROW EXECUTE FUNCTION public.cob_numero_garantir_trg();
CREATE TRIGGER zz_cob_numero AFTER INSERT ON public.cob_simulacoes FOR EACH ROW EXECUTE FUNCTION public.cob_numero_garantir_trg();

CREATE OR REPLACE FUNCTION public.consultora_cobranca_ficha(_party uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ps uuid[]; n bigint; r jsonb; pode_cob boolean;
BEGIN
  pode_cob := public.cob_pode_ler(auth.uid());
  IF NOT (pode_cob OR public.has_capability(auth.uid(), 'registry.finance.view')) THEN
    RAISE EXCEPTION 'Sem acesso ao financeiro desta pessoa.' USING errcode = '42501';
  END IF;
  ps := coalesce(public.party_e_unificadas(_party), ARRAY[]::uuid[]) || _party;
  SELECT min(c.numero) INTO n FROM cob_numeros c WHERE c.party_id = ANY (ps);
  SELECT jsonb_build_object(
    'numero', n,
    'codigo', CASE WHEN n IS NULL THEN NULL ELSE 'COB-' || lpad(n::text, 5, '0') END,
    'pode_abrir', pode_cob,
    'caso', (SELECT jsonb_build_object('etapa', c.etapa, 'responsavel', pr.full_name, 'pausa_ate', c.pausa_ate, 'pausa_motivo', c.pausa_motivo,
                      'suspensa', c.suspensa, 'suspensa_motivo', c.suspensa_motivo, 'desde', c.created_at, 'atualizado_em', c.updated_at)
               FROM cob_casos c LEFT JOIN profiles pr ON pr.id = c.responsavel_id WHERE c.party_id = _party),
    'judicial', EXISTS (SELECT 1 FROM cob_judicial j WHERE j.party_id = ANY (ps)),
    'interacoes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'tipo', x.tipo, 'resultado', x.resultado, 'observacao', x.observacao,
                      'autor', pr.full_name, 'created_at', x.created_at) ORDER BY x.created_at DESC)
               FROM cob_interacoes x LEFT JOIN profiles pr ON pr.id = x.autor_id WHERE x.party_id = ANY (ps)), '[]'::jsonb),
    'tarefas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'titulo', x.titulo, 'vence_em', x.vence_em, 'status', x.status,
                      'origem', x.origem, 'motivo_fim', x.motivo_fim) ORDER BY (x.status = 'aberta') DESC, x.vence_em DESC)
               FROM cob_tarefas x WHERE x.party_id = ANY (ps)), '[]'::jsonb),
    'promessas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'valor_cents', x.valor_cents, 'data_prometida', x.data_prometida,
                      'status', x.status, 'observacao', x.observacao, 'cancel_motivo', x.cancel_motivo, 'created_at', x.created_at) ORDER BY x.created_at DESC)
               FROM cob_promessas x WHERE x.party_id = ANY (ps)), '[]'::jsonb),
    'acordos', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'status', x.status, 'origem', x.origem, 'total_cents', x.total_cents,
                      'parcelas', x.parcelas, 'entrada_cents', x.entrada_cents, 'created_at', x.created_at, 'motivo', x.excluida_motivo) ORDER BY x.created_at DESC)
               FROM cob_simulacoes x WHERE x.party_id = ANY (ps)), '[]'::jsonb),
    'titulos_cancelados', coalesce((SELECT jsonb_agg(jsonb_build_object('title_id', t.id, 'numero', t.numero, 'descricao', t.descricao,
                      'valor_cents', t.valor_cents, 'origem', t.sistema_origem,
                      'vencimento', (SELECT min(i.vencimento) FROM financial_installments i WHERE i.title_id = t.id),
                      'cancelado_em', ev.created_at, 'motivo', ev.motivo) ORDER BY ev.created_at DESC NULLS LAST)
               FROM financial_titles t
               LEFT JOIN LATERAL (SELECT e.created_at, e.motivo FROM financial_title_events e
                                   WHERE e.title_id = t.id AND e.evento = 'cancelado' ORDER BY e.created_at DESC LIMIT 1) ev ON true
              WHERE coalesce(t.pagador_party_id, t.party_id) = ANY (ps) AND t.direction = 'receivable' AND t.status = 'cancelado'), '[]'::jsonb),
    'asaas_apagadas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'external_id', c.external_id, 'valor_cents', c.value_cents,
                      'vencimento', c.due_date, 'apagada_em', c.updated_at,
                      'title_id', coalesce(c.title_id, fi.title_id),
                      'titulo', (SELECT t.numero FROM financial_titles t WHERE t.id = coalesce(c.title_id, fi.title_id))) ORDER BY c.updated_at DESC)
               FROM asaas_charges c
               JOIN asaas_accounts ac ON ac.id = c.account_id AND ac.environment = 'producao'
               LEFT JOIN financial_installments fi ON fi.id = c.installment_id
              WHERE c.party_id = ANY (ps) AND c.external_status = 'DELETED'), '[]'::jsonb)
  ) INTO r;
  RETURN r || jsonb_build_object('tem', n IS NOT NULL OR (r->'caso') <> 'null'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.consultora_cobranca_ficha(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultora_cobranca_ficha(uuid) TO authenticated, service_role;