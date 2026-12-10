-- 0513 — App do representante por semana (projeto do Daniel, 07/12/2026; decisões do Diego em 10/12/2026).
--
-- Só leitura dos motores oficiais (acerto, pré-baixa, títulos, maletas) + três cadastros novos:
--   * rep_metas ............... meta semanal de vendido e de acertos por representante (gestão define);
--   * rep_gastos_viagem ....... gastos de viagem lançados na remessa (com comprovante), nada é apagado;
--   * rep_app_comissao_faixas . faixas da comissão do representante pelo % recebido (fórmula do documento);
--   * rep_semana_pagamentos ... "pago" do acerto semanal do representante com a empresa (financeiro marca).
-- A praça da semana é automática: a praça das remessas com data de acerto naquela semana.
-- Comissão do representante (fórmula do Daniel): líquido = bruto − comissão da consultora;
-- recebido = o que entrou até o fim do dia do acerto (app + adiantamento + baixas do título do acerto);
-- faixa pelo % recebido ÷ líquido; comissão = taxa × recebido. O que a cobrança recupera depois não conta.
-- Nada aqui mexe em dinheiro, estoque ou título.

-- ───────────────────────────── cadastros ─────────────────────────────
create table if not exists public.rep_metas (
  rep_party_id uuid primary key references public.parties(id),
  meta_vendido_cents bigint check (meta_vendido_cents is null or meta_vendido_cents >= 0),
  meta_acertos integer check (meta_acertos is null or meta_acertos >= 0),
  atualizado_por uuid,
  atualizado_em timestamptz not null default now()
);
alter table public.rep_metas enable row level security;
revoke all on public.rep_metas from anon, authenticated;
grant all on public.rep_metas to service_role;

create table if not exists public.rep_app_comissao_faixas (
  id uuid primary key default gen_random_uuid(),
  min_pct numeric not null check (min_pct >= 0),
  max_pct numeric check (max_pct is null or max_pct > min_pct),
  taxa numeric check (taxa is null or (taxa >= 0 and taxa <= 1)),
  nome text not null,
  atualizado_por uuid,
  atualizado_em timestamptz not null default now()
);
alter table public.rep_app_comissao_faixas enable row level security;
revoke all on public.rep_app_comissao_faixas from anon, authenticated;
grant all on public.rep_app_comissao_faixas to service_role;
-- Faixas já decididas pelo Daniel: 15% a partir de 98% (Excelente) e 10% até 85% (Crítico).
-- Entre 85% e 98% ainda está em aberto: taxa nula = "faixa a definir" (a tela avisa, não inventa número).
insert into public.rep_app_comissao_faixas (min_pct, max_pct, taxa, nome)
select * from (values (0::numeric, 0.85::numeric, 0.10::numeric, 'Crítico'),
                      (0.85, 0.98, null::numeric, 'A definir'),
                      (0.98, null::numeric, 0.15, 'Excelente')) v(a, b, c, d)
 where not exists (select 1 from public.rep_app_comissao_faixas);

create table if not exists public.rep_gastos_viagem (
  id uuid primary key default gen_random_uuid(),
  rep_party_id uuid not null references public.parties(id),
  remessa_id uuid not null references public.remessas(id),
  data date not null,
  valor_cents bigint not null check (valor_cents > 0),
  descricao text not null check (length(btrim(descricao)) between 2 and 200),
  comprovante_path text,
  chave text not null,
  criado_por uuid,
  criado_em timestamptz not null default now(),
  excluido_em timestamptz,
  excluido_por uuid,
  excluido_motivo text,
  unique (rep_party_id, chave)
);
create index if not exists rep_gastos_viagem_remessa_idx on public.rep_gastos_viagem (remessa_id) where excluido_em is null;
create index if not exists rep_gastos_viagem_rep_data_idx on public.rep_gastos_viagem (rep_party_id, data) where excluido_em is null;
alter table public.rep_gastos_viagem enable row level security;
revoke all on public.rep_gastos_viagem from anon, authenticated;
grant all on public.rep_gastos_viagem to service_role;

create table if not exists public.rep_semana_pagamentos (
  rep_party_id uuid not null references public.parties(id),
  semana_inicio date not null check (extract(isodow from semana_inicio) = 1),
  valor_cents bigint not null check (valor_cents >= 0),
  observacao text,
  pago_por uuid,
  pago_em timestamptz not null default now(),
  desfeito_em timestamptz,
  desfeito_por uuid,
  desfeito_motivo text,
  id uuid primary key default gen_random_uuid()
);
create unique index if not exists rep_semana_pagamentos_ativo on public.rep_semana_pagamentos (rep_party_id, semana_inicio) where desfeito_em is null;
alter table public.rep_semana_pagamentos enable row level security;
revoke all on public.rep_semana_pagamentos from anon, authenticated;
grant all on public.rep_semana_pagamentos to service_role;

-- ───────────────────────────── apoio ─────────────────────────────
create or replace function public.rep_semana_seg(_d date)
returns date language sql immutable as $$ select (_d - ((extract(isodow from _d)::int) - 1))::date $$;
grant execute on function public.rep_semana_seg(date) to authenticated, service_role;

