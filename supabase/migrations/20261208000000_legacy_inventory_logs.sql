create table public.legacy_inventory_logs (
  id uuid primary key,
  inventory_id uuid not null references public.inventory(id) on delete restrict,
  change_amount numeric not null,
  user_name text not null,
  created_at timestamptz not null
);
create index legacy_inventory_logs_inventory_created_idx
  on public.legacy_inventory_logs (inventory_id, created_at, id);

alter table public.legacy_inventory_logs enable row level security;
revoke all on public.legacy_inventory_logs from public, anon, authenticated, service_role;
grant select on public.legacy_inventory_logs to authenticated;

create policy legacy_inventory_logs_read_scoped on public.legacy_inventory_logs
  for select to authenticated
  using (exists (
    select 1 from public.inventory i where i.id = legacy_inventory_logs.inventory_id
  ));
