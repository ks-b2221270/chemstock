-- Prepare the DX schema in the existing legacy database.
-- Default: roll back every change. To commit, pass -v apply=true after rehearsal.
\set ON_ERROR_STOP on
\if :{?apply}
\else
\set apply false
\endif

begin;
set local lock_timeout = '5s';

lock table public.rooms, public.solvents, public.inventory, public.inventory_logs
  in access exclusive mode;

do $$
declare
  legacy_tables oid[] := array[
    'public.rooms'::regclass, 'public.solvents'::regclass,
    'public.inventory'::regclass, 'public.inventory_logs'::regclass
  ];
begin
  if to_regnamespace('chemstock_legacy') is not null
    or to_regnamespace('private') is not null
    or to_regclass('public.accounts') is not null
    or to_regclass('public.notifications') is not null
    or to_regclass('supabase_migrations.schema_migrations') is not null
  then
    raise exception 'Expected the original ChemStock schema, with no migration history';
  end if;

  if exists (
    select 1 from pg_constraint
    where confrelid = any(legacy_tables) and conrelid <> all(legacy_tables)
  ) or exists (
    select 1 from pg_depend d join pg_rewrite r on d.objid = r.oid
    where d.classid = 'pg_rewrite'::regclass and d.refclassid = 'pg_class'::regclass
      and d.refobjid = any(legacy_tables)
  ) or exists (
    select 1 from pg_trigger where tgrelid = any(legacy_tables) and not tgisinternal
  ) or exists (
    select 1 from pg_publication_tables
    where schemaname = 'public' and tablename in ('rooms','solvents','inventory','inventory_logs')
  ) or exists (
    select 1 from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
  ) or to_regclass('cron.job') is not null
  then
    raise exception 'Legacy tables have external dependencies that require review';
  end if;

  if exists (select 1 from public.inventory where amount <> round(amount, 2)) then
    raise exception 'Legacy inventory amount would lose precision';
  end if;
end;
$$;

create schema chemstock_legacy;
revoke all on schema chemstock_legacy from public, anon, authenticated, service_role;
alter table public.rooms set schema chemstock_legacy;
alter table public.solvents set schema chemstock_legacy;
alter table public.inventory set schema chemstock_legacy;
alter table public.inventory_logs set schema chemstock_legacy;
revoke all on all tables in schema chemstock_legacy from public, anon, authenticated, service_role;

\ir ../migrations/20260929000000_core_schema.sql
\ir ../migrations/20260929010000_designated_quantity.sql
\ir ../migrations/20260929020000_inventory_commands.sql
\ir ../migrations/20260929030000_admin_overview.sql
\ir ../migrations/20260929040000_notification_command.sql
\ir ../migrations/20260929050000_email_delivery.sql
\ir ../migrations/20261003000000_release_queries.sql
\ir ../migrations/20261003010000_release_management.sql
\ir ../migrations/20261208000000_legacy_inventory_logs.sql

insert into public.rooms (id, name, created_at)
select id, name, created_at from chemstock_legacy.rooms;

insert into public.solvents (id, name, cas_number, formula, molecular_weight, created_at)
select id, name, cas_number, formula, molecular_weight, created_at from chemstock_legacy.solvents;

insert into public.inventory (id, room_id, solvent_id, amount, opening_amount, opened_at, last_updated)
select id, room_id, solvent_id, amount, amount, now(), last_updated from chemstock_legacy.inventory;

insert into public.legacy_inventory_logs (id, inventory_id, change_amount, user_name, created_at)
select id, inventory_id, change_amount, user_name, created_at from chemstock_legacy.inventory_logs;

do $$
begin
  if exists (
    select 1 from chemstock_legacy.rooms old
    full join public.rooms new on old.id = new.id
    where old.id is null or new.id is null
      or (old.name, old.created_at) is distinct from (new.name, new.created_at)
  ) or exists (
    select 1 from chemstock_legacy.solvents old
    full join public.solvents new on old.id = new.id
    where old.id is null or new.id is null
      or (old.name, old.cas_number, old.formula, old.molecular_weight, old.created_at)
        is distinct from (new.name, new.cas_number, new.formula, new.molecular_weight, new.created_at)
  ) or exists (
    select 1 from chemstock_legacy.inventory old
    full join public.inventory new on old.id = new.id
    where old.id is null or new.id is null
      or (old.room_id, old.solvent_id, old.amount, old.amount, old.last_updated)
        is distinct from (new.room_id, new.solvent_id, new.amount, new.opening_amount, new.last_updated)
  ) or exists (
    select 1 from chemstock_legacy.inventory_logs old
    full join public.legacy_inventory_logs new on old.id = new.id
    where old.id is null or new.id is null
      or (old.inventory_id, old.change_amount, old.user_name, old.created_at)
        is distinct from (new.inventory_id, new.change_amount, new.user_name, new.created_at)
  ) then
    raise exception 'Legacy rows differ from the DX import';
  end if;
end;
$$;

select
  (select count(*) from public.rooms) as rooms,
  (select count(*) from public.solvents) as solvents,
  (select count(*) from public.inventory) as inventory,
  (select count(*) from public.legacy_inventory_logs) as legacy_history;

-- A wrong Auth UID or conflicting login aborts the entire cutover.
\if :{?admin_uid}
insert into public.accounts (id, login_id, role)
values (:'admin_uid'::uuid, 'chemstock-admin', 'global_admin')
returning login_id, role;
\endif

\if :apply
commit;
\else
rollback;
\endif