-- gestão do app do representante: master e diretoria
create or replace function public.rep_app_gestao()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and public.has_any_role(auth.uid(), array['master','diretoria']::public.app_role[])
$$;
revoke all on function public.rep_app_gestao() from public, anon;
grant execute on function public.rep_app_gestao() to authenticated;

create or replace function public.rep_app_taxa(_pct numeric)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce((select jsonb_build_object('taxa', f.taxa, 'faixa', f.nome)
                     from rep_app_comissao_faixas f
                    where _pct is not null and _pct >= f.min_pct and (f.max_pct is null or _pct < f.max_pct)
                    order by f.min_pct desc limit 1),
                  jsonb_build_object('taxa', null, 'faixa', null))
$$;
revoke all on function public.rep_app_taxa(numeric) from public, anon;
grant execute on function public.rep_app_taxa(numeric) to authenticated;

-- Um acerto fechado: bruto, líquido (bruto − comissão da consultora) e o que entrou até o fim do dia do acerto.
create or replace function public.rep_acerto_valores(_pb public.kit_pre_baixas)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with v as (
    select coalesce(_pb.vendido_final_cents, _pb.total_vendido_cents, 0)::bigint as bruto,
           coalesce(_pb.valor_final_cents, _pb.valor_pagar_cents, 0)::bigint as pagar,
           (coalesce(_pb.recebido_lardan_cents, 0) + coalesce(_pb.adiantado_cents, 0))::bigint as antes,
           (coalesce(_pb.fechada_em, _pb.conferida_em, _pb.encerrada_em) at time zone 'America/Sao_Paulo')::date as dia),
  b as (
    select coalesce(sum(a.valor_cents), 0)::bigint as baixado
      from financial_allocations a join financial_settlements s on s.id = a.settlement_id, v
     where _pb.installment_id is not null and a.installment_id = _pb.installment_id
       and s.data <= v.dia and not s.is_reversal
       and not exists (select 1 from financial_settlements r where r.reversed_of = s.id))
  select jsonb_build_object('dia', v.dia, 'bruto_cents', v.bruto,
           'liquido_cents', v.pagar + v.antes,
           'recebido_cents', v.antes + least(b.baixado, v.pagar),
           'comissao_consultora_cents', greatest(v.bruto - (v.pagar + v.antes), 0))
    from v, b
$$;
revoke all on function public.rep_acerto_valores(public.kit_pre_baixas) from public, anon, authenticated;

-- Acertos fechados da carteira do representante num intervalo de dias (mesma carteira do rep_acertos).
create or replace function public.rep_acertos_fechados(_rep uuid, _de date, _ate date, _remessa uuid default null)
returns table (pre_baixa_id uuid, cycle_id uuid, remessa_id uuid, party_id uuid, dia date, bruto_cents bigint, liquido_cents bigint, recebido_cents bigint)
language sql stable security definer set search_path to 'public' as $$
  select pb.id, pb.cycle_id, c.remessa_id, pb.consultora_party_id, (v->>'dia')::date,
         (v->>'bruto_cents')::bigint, (v->>'liquido_cents')::bigint, (v->>'recebido_cents')::bigint
    from kit_pre_baixas pb
    join kit_cycles c on c.id = pb.cycle_id
    cross join lateral public.rep_acerto_valores(pb) v
   where coalesce(pb.fechada_em, pb.conferida_em, pb.encerrada_em) is not null
     and pb.status <> 'cancelada'
     and (exists (select 1 from consultant_profiles cp where cp.party_id = pb.consultora_party_id and cp.representative_party_id = _rep)
          or c.representante_party_id = _rep)
     and (_remessa is null or c.remessa_id = _remessa)
     and (_de is null or (v->>'dia')::date >= _de)
     and (_ate is null or (v->>'dia')::date <= _ate)
$$;
revoke all on function public.rep_acertos_fechados(uuid, date, date, uuid) from public, anon, authenticated;

-- Comissão do representante sobre um conjunto de acertos (líquido e recebido somados).
create or replace function public.rep_comissao_calc(_liquido bigint, _recebido bigint)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with p as (select case when coalesce(_liquido, 0) > 0 then round(coalesce(_recebido, 0)::numeric / _liquido, 4) end as pct),
  t as (select public.rep_app_taxa(p.pct) x, p.pct from p)
  select jsonb_build_object('pct_recebido', t.pct, 'faixa', t.x->>'faixa', 'taxa', (t.x->>'taxa')::numeric,
           'comissao_cents', case when (t.x->>'taxa') is null then null else round((t.x->>'taxa')::numeric * coalesce(_recebido, 0))::bigint end)
    from t
$$;
revoke all on function public.rep_comissao_calc(bigint, bigint) from public, anon;
grant execute on function public.rep_comissao_calc(bigint, bigint) to authenticated;

