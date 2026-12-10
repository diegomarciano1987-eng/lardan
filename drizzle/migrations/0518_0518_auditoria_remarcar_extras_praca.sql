-- 0518 — Correções da auditoria de 10/12/2026 (Diego pediu revisão de tudo que entrou em 09–10/12).
--
-- 1. Desfazer a baixa de um acerto que já tem peça remarcada: antes era permitido e a peça ficava em duas maletas
--    (na nova, como remarcada, e cobrada de novo como vendida na antiga quando a equipe rebipava). Agora recusa:
--    primeiro desfaça a remarcação (ou devolva a peça da maleta nova).
-- 2. Peça remarcada ou peça extra lançada com a maleta nova já entregue pelo representante (entrega esperando a
--    consultora confirmar): criava uma "entrega" nova e a consultora não conseguia mais confirmar a maleta
--    ("Existe uma entrega mais recente para esta maleta"). Agora, havendo entrega em aberto, a peça entra na maleta
--    sem abrir outra entrega (ela já entra recebida, como antes).
-- 3. App do representante: a lista de acertos da semana mostra só maletas do Lardan Cloud (remessas e maletas feitas
--    no sistema novo). As maletas antigas do sistema anterior apareciam com acertos de outubro/novembro já passados.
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

-- 3) Acertos da semana: só maletas do Lardan Cloud (Daniel, 10/12). As maletas antigas do sistema anterior (SmallData)
--    não entram mais na lista nem na contagem; a praça da semana continua sendo a das remessas do Lardan Cloud.
create or replace function public.rep_semana(_rep uuid, _inicio date default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  seg date := public.rep_semana_seg(coalesce(_inicio, hoje));
  dom date;
  pracas jsonb; praca_ids uuid[]; itens jsonb; semanas jsonb; meta record; ind jsonb;
begin
  if not public.rep_portal_pode(_rep) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  dom := seg + 6;
  pracas := public.rep_pracas_da_semana(_rep, seg);
  select coalesce(array_agg((x->>'id')::uuid), '{}') into praca_ids from jsonb_array_elements(pracas) x;

  with base as (
    -- maletas Lardan da carteira (as mesmas de rep_maletas_carteira) + as que fecharam na semana
    select c.id as cycle_id, 'lardan'::text as fonte, c.consultora_party_id as party_id, p.display_name as consultora, p.code as codigo,
           k.code as maleta, r.numero as remessa, coalesce(r.praca_id, cp.praca_id) as praca_id,
           public.kit_data_acerto(c) as acerto,
           (select coalesce(sum(b.qty_accepted), 0) from kit_balances b where b.cycle_id = c.id) as pecas,
           c.reference_total_cents as valor_cents, c.status::text as status_maleta,
           pb.id as pb_id, pb.grupo_id,
           (coalesce(pb.fechada_em, pb.conferida_em, pb.encerrada_em) at time zone 'America/Sao_Paulo')::date as feito_dia,
           case when pb.id is not null and coalesce(pb.fechada_em, pb.conferida_em, pb.encerrada_em) is not null then public.rep_acerto_valores(pb) end as valores,
           i.info_acerto
      from kit_cycles c
      join consultant_profiles cp on cp.party_id = c.consultora_party_id and cp.representative_party_id = _rep
      join kits k on k.id = c.kit_id join parties p on p.id = c.consultora_party_id
      left join remessas r on r.id = c.remessa_id
      left join kit_pre_baixas pb on pb.cycle_id = c.id and pb.status <> 'cancelada'
      left join remessa_informacoes i on i.remessa_id = c.remessa_id and i.consultora_party_id = c.consultora_party_id
     where c.status in ('recebida','operacao','acerto','encerrada')
  ), sel as (
    select b.*,
           (b.feito_dia is not null) as feito,
           (b.feito_dia is null and b.acerto < seg) as atrasado,
           (b.feito_dia is null and b.acerto < seg and not (b.praca_id = any(praca_ids))) as outra_praca
      from base b
     where (b.feito_dia between seg and dom)
        or (b.feito_dia is null and b.status_maleta <> 'encerrada' and b.acerto is not null and b.acerto <= dom)
  ), todos as (
    select s.cycle_id, s.fonte, s.party_id, s.consultora, s.codigo, s.maleta, s.remessa, s.praca_id, s.acerto, s.pecas, s.valor_cents,
           s.feito, s.feito_dia, s.atrasado, s.outra_praca, s.valores, s.info_acerto, s.grupo_id
      from sel s
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'cycle_id', t.cycle_id, 'fonte', t.fonte, 'party_id', t.party_id, 'consultora', t.consultora, 'codigo', t.codigo,
      'maleta', t.maleta, 'remessa', t.remessa, 'praca', (select nome from cob_pracas where id = t.praca_id),
      'acerto', t.acerto, 'dias', t.acerto - hoje, 'atrasado', t.atrasado, 'outra_praca', t.outra_praca,
      'pecas', t.pecas, 'valor_cents', t.valor_cents, 'feito', t.feito, 'feito_dia', t.feito_dia,
      'vendido_cents', (t.valores->>'bruto_cents')::bigint, 'recebido_cents', (t.valores->>'recebido_cents')::bigint,
      'endereco', public.rep_endereco_txt(t.party_id), 'telefone', public.rep_telefone(t.party_id),
      'saldo_devedor_cents', public.kit_debito_vencido(t.party_id),
      'info_acerto', t.info_acerto,
      'nova', (select jsonb_build_object('cycle_id', n.id, 'maleta', nk.code, 'remessa', nr.numero, 'status', n.status::text,
                  'pecas', n.quantity_total, 'valor_cents', n.reference_total_cents,
                  'com_rep', (n.custodian_party_id = _rep and n.status::text = 'transito'),
                  'entregue', (n.status::text in ('recebida','operacao','acerto','encerrada')
                               or exists (select 1 from kit_transfers tt where tt.cycle_id = n.id and tt.to_party_id = n.consultora_party_id and tt.status::text in ('transito','entregue'))),
                  'promissoria_assinada', (exists (select 1 from assinaturas_digitais d where d.cycle_id = n.id and d.party_id = n.consultora_party_id
                                                    and d.tipo = 'promissoria' and d.status = 'assinado' and d.invalidada_em is null)
                                           or exists (select 1 from promissorias_papel pp where pp.cycle_id = n.id and pp.party_id = n.consultora_party_id and pp.cancelada_em is null)))
                 from kit_cycles n join kits nk on nk.id = n.kit_id left join remessas nr on nr.id = n.remessa_id
                where n.consultora_party_id = t.party_id and (t.cycle_id is null or n.id <> t.cycle_id)
                  and n.status::text in ('conferida','expedida','transito','recebida','operacao')
                  and (t.cycle_id is null or n.created_at > (select kc.created_at from kit_cycles kc where kc.id = t.cycle_id))
                order by n.created_at desc limit 1)
    ) order by t.feito, t.outra_praca, t.acerto nulls last, t.consultora), '[]'::jsonb)
    into itens from todos t;

  select * into meta from rep_metas where rep_party_id = _rep;

  select jsonb_build_object(
      'vendido_cents', coalesce(sum((x->>'vendido_cents')::bigint) filter (where (x->>'feito')::boolean), 0),
      'recebido_cents', coalesce(sum((x->>'recebido_cents')::bigint) filter (where (x->>'feito')::boolean), 0),
      'feitos', count(*) filter (where (x->>'feito')::boolean),
      'total', count(*) filter (where (x->>'feito')::boolean or not (x->>'outra_praca')::boolean),
      'faltam', count(*) filter (where not (x->>'feito')::boolean and not (x->>'outra_praca')::boolean),
      'atrasados', count(*) filter (where not (x->>'feito')::boolean and (x->>'atrasado')::boolean and not (x->>'outra_praca')::boolean),
      'faltam_valor_cents', coalesce(sum((x->>'valor_cents')::bigint) filter (where not (x->>'feito')::boolean and not (x->>'outra_praca')::boolean), 0),
      'outras_pracas', count(*) filter (where (x->>'outra_praca')::boolean))
    into ind from jsonb_array_elements(itens) x;

  -- chips de semana: 4 para trás e 4 para frente, com a praça de cada uma (só semanas com remessa)
  select coalesce(jsonb_agg(jsonb_build_object('inicio', s, 'fim', s + 6, 'atual', s = public.rep_semana_seg(hoje),
           'pracas', public.rep_pracas_da_semana(_rep, s)) order by s), '[]'::jsonb)
    into semanas
    from generate_series(public.rep_semana_seg(hoje) - 28, public.rep_semana_seg(hoje) + 28, interval '7 days') g(t)
    cross join lateral (select g.t::date as s) z
   where jsonb_array_length(public.rep_pracas_da_semana(_rep, z.s)) > 0 or z.s = public.rep_semana_seg(hoje) or z.s = seg;

  return jsonb_build_object('inicio', seg, 'fim', dom, 'hoje', hoje, 'atual', seg = public.rep_semana_seg(hoje),
    'pracas', pracas, 'semanas', semanas,
    'meta', case when meta.rep_party_id is null then null else jsonb_build_object('vendido_cents', meta.meta_vendido_cents, 'acertos', meta.meta_acertos) end,
    'indicadores', ind, 'itens', itens);
