-- 0525 (Diego, 10/12/2026) — app do representante: "Informações da remessa" agrupada por praça.
-- Só leitura. Reaproveita rep_remessas_todas (mesmos números da lista antiga) e rep_portal_abertos (mesma dívida da
-- aba Cobrança); devolve cada praça com as suas remessas e, em cada remessa, as consultoras com maleta e dívida.
CREATE OR REPLACE FUNCTION public.rep_pracas_remessas(_rep uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; r jsonb;
begin
  if not public.rep_portal_pode(_rep) then raise exception 'Sem acesso a esta carteira.' using errcode = '42501'; end if;
  with rm as materialized (
    select x.*, r.praca_id
      from jsonb_to_recordset(public.rep_remessas_todas(_rep, 'todas')) as x(id uuid, numero int, status text, data_emissao date, data_acerto date,
             praca text, em_meu_nome boolean, maletas int, valor_cents bigint, feitos int, concluida boolean)
      join remessas r on r.id = x.id),
  ab as materialized (
    select a.party_id, sum(a.saldo_cents)::bigint as divida, coalesce(sum(a.saldo_cents) filter (where a.vencimento < hoje), 0)::bigint as vencido
      from public.rep_portal_abertos(_rep) a group by a.party_id),
  cons as (
    select k.remessa_id, jsonb_agg(jsonb_build_object(
             'party_id', k.consultora_party_id, 'consultora', p.display_name, 'code', p.code, 'maleta', kt.code, 'situacao', k.status,
             'valor_cents', coalesce(k.reference_total_cents, 0),
             'feito', (exists (select 1 from kit_pre_baixas pb where pb.cycle_id = k.id and pb.status <> 'cancelada'
                                and coalesce(pb.fechada_em, pb.conferida_em, pb.encerrada_em) is not null)
                       or exists (select 1 from rep_acerto_checklist ck where ck.remessa_id = k.remessa_id and ck.consultora_party_id = k.consultora_party_id)),
             'divida_cents', coalesce(ab.divida, 0), 'vencido_cents', coalesce(ab.vencido, 0))
             order by p.display_name nulls last, kt.code) as itens
      from kit_cycles k join kits kt on kt.id = k.kit_id
      left join parties p on p.id = k.consultora_party_id
      left join ab on ab.party_id = k.consultora_party_id
     where k.remessa_id in (select id from rm) and k.status <> 'cancelada'
     group by k.remessa_id)
  select coalesce(jsonb_agg(jsonb_build_object('praca_id', g.praca_id, 'praca', g.praca, 'remessas', g.remessas) order by g.praca), '[]'::jsonb) into r
    from (
      select rm.praca_id, max(rm.praca) as praca,
             jsonb_agg(jsonb_build_object('id', rm.id, 'numero', rm.numero, 'status', rm.status, 'data_emissao', rm.data_emissao, 'data_acerto', rm.data_acerto,
                 'praca', rm.praca, 'em_meu_nome', rm.em_meu_nome, 'maletas', rm.maletas, 'valor_cents', rm.valor_cents, 'feitos', rm.feitos,
                 'concluida', rm.concluida, 'consultoras', coalesce(c.itens, '[]'::jsonb))
               order by rm.concluida, rm.data_acerto desc nulls last, rm.numero desc) as remessas
        from rm left join cons c on c.remessa_id = rm.id
       group by rm.praca_id) g;
  return r;
end $$;
REVOKE ALL ON FUNCTION public.rep_pracas_remessas(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rep_pracas_remessas(uuid) TO authenticated;