-- Remessas do representante (dele ou das praças dele), como em rep_remessas.
create or replace function public.rep_remessas_ids(_rep uuid)
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select r.id from remessas r
   where r.status <> 'cancelada'
     and (r.representante_party_id = _rep or r.praca_id = any(public.rep_praca_ids(_rep)))
$$;
revoke all on function public.rep_remessas_ids(uuid) from public, anon, authenticated;

create or replace function public.rep_endereco_txt(_party uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'texto', nullif(concat_ws(', ',
        nullif(btrim(concat_ws(', ', nullif(btrim(pa.street), ''), case when pa.no_number then 's/n' else nullif(btrim(pa.street_number), '') end)), ''),
        nullif(btrim(pa.complement), ''), nullif(btrim(pa.district), ''),
        case when length(regexp_replace(coalesce(pa.postal_code, ''), '[^0-9]', '', 'g')) = 8
             then 'CEP ' || regexp_replace(regexp_replace(pa.postal_code, '[^0-9]', '', 'g'), '^(\d{5})(\d{3})$', '\1-\2')
             when nullif(btrim(pa.postal_code), '') is not null then 'CEP ' || btrim(pa.postal_code) end,
        nullif(concat_ws('/', nullif(btrim(pa.city), ''), nullif(btrim(pa.uf), '')), '')), ''),
    'cidade', pa.city, 'referencia', nullif(btrim(pa.reference), ''))
    from party_addresses pa where pa.party_id = _party
   order by pa.is_primary desc, pa.updated_at desc nulls last limit 1
$$;
revoke all on function public.rep_endereco_txt(uuid) from public, anon, authenticated;

create or replace function public.rep_telefone(_party uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select regexp_replace(ct.value, '[^0-9]', '', 'g') from contact_points ct
   where ct.party_id = _party and ct.kind::text in ('whatsapp','telefone')
   order by (ct.kind::text = 'whatsapp') desc, ct.is_primary desc, ct.created_at limit 1
$$;
revoke all on function public.rep_telefone(uuid) from public, anon, authenticated;

-- Praças das remessas com acerto numa semana (praça automática da semana).
create or replace function public.rep_pracas_da_semana(_rep uuid, _seg date)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(distinct jsonb_build_object('id', pc.id, 'nome', pc.nome)), '[]'::jsonb)
    from remessas r join cob_pracas pc on pc.id = r.praca_id
   where r.id in (select public.rep_remessas_ids(_rep))
     and r.data_acerto between _seg and _seg + 6
$$;
revoke all on function public.rep_pracas_da_semana(uuid, date) from public, anon, authenticated;

-- ───────────────────────────── Acertos da semana ─────────────────────────────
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
  ), leg as (
    -- maletas antigas (SmallData) ainda na rua: aparecem para o representante, o acerto é feito na Lardan
    select null::uuid as cycle_id, 'smalldata'::text as fonte, (e->>'party_id')::uuid as party_id, e->>'consultora' as consultora,
           (select pp.code from parties pp where pp.id = (e->>'party_id')::uuid) as codigo,
           e->>'maleta' as maleta, (e->>'remessa')::int as remessa,
           (select cp2.praca_id from consultant_profiles cp2 where cp2.party_id = (e->>'party_id')::uuid) as praca_id,
           (e->>'acerto')::date as acerto, (e->>'pecas')::bigint as pecas, (e->>'valor_cents')::bigint as valor_cents
      from jsonb_array_elements(public.rep_maletas_carteira(_rep)) e
     where e->>'fonte' = 'smalldata' and (e->>'acerto') is not null and (e->>'acerto')::date <= dom
  ), todos as (
    select s.cycle_id, s.fonte, s.party_id, s.consultora, s.codigo, s.maleta, s.remessa, s.praca_id, s.acerto, s.pecas, s.valor_cents,
           s.feito, s.feito_dia, s.atrasado, s.outra_praca, s.valores, s.info_acerto, s.grupo_id
      from sel s
    union all
    select l.cycle_id, l.fonte, l.party_id, l.consultora, l.codigo, l.maleta, l.remessa, l.praca_id, l.acerto, l.pecas, l.valor_cents,
           false, null::date, (l.acerto < seg), (l.acerto < seg and not (coalesce(l.praca_id, '00000000-0000-0000-0000-000000000000'::uuid) = any(praca_ids))),
           null::jsonb, null::text, null::uuid
      from leg l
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

create or replace function public.rep_meta_definir(_rep uuid, _vendido_cents bigint, _acertos integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare linha rep_metas;
begin
  if not public.rep_app_gestao() then raise exception 'Só a gestão define a meta do representante.' using errcode = '42501'; end if;
  if not exists (select 1 from party_roles where party_id = _rep and role::text = 'representante') then raise exception 'Representante não encontrado.'; end if;
  if _vendido_cents is not null and _vendido_cents < 0 or _acertos is not null and _acertos < 0 then raise exception 'Meta inválida.'; end if;
  insert into rep_metas (rep_party_id, meta_vendido_cents, meta_acertos, atualizado_por, atualizado_em)
  values (_rep, _vendido_cents, _acertos, auth.uid(), now())
  on conflict (rep_party_id) do update set meta_vendido_cents = excluded.meta_vendido_cents, meta_acertos = excluded.meta_acertos,
     atualizado_por = excluded.atualizado_por, atualizado_em = now()
  returning * into linha;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'representante.meta', 'rep_metas', _rep::text, jsonb_build_object('vendido_cents', _vendido_cents, 'acertos', _acertos));
  return to_jsonb(linha);
end $$;
revoke all on function public.rep_meta_definir(uuid, bigint, integer) from public, anon;
grant execute on function public.rep_meta_definir(uuid, bigint, integer) to authenticated;

-- ───────────────────────────── Informações da remessa ─────────────────────────────
create or replace function public.rep_remessas_todas(_rep uuid, _filtro text default 'todas')
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.rep_portal_pode(_rep) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x.concluida, x.data_acerto desc nulls last, x.numero desc) from (
    select r.id, r.numero, r.status, r.data_emissao, r.data_acerto, coalesce(pc.nome, '—') as praca, (r.representante_party_id = _rep) as em_meu_nome,
           m.maletas, m.valor_cents, m.feitos,
           (r.status = 'encerrada' or (m.maletas > 0 and m.feitos >= m.maletas)) as concluida
      from remessas r left join cob_pracas pc on pc.id = r.praca_id
      cross join lateral (
        select count(*) as maletas, coalesce(sum(k.reference_total_cents), 0) as valor_cents,
               count(*) filter (where exists (select 1 from kit_pre_baixas pb where pb.cycle_id = k.id and pb.status <> 'cancelada'
                                                and coalesce(pb.fechada_em, pb.conferida_em, pb.encerrada_em) is not null)
                                 or exists (select 1 from rep_acerto_checklist ck where ck.remessa_id = r.id and ck.consultora_party_id = k.consultora_party_id)) as feitos
          from kit_cycles k where k.remessa_id = r.id and k.status <> 'cancelada') m
     where r.id in (select public.rep_remessas_ids(_rep))
  ) x where coalesce(_filtro, 'todas') = 'todas' or (_filtro = 'abertas' and not x.concluida) or (_filtro = 'concluidas' and x.concluida)), '[]'::jsonb);
