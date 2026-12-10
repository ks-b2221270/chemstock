-- Run with psql -X -f supabase/legacy/import.sql < snapshot.csv
\set ON_ERROR_STOP on
begin;

create temporary table legacy_snapshot (snapshot_base64 text not null) on commit drop;
\copy legacy_snapshot from pstdin with (format csv, header true)

lock table public.rooms, public.solvents, public.inventory,
  public.legacy_inventory_logs in share row exclusive mode;

do $$
declare
  snapshot jsonb;
  captured_at timestamptz;
begin
  if (select count(*) from pg_temp.legacy_snapshot) <> 1 then
    raise exception 'Expected one snapshot row';
  end if;

  select convert_from(decode(snapshot_base64, 'base64'), 'UTF8')::jsonb
    into snapshot from pg_temp.legacy_snapshot;
  if snapshot->'version' is distinct from '1'::jsonb
    or jsonb_typeof(snapshot->'rooms') is distinct from 'array'
    or jsonb_typeof(snapshot->'solvents') is distinct from 'array'
    or jsonb_typeof(snapshot->'inventory') is distinct from 'array'
    or jsonb_typeof(snapshot->'inventory_logs') is distinct from 'array'
  then
    raise exception 'Invalid legacy snapshot format';
  end if;

  captured_at := (snapshot->>'captured_at')::timestamptz;
  if captured_at is null then
    raise exception 'Missing snapshot timestamp';
  end if;

  if exists (select 1 from public.rooms)
    or exists (select 1 from public.solvents)
    or exists (select 1 from public.inventory)
    or exists (select 1 from public.legacy_inventory_logs)
  then
    raise exception 'Legacy import requires an empty DX destination';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(snapshot->'inventory') as source(amount numeric)
    where amount <> round(amount, 2)
  ) then
    raise exception 'Legacy inventory amount would lose precision';
  end if;

  insert into public.rooms (id, name, created_at)
  select id, name, created_at
  from jsonb_to_recordset(snapshot->'rooms') as source(id uuid, name text, created_at timestamptz);

  insert into public.solvents (id, name, cas_number, formula, molecular_weight, created_at)
  select id, name, cas_number, formula, molecular_weight, created_at
  from jsonb_to_recordset(snapshot->'solvents') as source(
    id uuid, name text, cas_number text, formula text, molecular_weight text, created_at timestamptz
  );

  insert into public.inventory (id, room_id, solvent_id, amount, opening_amount, opened_at, last_updated)
  select id, room_id, solvent_id, amount, amount, captured_at, last_updated
  from jsonb_to_recordset(snapshot->'inventory') as source(
    id uuid, room_id uuid, solvent_id uuid, amount numeric, last_updated timestamptz
  );

  insert into public.legacy_inventory_logs (id, inventory_id, change_amount, user_name, created_at)
  select id, inventory_id, change_amount, user_name, created_at
  from jsonb_to_recordset(snapshot->'inventory_logs') as source(
    id uuid, inventory_id uuid, change_amount numeric, user_name text, created_at timestamptz
  );
end;
$$;

select
  (select count(*) from public.rooms) as rooms,
  (select count(*) from public.solvents) as solvents,
  (select count(*) from public.inventory) as inventory,
  (select count(*) from public.legacy_inventory_logs) as legacy_history;

commit;
