-- Run against the legacy database. Export the single result row as CSV.
with snapshot as (
  select jsonb_build_object(
    'version', 1,
    'captured_at', statement_timestamp(),
    'rooms', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.id)
      from (select id, name, created_at from public.rooms) r
    ), '[]'::jsonb),
    'solvents', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.id)
      from (select id, name, cas_number, formula, molecular_weight, created_at from public.solvents) s
    ), '[]'::jsonb),
    'inventory', coalesce((
      select jsonb_agg(to_jsonb(i) order by i.id)
      from (select id, room_id, solvent_id, amount, last_updated from public.inventory) i
    ), '[]'::jsonb),
    'inventory_logs', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.id)
      from (select id, inventory_id, change_amount, user_name, created_at from public.inventory_logs) l
    ), '[]'::jsonb)
  ) as payload
)
select replace(encode(convert_to(payload::text, 'UTF8'), 'base64'), chr(10), '') as snapshot_base64
from snapshot;