end $$;
revoke all on function public.rep_remessas_todas(uuid, text) from public, anon;
grant execute on function public.rep_remessas_todas(uuid, text) to authenticated;

create or replace function public.rep_remessa_resultado(_rep uuid, _remessa uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r record; tot record; com jsonb; gastos bigint; acertos jsonb;
begin
  if not public.rep_portal_pode(_rep) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  select * into r from remessas where id = _remessa;
  if not found or _remessa not in (select public.rep_remessas_ids(_rep)) then raise exception 'Remessa fora da sua carteira.' using errcode = '42501'; end if;
  select coalesce(sum(f.bruto_cents), 0)::bigint bruto, coalesce(sum(f.liquido_cents), 0)::bigint liquido, coalesce(sum(f.recebido_cents), 0)::bigint recebido
    into tot from public.rep_acertos_fechados(_rep, null, null, _remessa) f;
  com := public.rep_comissao_calc(tot.liquido, tot.recebido);
  select coalesce(sum(g.valor_cents), 0) into gastos from rep_gastos_viagem g where g.remessa_id = _remessa and g.rep_party_id = _rep and g.excluido_em is null;
  select coalesce(jsonb_agg(jsonb_build_object('party_id', k.consultora_party_id, 'consultora', p.display_name, 'maleta', kt.code,
            'acerto', public.kit_data_acerto(k), 'feito', f.pre_baixa_id is not null, 'feito_dia', f.dia,
            'bruto_cents', f.bruto_cents, 'liquido_cents', f.liquido_cents, 'recebido_cents', f.recebido_cents,
            'comissao_cents', case when f.pre_baixa_id is null or (com->>'taxa') is null then null else round((com->>'taxa')::numeric * f.recebido_cents)::bigint end)
          order by (f.pre_baixa_id is null), f.dia, p.display_name), '[]'::jsonb)
    into acertos
    from kit_cycles k join kits kt on kt.id = k.kit_id join parties p on p.id = k.consultora_party_id
    left join public.rep_acertos_fechados(_rep, null, null, _remessa) f on f.cycle_id = k.id
   where k.remessa_id = _remessa and k.status <> 'cancelada' and k.consultora_party_id is not null;
  return jsonb_build_object('remessa', r.numero, 'praca', (select nome from cob_pracas where id = r.praca_id),
    'resultado', jsonb_build_object('bruto_cents', tot.bruto, 'liquido_cents', tot.liquido, 'recebido_cents', tot.recebido,
       'pct_recebido', com->'pct_recebido', 'faixa', com->'faixa', 'taxa', com->'taxa', 'comissao_cents', com->'comissao_cents',
       'gastos_cents', gastos,
       'saldo_cents', case when (com->>'comissao_cents') is null then null else (com->>'comissao_cents')::bigint + gastos end),
    'gastos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'data', g.data, 'valor_cents', g.valor_cents, 'descricao', g.descricao,
                 'comprovante', g.comprovante_path is not null) order by g.data, g.criado_em)
               from rep_gastos_viagem g where g.remessa_id = _remessa and g.rep_party_id = _rep and g.excluido_em is null), '[]'::jsonb),
    'acertos', acertos);
