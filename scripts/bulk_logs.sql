-- ローカル Supabase のシードに、入出庫の履歴を 1 万件足す（#92）。
-- 画面を移るときに読み込む履歴の件数を確かめるための検証用データ。本番・共有の DB には入れない。
-- 実行は scripts/seed_bulk_logs.mjs から（接続先がローカルであることを確かめてから流す）。
--
-- - アプリと同じ inventory_command で記録するので、在庫・履歴・監査ログの整合は保たれる
-- - 5 年分に散らすため、先に開封日を 5 年前に戻す（記録日時は開封日より前にできない）
-- - 6 つの在庫に順に、入庫 +0.5 と使用 −0.5 を組で記録する。現在量はシードのまま変わらない
\set ON_ERROR_STOP on

update public.inventory set opened_at = now() - interval '5 years 1 day';

do $$
declare
  admin constant uuid := '20000000-0000-4000-8000-000000000003';
  stocks constant uuid[] := array[
    '40000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000004',
    '40000000-0000-4000-8000-000000000005', '40000000-0000-4000-8000-000000000006'
  ]::uuid[];
  total constant integer := 10000;
  i integer;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin, 'role', 'authenticated')::text, true);
  for i in 0 .. total - 1 loop
    perform public.inventory_command('movement', stocks[(i / 2) % 6 + 1], jsonb_build_object(
      'changeAmount', case when i % 2 = 0 then 0.5 else -0.5 end,
      'operatorName', '負荷確認',
      'purpose', '1 万件の検証用',
      'occurredAt', now() - interval '5 years' * (1 - i::numeric / total) - interval '1 hour'
    ), gen_random_uuid());
  end loop;
end;
$$;

select count(*) as inventory_logs from public.inventory_logs;
