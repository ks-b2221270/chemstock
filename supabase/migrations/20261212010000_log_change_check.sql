-- 訂正・取消で途中の残量が負になるかを確かめる（#101）。
-- #52 で、途中の残量が負になる訂正・取消は許し、確認画面で注意を出すと決めた（ドメインスキルの業務ルール 6）。
-- 画面に全履歴を読み込まずに判定できるよう、対象の在庫の時系列の残量の最小値を DB で計算して返す。
-- 残量の時系列: 起点 = 現在量 − 有効な記録の合計。そこから記録を日時順（occurred_at, created_at, id）に足していく。
-- p_change_amount が null なら取消、値があれば訂正（変更後の増減量と日時）として計算する。保存はしない。
-- security invoker で、呼び出したアカウントの RLS のまま計算する（自室以外の記録は見つからない）。
create function public.log_change_check(p_log_id uuid, p_change_amount numeric default null, p_occurred_at timestamptz default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_log public.inventory_logs;
  v_amount numeric;
  v_after_amount numeric;
  v_min_before numeric;
  v_min_after numeric;
  v_min_after_at timestamptz;
  v_after_start numeric;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if p_log_id is null or (p_change_amount is not null and (p_change_amount = 0 or p_occurred_at is null)) then
    raise exception 'INVALID_QUERY' using errcode = '22023';
  end if;
  select * into v_log from public.inventory_logs where id = p_log_id and status = 'active';
  if not found then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;
  select amount into v_amount from public.inventory where id = v_log.inventory_id;
  if not found then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- 今の記録での最小値
  with logs as (
    select change_amount, occurred_at, created_at, id
    from public.inventory_logs
    where inventory_id = v_log.inventory_id and status = 'active'
  ), running as (
    select sum(change_amount) over (order by occurred_at, created_at, id) as cumulative,
           sum(change_amount) over () as total
    from logs
  )
  select least(v_amount - coalesce(max(total), 0), min(v_amount - total + cumulative))
    into v_min_before from running;

  -- 訂正・取消をした後の最小値と、その時点（起点が最小なら時点は null）
  v_after_amount := v_amount - v_log.change_amount + coalesce(p_change_amount, 0);
  with logs as (
    select change_amount, occurred_at, created_at, id
    from public.inventory_logs
    where inventory_id = v_log.inventory_id and status = 'active' and id <> v_log.id
    union all
    select p_change_amount, p_occurred_at, v_log.created_at, v_log.id
    where p_change_amount is not null
  ), running as (
    select occurred_at,
           sum(change_amount) over (order by occurred_at, created_at, id) as cumulative,
           sum(change_amount) over () as total
    from logs
  )
  select v_after_amount - total + cumulative, occurred_at, v_after_amount - total
    into v_min_after, v_min_after_at, v_after_start
  from running order by cumulative, occurred_at limit 1;
  if v_min_after is null or v_after_start < v_min_after then
    v_min_after := coalesce(v_after_start, v_after_amount);
    v_min_after_at := null;
  end if;

  return pg_catalog.jsonb_build_object('minBefore', v_min_before, 'minAfter', v_min_after, 'minAfterAt', v_min_after_at);
end;
$$;
revoke all on function public.log_change_check(uuid, numeric, timestamptz) from public, anon, authenticated;
grant execute on function public.log_change_check(uuid, numeric, timestamptz) to authenticated;
