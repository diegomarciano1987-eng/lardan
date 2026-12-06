-- 0470 — Descrição do título editável (pedido do Daniel, 06/12/2026).
-- Só o texto muda; valor, vencimento, baixas, classificação e conciliação não são tocados.
create or replace function public.fin_title_descricao_atualizar(_title uuid, _descricao text, _motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_t financial_titles; v_nova text; v_cap text;
begin
  -- permissão conferida antes de qualquer leitura: quem não tem acesso financeiro não descobre se o título existe
  if auth.uid() is not null and not (has_capability(auth.uid(),'finance.payable.manage') or has_capability(auth.uid(),'finance.receivable.manage')) then
    raise exception 'Sem permissão'; end if;
  select * into v_t from financial_titles where id = _title for update;
  if not found then raise exception 'Título não encontrado'; end if;
  v_cap := case when v_t.direction = 'payable' then 'finance.payable.manage' else 'finance.receivable.manage' end;
  if auth.uid() is not null and not has_capability(auth.uid(), v_cap) then raise exception 'Sem permissão'; end if;
  v_nova := btrim(regexp_replace(coalesce(_descricao,''), '\s+', ' ', 'g'));
  if char_length(v_nova) < 3 then raise exception 'Informe a descrição (mínimo de 3 letras)'; end if;
  if char_length(v_nova) > 200 then raise exception 'Descrição muito longa (máximo de 200 letras)'; end if;
  if v_t.descricao is not distinct from v_nova then
    return jsonb_build_object('ok', true, 'alterado', false, 'descricao', v_nova);
  end if;
  update financial_titles set descricao = v_nova, updated_at = now() where id = _title;
  insert into financial_title_events(title_id, evento, motivo, payload, actor_id)
  values (_title, 'descricao_alterada', nullif(btrim(coalesce(_motivo,'')), ''),
          jsonb_build_object('antes', v_t.descricao, 'depois', v_nova), auth.uid());
  insert into audit_logs(actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'finance.title.descricao', 'financial_titles', _title::text,
          jsonb_build_object('numero', v_t.numero, 'antes', v_t.descricao, 'depois', v_nova,
                             'motivo', nullif(btrim(coalesce(_motivo,'')), '')));
  return jsonb_build_object('ok', true, 'alterado', true, 'antes', v_t.descricao, 'descricao', v_nova);
end $function$;

revoke all on function public.fin_title_descricao_atualizar(uuid, text, text) from public, anon;
grant execute on function public.fin_title_descricao_atualizar(uuid, text, text) to authenticated, service_role;