end $$;
revoke all on function public.rep_remessa_resultado(uuid, uuid) from public, anon;
grant execute on function public.rep_remessa_resultado(uuid, uuid) to authenticated;

create or replace function public.rep_gasto_lancar(_rep uuid, _remessa uuid, _data date, _valor_cents bigint, _descricao text, _chave text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare linha rep_gastos_viagem; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.rep_portal_pode(_rep) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  if _remessa is null or _remessa not in (select public.rep_remessas_ids(_rep)) then raise exception 'Remessa fora da sua carteira.' using errcode = '42501'; end if;
  if coalesce(_valor_cents, 0) <= 0 then raise exception 'Digite o valor do gasto.'; end if;
  if _valor_cents > 1000000 then raise exception 'Valor alto demais para um gasto de viagem (máximo R$ 10.000,00).'; end if;
  if length(btrim(coalesce(_descricao, ''))) < 2 then raise exception 'Escreva o que foi o gasto (ex.: combustível).'; end if;
  if _data is null or _data > hoje or _data < hoje - 120 then raise exception 'Data do gasto inválida.'; end if;
  if coalesce(btrim(_chave), '') = '' then raise exception 'Chave obrigatória.'; end if;
  select * into linha from rep_gastos_viagem where rep_party_id = _rep and chave = _chave;
  if found then return to_jsonb(linha) || jsonb_build_object('repetido', true); end if;
  insert into rep_gastos_viagem (rep_party_id, remessa_id, data, valor_cents, descricao, chave, criado_por)
  values (_rep, _remessa, _data, _valor_cents, left(btrim(_descricao), 200), _chave, auth.uid())
  returning * into linha;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'representante.gasto_viagem', 'rep_gastos_viagem', linha.id::text,
          jsonb_build_object('rep', _rep, 'remessa', _remessa, 'valor_cents', _valor_cents, 'data', _data));
  return to_jsonb(linha) || jsonb_build_object('repetido', false);
end $$;
revoke all on function public.rep_gasto_lancar(uuid, uuid, date, bigint, text, text) from public, anon;
grant execute on function public.rep_gasto_lancar(uuid, uuid, date, bigint, text, text) to authenticated;

create or replace function public.rep_gasto_excluir(_id uuid, _motivo text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare g rep_gastos_viagem;
begin
  select * into g from rep_gastos_viagem where id = _id;
  if not found then raise exception 'Gasto não encontrado.'; end if;
  if not public.rep_portal_pode(g.rep_party_id) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  if g.excluido_em is not null then return false; end if;
  if exists (select 1 from rep_semana_pagamentos p where p.rep_party_id = g.rep_party_id and p.semana_inicio = public.rep_semana_seg(g.data) and p.desfeito_em is null) then
    raise exception 'Esta semana já foi paga pela empresa: peça ao financeiro para desfazer o pagamento antes.';
  end if;
  update rep_gastos_viagem set excluido_em = now(), excluido_por = auth.uid(), excluido_motivo = nullif(btrim(coalesce(_motivo, '')), '') where id = _id;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'representante.gasto_viagem_excluido', 'rep_gastos_viagem', _id::text, jsonb_build_object('motivo', _motivo, 'valor_cents', g.valor_cents));
  return true;
end $$;
revoke all on function public.rep_gasto_excluir(uuid, text) from public, anon;
grant execute on function public.rep_gasto_excluir(uuid, text) to authenticated;