end $$;
revoke all on function public.rep_semana(uuid, date) from public, anon;
grant execute on function public.rep_semana(uuid, date) to authenticated;

-- 4) Cartão passado na maquininha no acerto (0507) e ainda não conciliado com a Rede não é dívida em aberto para a
--    cobrança (Diego, 10/12: opção 1). A parcela continua aberta por dentro (o financeiro concilia normalmente); só a
--    cobrança, o saldo devedor e a régua deixam de contar o que está reservado no cartão. Cartão retirado volta a contar.
create or replace function public.acerto_cartao_reservado(_inst uuid)
returns bigint language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(valor_cents - conciliado_cents), 0)::bigint from public.acerto_cartoes where installment_id = _inst and status = 'a_conciliar';
$$;

create or replace function public.cob_parcelas_abertas()
 returns table(installment_id uuid, title_id uuid, party_id uuid, numero text, vencimento date, saldo_cents bigint, valor_cents bigint)
 language sql stable security definer set search_path to 'public'
as $function$
  select i.id, t.id, coalesce(t.pagador_party_id,t.party_id), t.numero, i.vencimento, (s.saldo_cents - coalesce(k.reservado, 0))::bigint, i.valor_cents
  from financial_installments i join financial_titles t on t.id=i.title_id
  join fin_installment_saldos s on s.installment_id = i.id
  left join (select ac.installment_id, sum(ac.valor_cents - ac.conciliado_cents)::bigint as reservado
               from acerto_cartoes ac where ac.status = 'a_conciliar' group by 1) k on k.installment_id = i.id
  where t.direction='receivable' and t.status not in ('cancelado','rascunho')
    and i.settlement_status in ('nao_liquidado','parcial') and coalesce(t.pagador_party_id,t.party_id) is not null
    and (k.reservado is null or s.saldo_cents - k.reservado > 0)
