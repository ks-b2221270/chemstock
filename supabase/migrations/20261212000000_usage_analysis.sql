-- 利用履歴分析の集計（#91）。画面で全履歴を読んで数えていた集計を、DB で研究室と期間に絞って返す。
-- 研究室ユーザー・溶媒庫管理は RLS で自室の在庫と履歴だけが見えるので、他の研究室を指定しても 0 件になる。
-- 全体管理者は画面で選んだ研究室の集計を見られる。security invoker で、呼び出したアカウントの RLS のまま数える。
create function public.usage_analysis(p_room_id uuid, p_days integer)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if p_room_id is null or p_days is null or p_days not between 1 and 3650 then
    raise exception 'INVALID_QUERY' using errcode = '22023';
  end if;

  with logs as (
    select i.solvent_id, l.change_amount
    from public.inventory_logs l
    join public.inventory i on i.id = l.inventory_id
    where i.room_id = p_room_id
      and l.status = 'active'
      and l.occurred_at >= pg_catalog.now() - p_days * interval '1 day'
  ), ranking as (
    select solvent_id, -sum(change_amount) as amount
    from logs
    where change_amount < 0
    group by solvent_id
  )
  select pg_catalog.jsonb_build_object(
    'useCount', (select count(*) from logs where change_amount < 0),
    'addCount', (select count(*) from logs where change_amount > 0),
    'usedTotal', coalesce((select -sum(change_amount) from logs where change_amount < 0), 0),
    'ranking', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('solventId', solvent_id, 'amount', amount) order by amount desc, solvent_id)
      from ranking
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.usage_analysis(uuid, integer) from public, anon, authenticated;
grant execute on function public.usage_analysis(uuid, integer) to authenticated;