-- caminho do comprovante: só o servidor grava (depois de conferir quem pode pelo lançamento)
create or replace function public.rep_gasto_comprovante_pode(_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare g rep_gastos_viagem;
begin
  select * into g from rep_gastos_viagem where id = _id;
  if not found or g.excluido_em is not null then raise exception 'Gasto não encontrado.'; end if;
  if not public.rep_portal_pode(g.rep_party_id) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  return jsonb_build_object('id', g.id, 'rep', g.rep_party_id, 'path', g.comprovante_path);
end $$;
revoke all on function public.rep_gasto_comprovante_pode(uuid) from public, anon;
grant execute on function public.rep_gasto_comprovante_pode(uuid) to authenticated;

-- ───────────────────────────── Cobrança ─────────────────────────────
create or replace function public.rep_cobranca_painel(_rep uuid, _praca uuid default null, _filtro text default 'todos', _busca text default null, _pagina integer default 1)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; termo text := nullif(btrim(coalesce(_busca, '')), ''); r jsonb;
begin
  if not public.rep_portal_pode(_rep) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  with ab as (
    select a.installment_id, a.party_id, a.vencimento, a.saldo_cents, a.numero, hoje - a.vencimento as atraso, cp.praca_id
      from public.rep_portal_abertos(_rep) a left join consultant_profiles cp on cp.party_id = a.party_id),
  achados as (
    select ab.*, p.display_name, p.code
      from ab join parties p on p.id = ab.party_id
     where (termo is not null and (select bool_and(public.fin_unaccent_lower(p.display_name || ' ' || coalesce(p.code, '') || ' ' || coalesce(ab.numero, '')) like '%' || w || '%')
                                   from unnest(string_to_array(public.fin_unaccent_lower(termo), ' ')) w where w <> ''))
        or (termo is null and (_praca is null or ab.praca_id = _praca))),
  base as (
    select * from achados where case coalesce(_filtro, 'todos')
      when 'vencidos' then atraso > 0 when 'hoje' then atraso = 0 when 'a_vencer' then atraso < 0 else true end)
  select jsonb_build_object(
    'painel', (select jsonb_build_object(
        'vencido_cents', coalesce(sum(saldo_cents) filter (where atraso > 0), 0), 'vencido_qtd', count(*) filter (where atraso > 0),
        'hoje_cents', coalesce(sum(saldo_cents) filter (where atraso = 0), 0), 'hoje_qtd', count(*) filter (where atraso = 0),
        'a_vencer_cents', coalesce(sum(saldo_cents) filter (where atraso < 0), 0), 'a_vencer_qtd', count(*) filter (where atraso < 0),
        'todos_qtd', count(*)) from achados),
    'total', (select count(*) from base),
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
        'installment_id', x.installment_id, 'numero', x.numero, 'vencimento', x.vencimento, 'saldo_cents', x.saldo_cents, 'atraso', x.atraso,
        'party_id', x.party_id, 'display_name', x.display_name, 'code', x.code, 'praca', (select nome from cob_pracas where id = x.praca_id),
        'telefone', public.rep_telefone(x.party_id),
        'ultimo_contato', (select jsonb_build_object('em', ci.created_at, 'tipo', ci.tipo)
                             from cob_interacoes ci where ci.party_id = x.party_id and ci.tipo not in ('correcao', 'etapa')
                              and (ci.installment_ids is null or cardinality(ci.installment_ids) = 0 or x.installment_id = any(ci.installment_ids))
                            order by ci.created_at desc limit 1),
        'link', (select ch.invoice_url from asaas_charges ch where ch.installment_id = x.installment_id
                    and ch.external_status not in ('DELETED','REFUNDED','RECEIVED','CONFIRMED','RECEIVED_IN_CASH')
                  order by ch.imported_at desc limit 1))
        order by x.atraso desc, x.vencimento, x.display_name)
      from (select * from base order by atraso desc, vencimento, display_name limit 50 offset (greatest(_pagina, 1) - 1) * 50) x), '[]'::jsonb)) into r;
  return r;
end $$;
revoke all on function public.rep_cobranca_painel(uuid, uuid, text, text, integer) from public, anon;
grant execute on function public.rep_cobranca_painel(uuid, uuid, text, text, integer) to authenticated;

