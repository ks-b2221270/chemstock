-- Uses the fixture created in verify_inventory_commands.py and rolls back all changes.
begin;
do $$
declare
  stock uuid := '00000000-0000-0000-0000-000000000201';
  jobs jsonb;
begin
  update private.email_notification_config set enabled = true, enabled_at = now(),
    sender_email = 'sender@example.org', recipient_email = 'admin@example.org',
    sender_confirmed_at = now(), recipient_confirmed_at = now();
  update public.inventory set amount = 79 where id = stock;
  assert (select count(*) from public.notifications) = 0;
  update public.inventory set amount = 81 where id = stock;
  update public.inventory set amount = 85 where id = stock;
  assert (select count(*) from public.notifications) = 1;
  assert public.email_worker_claim(10) = '[]'::jsonb;
  jobs := public.email_worker_claim(10, true);
  assert jsonb_array_length(jobs) = 1;
  assert jobs->0->>'eventType' = 'designated_quantity_approaching';
  assert jobs->0->>'eventRatio' = '0.81';
  assert public.email_worker_claim(10, true) = '[]'::jsonb;
  update public.inventory set amount = 100 where id = stock;
  assert (select count(*) from public.notifications) = 2;
  jobs := public.email_worker_claim(10, true);
  assert jsonb_array_length(jobs) = 1;
  assert jobs->0->>'eventType' = 'designated_quantity_exceeded';
  assert jobs->0->>'eventRatio' = '1';
  update public.inventory set amount = 90 where id = stock;
  assert (select count(*) from public.notifications) = 2;
  update public.inventory set amount = 70 where id = stock;
  update public.inventory set amount = 99.96 where id = stock;
  assert (select count(*) from public.notifications) = 3;
  jobs := public.email_worker_claim(10, true);
  assert exists (select 1 from jsonb_array_elements(jobs) j where j->>'eventRatio' = '0.9996');
  update public.settings set value = '0.6' where key = 'warning_ratio';
  update public.inventory set amount = 75 where id = stock;
  assert (select count(*) from public.notifications) = 3;
end;
$$;
rollback;

-- A delivery beyond the old numeric(10, 3) limit must not block the next item.
begin;
do $$
declare
  jobs jsonb;
  large_event uuid;
  next_event uuid;
begin
  update private.email_notification_config set enabled = true, enabled_at = now() - interval '1 minute',
    sender_email = 'sender@example.org', recipient_email = 'admin@example.org',
    sender_confirmed_at = now(), recipient_confirmed_at = now();
  insert into public.notifications (type, ratio, message, status, notified_at)
  values ('designated_quantity_exceeded', 10000000.1234, 'large event', 'resolved', now() - interval '1 second')
  returning id into large_event;
  insert into public.notifications (type, ratio, message)
  values ('designated_quantity_exceeded', 1.01234, 'next event')
  returning id into next_event;

  jobs := public.email_worker_claim(10, true);
  assert jsonb_array_length(jobs) = 2;
  assert exists (select from jsonb_array_elements(jobs) j
                 where j->>'notificationId' = large_event::text and j->>'eventRatio' = '10000000.1234');
  assert exists (select from jsonb_array_elements(jobs) j
                 where j->>'notificationId' = next_event::text and j->>'eventRatio' = '1.01234');
  assert (select event_ratio = 10000000.1234 from private.email_notification_deliveries
          where notification_id = large_event);
  assert public.email_worker_claim(10, true) = '[]'::jsonb;
end;
$$;
rollback;
