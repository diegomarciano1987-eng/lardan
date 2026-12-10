-- 0518 — Correções da auditoria de 10/12/2026 (Diego pediu revisão de tudo que entrou em 09–10/12).
--
-- 1. Desfazer a baixa de um acerto que já tem peça remarcada: antes era permitido e a peça ficava em duas maletas
--    (na nova, como remarcada, e cobrada de novo como vendida na antiga quando a equipe rebipava). Agora recusa:
--    primeiro desfaça a remarcação (ou devolva a peça da maleta nova).
-- 2. Peça remarcada ou peça extra lançada com a maleta nova já entregue pelo representante (entrega esperando a
--    consultora confirmar): criava uma "entrega" nova e a consultora não conseguia mais confirmar a maleta
--    ("Existe uma entrega mais recente para esta maleta"). Agora, havendo entrega em aberto, a peça entra na maleta
--    sem abrir outra entrega (ela já entra recebida, como antes).
-- 3. App do representante: a praça da semana também considera as maletas antigas (SmallData) com acerto na semana.
--    Sem isso, nas semanas só de maletas antigas a praça vinha vazia e tudo aparecia como "outra praça".
-- Nada aqui mexe em dinheiro ou estoque já lançado; só fecha os dois caminhos acima.

DO $patch$
DECLARE d text; n text;
BEGIN
  -- 1) pre_baixa_desfazer recusa acerto com remarcação ativa
  d := pg_get_functiondef('public.pre_baixa_desfazer(uuid,text)'::regprocedure);
  IF position('kit_remarcacoes' IN d) = 0 THEN
    n := replace(d, $a$  IF length(mot) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (mínimo 5 letras).'; END IF;$a$,
      $b$  IF length(mot) < 5 THEN RAISE EXCEPTION 'Escreva o motivo (mínimo 5 letras).'; END IF;
  -- 0518: com peça remarcada (ficou com a consultora) o acerto não pode voltar a aberto
  IF EXISTS (SELECT 1 FROM kit_remarcacoes r WHERE r.origem_cycle_id = ANY (public.pre_baixa_grupo_ciclos(_cycle)) AND r.status <> 'cancelada') THEN
    RAISE EXCEPTION 'Este acerto tem peça remarcada (ficou com a consultora). Desfaça a remarcação antes; se ela já entrou na maleta nova, devolva a peça pela maleta nova.';
  END IF;$b$);
    IF n = d THEN RAISE EXCEPTION '0518: trecho do pre_baixa_desfazer não encontrado'; END IF;
    EXECUTE n;
  END IF;

  -- 2a) remarcação não abre entrega nova quando a maleta tem entrega em aberto
  d := pg_get_functiondef('public.remarcacao_aplicar(uuid,uuid,uuid)'::regprocedure);
  IF position('0518' IN d) = 0 THEN
    n := replace(d, $a$    IF c.status NOT IN ('conferida', 'expedida') THEN$a$,
      $b$    IF c.status NOT IN ('conferida', 'expedida') -- 0518: entrega em aberto leva a peça junto
       AND NOT EXISTS (SELECT 1 FROM kit_transfers pt WHERE pt.cycle_id = _destino AND pt.status IN ('pendente', 'transito')) THEN$b$);
    IF n = d THEN RAISE EXCEPTION '0518: trecho do remarcacao_aplicar não encontrado'; END IF;
    EXECUTE n;
  END IF;

  -- 2c) maleta que recebeu peça remarcada não passa para outra consultora: a peça está com a dona antiga, não na bolsa
  d := pg_get_functiondef('public.maleta_transferir_exec(uuid,uuid,uuid,boolean,text,uuid,text)'::regprocedure);
  IF position('kit_remarcacoes' IN d) = 0 THEN
    n := replace(d, $a$  anterior := c.consultora_party_id;$a$,
      $b$  anterior := c.consultora_party_id;
  -- 0518: peça remarcada ficou com a consultora anterior (não está na bolsa); trocar a dona cobraria outra pessoa
  IF anterior IS NOT NULL AND EXISTS (SELECT 1 FROM kit_remarcacoes rm WHERE rm.destino_cycle_id = _cycle AND rm.status = 'na_maleta'
                                        AND rm.consultora_party_id = anterior) THEN
    RAISE EXCEPTION 'Esta maleta tem peça remarcada que ficou com a consultora atual (não está na bolsa). Tire a peça da maleta antes de passar para outra pessoa.';
  END IF;$b$);
    IF n = d THEN RAISE EXCEPTION '0518: trecho do maleta_transferir_exec não encontrado'; END IF;
    EXECUTE n;
  END IF;

  -- 2b) peça extra: mesma regra
  d := pg_get_functiondef('public.kit_acrescimo(uuid,jsonb)'::regprocedure);
  IF position('0518' IN d) = 0 THEN
    n := replace(d, $a$  IF c.status NOT IN ('conferida','expedida') THEN$a$,
      $b$  IF c.status NOT IN ('conferida','expedida') -- 0518: entrega em aberto leva a peça junto
     AND NOT EXISTS (SELECT 1 FROM public.kit_transfers pt WHERE pt.cycle_id = _cycle AND pt.status IN ('pendente','transito')) THEN$b$);
    IF n = d THEN RAISE EXCEPTION '0518: trecho do kit_acrescimo não encontrado'; END IF;
    EXECUTE n;
  END IF;
END $patch$;

-- 3) praça da semana: remessas Lardan + maletas antigas (SmallData) ainda na rua com acerto na semana
create or replace function public.rep_pracas_da_semana(_rep uuid, _seg date)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(distinct jsonb_build_object('id', x.id, 'nome', x.nome)), '[]'::jsonb)
    from (
      select pc.id, pc.nome
        from remessas r join cob_pracas pc on pc.id = r.praca_id
       where r.id in (select public.rep_remessas_ids(_rep))
         and r.data_acerto between _seg and _seg + 6
      union
      select pc.id, pc.nome
        from legado_remessas lr
        join legado_maletas m on m.remessa = lr.numero and m.tipo = 'remessa' and m.fechamento is null and m.fechamento_smalldata is null
        cross join lateral (select lc.party_id from legado_consultoras lc where lc.codcli = m.codcli
                            union select pl.party_id from party_codigos_legados pl where pl.sistema = 'cliente' and pl.codigo = m.codcli::text) q
        join consultant_profiles cp on cp.party_id = q.party_id and cp.representative_party_id = _rep
        join cob_pracas pc on pc.id = cp.praca_id
       where lr.vencimento between _seg and _seg + 6
         and public.legado_maleta_na_rua(m.remessa, m.codcli)
    ) x
$$;
revoke all on function public.rep_pracas_da_semana(uuid, date) from public, anon, authenticated;