-- ───────────────────────────── Painel semanal ─────────────────────────────
create or replace function public.rep_semana_acerto(_rep uuid, _seg date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare tot record; com jsonb; gastos bigint; pg rep_semana_pagamentos; dom date := _seg + 6;
begin
  select coalesce(sum(f.bruto_cents), 0)::bigint bruto, coalesce(sum(f.liquido_cents), 0)::bigint liquido,
         coalesce(sum(f.recebido_cents), 0)::bigint recebido, count(*) acertos
    into tot from public.rep_acertos_fechados(_rep, _seg, dom, null) f;
  com := public.rep_comissao_calc(tot.liquido, tot.recebido);
  select coalesce(sum(valor_cents), 0) into gastos from rep_gastos_viagem where rep_party_id = _rep and excluido_em is null and data between _seg and dom;
  select * into pg from rep_semana_pagamentos where rep_party_id = _rep and semana_inicio = _seg and desfeito_em is null;
  return jsonb_build_object('inicio', _seg, 'fim', dom, 'pracas', public.rep_pracas_da_semana(_rep, _seg),
    'acertos', tot.acertos, 'bruto_cents', tot.bruto, 'liquido_cents', tot.liquido, 'recebido_cents', tot.recebido,
    'pct_recebido', com->'pct_recebido', 'faixa', com->'faixa', 'taxa', com->'taxa', 'comissao_cents', com->'comissao_cents',
    'gastos_cents', gastos,
    'total_cents', case when (com->>'comissao_cents') is null then null else (com->>'comissao_cents')::bigint + gastos end,
    'situacao', case when pg.id is not null then 'pago' else 'pendente' end,
    'pago_em', pg.pago_em, 'pago_cents', pg.valor_cents);
end $$;
revoke all on function public.rep_semana_acerto(uuid, date) from public, anon, authenticated;

create or replace function public.rep_painel_semana(_rep uuid, _inicio date default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; seg date := public.rep_semana_seg(coalesce(_inicio, hoje));
  pracas jsonb; praca_ids uuid[]; minhas jsonb; consultoras jsonb; historico jsonb; semanas jsonb;
begin
  if not public.rep_portal_pode(_rep) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  pracas := public.rep_pracas_da_semana(_rep, seg);
  select coalesce(array_agg((x->>'id')::uuid), '{}') into praca_ids from jsonb_array_elements(pracas) x;

  -- praças dele: consultoras (clientes), maletas em campo e acertos da semana
  select coalesce(jsonb_agg(jsonb_build_object('id', pc.id, 'nome', pc.nome,
           'consultoras', (select count(*) from consultant_profiles cp join parties p on p.id = cp.party_id
                            where cp.representative_party_id = _rep and cp.praca_id = pc.id and p.status::text not in ('desligado','bloqueado')),
           'maletas_campo', (select count(*) from kit_cycles c join consultant_profiles cp on cp.party_id = c.consultora_party_id
                              where cp.representative_party_id = _rep and cp.praca_id = pc.id and c.status in ('recebida','operacao','acerto')),
           'acertos_semana', (select count(*) from public.rep_acertos_fechados(_rep, seg, seg + 6, null) f
                                join consultant_profiles cp on cp.party_id = f.party_id where cp.praca_id = pc.id),
           'da_semana', pc.id = any(praca_ids)) order by (pc.id = any(praca_ids)) desc, pc.nome), '[]'::jsonb)
    into minhas
    from cob_pracas pc
   where pc.id in (select cp.praca_id from consultant_profiles cp where cp.representative_party_id = _rep and cp.praca_id is not null)
      or pc.id = any(praca_ids);

  -- consultoras da praça da semana: situação do acerto e da cobrança
  select coalesce(jsonb_agg(jsonb_build_object('party_id', p.id, 'nome', p.display_name, 'codigo', p.code,
           'maleta', m.maleta, 'acerto', m.acerto, 'acerto_feito', m.feito,
           'vencido_cents', public.kit_debito_vencido(p.id)) order by p.display_name), '[]'::jsonb)
    into consultoras
    from consultant_profiles cp join parties p on p.id = cp.party_id
    left join lateral (select k.code as maleta, public.kit_data_acerto(c) as acerto,
                              exists (select 1 from kit_pre_baixas pb where pb.cycle_id = c.id and pb.status <> 'cancelada'
                                        and coalesce(pb.fechada_em, pb.conferida_em, pb.encerrada_em) is not null) as feito
                         from kit_cycles c join kits k on k.id = c.kit_id
                        where c.consultora_party_id = p.id and c.status in ('recebida','operacao','acerto','encerrada')
                        order by (c.status = 'encerrada'), c.created_at desc limit 1) m on true
   where cp.representative_party_id = _rep and cp.praca_id = any(praca_ids) and p.status::text not in ('desligado','bloqueado');

  -- histórico semanal do acerto dele com a empresa (8 semanas até a semana em foco)
  select coalesce(jsonb_agg(public.rep_semana_acerto(_rep, z.s) order by z.s desc), '[]'::jsonb) into historico
    from generate_series(seg - 49, seg, interval '7 days') g(t) cross join lateral (select g.t::date as s) z
   where z.s = seg or exists (select 1 from public.rep_acertos_fechados(_rep, z.s, z.s + 6, null))
      or exists (select 1 from rep_gastos_viagem gv where gv.rep_party_id = _rep and gv.excluido_em is null and gv.data between z.s and z.s + 6);

  select coalesce(jsonb_agg(jsonb_build_object('inicio', z.s, 'fim', z.s + 6, 'atual', z.s = public.rep_semana_seg(hoje),
           'pracas', public.rep_pracas_da_semana(_rep, z.s)) order by z.s), '[]'::jsonb)
    into semanas
    from generate_series(public.rep_semana_seg(hoje) - 28, public.rep_semana_seg(hoje) + 28, interval '7 days') g(t)
    cross join lateral (select g.t::date as s) z
   where jsonb_array_length(public.rep_pracas_da_semana(_rep, z.s)) > 0 or z.s = public.rep_semana_seg(hoje) or z.s = seg;

  return jsonb_build_object('inicio', seg, 'fim', seg + 6, 'atual', seg = public.rep_semana_seg(hoje), 'pracas_semana', pracas, 'semanas', semanas,
    'resumo', (select jsonb_build_object('consultoras', count(*), 'acertos_feitos', count(*) filter (where (x->>'acerto_feito')::boolean),
                 'com_maleta', count(*) filter (where x->>'maleta' is not null)) from jsonb_array_elements(consultoras) x),
    'acerto', public.rep_semana_acerto(_rep, seg),
    'minhas_pracas', minhas, 'consultoras', consultoras, 'historico', historico);
end $$;
revoke all on function public.rep_painel_semana(uuid, date) from public, anon;
grant execute on function public.rep_painel_semana(uuid, date) to authenticated;

-- financeiro marca a semana como paga (e pode desfazer com motivo); nunca mexe em título
create or replace function public.rep_semana_pagar(_rep uuid, _inicio date, _obs text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare seg date := public.rep_semana_seg(_inicio); a jsonb; linha rep_semana_pagamentos;
begin
  if not (auth.uid() is not null and public.has_any_role(auth.uid(), array['master','diretoria','financeiro']::public.app_role[])) then
    raise exception 'Só o financeiro marca o acerto do representante como pago.' using errcode = '42501';
  end if;
  a := public.rep_semana_acerto(_rep, seg);
  if (a->>'total_cents') is null then raise exception 'A comissão desta semana está numa faixa ainda não definida: defina a faixa antes de pagar.'; end if;
  select * into linha from rep_semana_pagamentos where rep_party_id = _rep and semana_inicio = seg and desfeito_em is null;
  if found then return to_jsonb(linha) || jsonb_build_object('repetido', true); end if;
  insert into rep_semana_pagamentos (rep_party_id, semana_inicio, valor_cents, observacao, pago_por)
  values (_rep, seg, (a->>'total_cents')::bigint, nullif(btrim(coalesce(_obs, '')), ''), auth.uid()) returning * into linha;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'representante.semana_paga', 'rep_semana_pagamentos', linha.id::text, a);
  return to_jsonb(linha) || jsonb_build_object('repetido', false);
end $$;
revoke all on function public.rep_semana_pagar(uuid, date, text) from public, anon;
grant execute on function public.rep_semana_pagar(uuid, date, text) to authenticated;

create or replace function public.rep_semana_pagamento_desfazer(_rep uuid, _inicio date, _motivo text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare seg date := public.rep_semana_seg(_inicio); n int;
begin
  if not (auth.uid() is not null and public.has_any_role(auth.uid(), array['master','diretoria','financeiro']::public.app_role[])) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(_motivo, ''))) < 5 then raise exception 'Escreva o motivo.'; end if;
  update rep_semana_pagamentos set desfeito_em = now(), desfeito_por = auth.uid(), desfeito_motivo = btrim(_motivo)
   where rep_party_id = _rep and semana_inicio = seg and desfeito_em is null;
  get diagnostics n = row_count;
  if n > 0 then
    insert into audit_logs (actor_id, action, entity, entity_id, payload)
    values (auth.uid(), 'representante.semana_paga_desfeita', 'rep_semana_pagamentos', _rep::text, jsonb_build_object('semana', seg, 'motivo', _motivo));
  end if;
  return n > 0;
end $$;
revoke all on function public.rep_semana_pagamento_desfazer(uuid, date, text) from public, anon;
grant execute on function public.rep_semana_pagamento_desfazer(uuid, date, text) to authenticated;

-- faixas da comissão do representante: leitura para quem vê a carteira; edição só pela gestão
create or replace function public.rep_app_comissao_faixas_ler()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('min_pct', min_pct, 'max_pct', max_pct, 'taxa', taxa, 'nome', nome) order by min_pct), '[]'::jsonb)
    from rep_app_comissao_faixas where auth.uid() is not null