$function$;

create or replace function public.rep_portal_abertos(_rep uuid)
 returns table(installment_id uuid, party_id uuid, vencimento date, saldo_cents bigint, numero text)
 language sql stable security definer set search_path to 'public'
as $function$
  select x.id, x.party_id, x.vencimento, x.saldo, x.numero from (
    select i.id, t.party_id, i.vencimento, public.fin_installment_saldo(i.id) - public.acerto_cartao_reservado(i.id) as saldo, t.numero
      from public.consultant_profiles c
      join public.financial_titles t on t.party_id=c.party_id and t.direction='receivable' and t.status='ativo'
      join public.financial_installments i on i.title_id=t.id
     where c.representative_party_id=_rep and public.fin_installment_saldo(i.id) > 0) x
   where x.saldo > 0
$function$;

create or replace function public.kit_debito_vencido(_party uuid)
 returns bigint language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(sum(greatest(public.fin_installment_saldo(i.id) - public.acerto_cartao_reservado(i.id), 0)), 0)::bigint
    from financial_installments i join financial_titles t on t.id = i.title_id
   where t.direction = 'receivable' and t.status in ('ativo','aprovado')
     and coalesce(t.pagador_party_id, t.party_id) = _party
     and i.vencimento < (now() at time zone 'America/Sao_Paulo')::date
     and public.fin_installment_saldo(i.id) > 0
$function$;