$$;
revoke all on function public.rep_app_comissao_faixas_ler() from public, anon;
grant execute on function public.rep_app_comissao_faixas_ler() to authenticated;

create or replace function public.rep_app_comissao_faixas_salvar(_faixas jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare f jsonb; ant numeric := 0; n int := 0; total int;
begin
  if not public.rep_app_gestao() then raise exception 'Só a gestão muda as faixas.' using errcode = '42501'; end if;
  if jsonb_typeof(_faixas) <> 'array' or jsonb_array_length(_faixas) = 0 then raise exception 'Informe as faixas.'; end if;
  total := jsonb_array_length(_faixas);
  for f in select x from jsonb_array_elements(_faixas) x order by (x->>'min_pct')::numeric loop
    n := n + 1;
    if (f->>'min_pct')::numeric <> ant then raise exception 'As faixas precisam começar em 0%% e não podem ter buraco.'; end if;
    if n < total and (f->>'max_pct') is null then raise exception 'Só a última faixa fica sem limite.'; end if;
    if n = total and (f->>'max_pct') is not null then raise exception 'A última faixa não tem limite de cima.'; end if;
    if (f->>'taxa') is not null and ((f->>'taxa')::numeric < 0 or (f->>'taxa')::numeric > 1) then raise exception 'Taxa inválida.'; end if;
    ant := (f->>'max_pct')::numeric;
  end loop;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'representante.comissao_faixas_anteriores', 'rep_app_comissao_faixas', 'todas', public.rep_app_comissao_faixas_ler());
  delete from rep_app_comissao_faixas where id is not null;
  insert into rep_app_comissao_faixas (min_pct, max_pct, taxa, nome, atualizado_por)
  select (x->>'min_pct')::numeric, (x->>'max_pct')::numeric, (x->>'taxa')::numeric, coalesce(nullif(btrim(x->>'nome'), ''), 'Faixa'), auth.uid()
    from jsonb_array_elements(_faixas) x;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'representante.comissao_faixas', 'rep_app_comissao_faixas', 'todas', _faixas);
  return public.rep_app_comissao_faixas_ler();
end $$;
revoke all on function public.rep_app_comissao_faixas_salvar(jsonb) from public, anon;
grant execute on function public.rep_app_comissao_faixas_salvar(jsonb) to authenticated;
