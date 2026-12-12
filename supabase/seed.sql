-- ローカル開発用の合成データ（`supabase db reset` で自動投入）。
-- 本番・共有の開発プロジェクトには流さない（`db push` は既定でシードを含めない）。
-- パスワードはローカル専用の固定値。README の「ローカルで画面を確認する」を参照。
--
-- 内容: 研究室 2 つ（山田研・鈴木研）、溶媒 5 種、在庫 6 件、約 45 日分の入出庫履歴。
-- 在庫の増減はアプリと同じ Command RPC（public.inventory_command）で入れるので、
-- 在庫量・履歴・Command 記録・指定数量の通知が実運用と同じ形でそろう。

-- 1. ログイン用アカウント（Auth ユーザーと accounts）
with seed_users (id, email, login_id, role, room_id) as (
  values
    ('20000000-0000-4000-8000-000000000001'::uuid, 'test-lab@chemstock.test', 'test-lab', 'lab', '10000000-0000-4000-8000-000000000001'::uuid),
    ('20000000-0000-4000-8000-000000000002'::uuid, 'test-solvent-admin@chemstock.test', 'test-solvent-admin', 'solvent_room_admin', '10000000-0000-4000-8000-000000000001'::uuid),
    ('20000000-0000-4000-8000-000000000003'::uuid, 'test-admin@chemstock.test', 'test-admin', 'global_admin', null::uuid)
)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated',
  -- Auth のメールアドレスはログイン ID から決める（lib/login-email.mjs と同じ式。#98）。email は accounts の任意の連絡先
  'id-' || left(encode(extensions.digest(login_id, 'sha256'), 'hex'), 40) || '@accounts.chemstock.invalid',
  extensions.crypt('chemstock-local', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"],"chemstock_test_account":true}'::jsonb, '{}'::jsonb, now(), now(),
  '', '', '', '', '', '', '', ''
from seed_users;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text,
  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users
where id in ('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003');

insert into public.rooms (id, name) values
  ('10000000-0000-4000-8000-000000000001', '山田研'),
  ('10000000-0000-4000-8000-000000000002', '鈴木研');

insert into public.accounts (id, room_id, login_id, role, email) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'test-lab', 'lab', 'test-lab@chemstock.test'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'test-solvent-admin', 'solvent_room_admin', 'test-solvent-admin@chemstock.test'),
  ('20000000-0000-4000-8000-000000000003', null, 'test-admin', 'global_admin', 'test-admin@chemstock.test');

-- 2. 溶媒マスタ（指定数量は合成値。実運用では承認済みの値を管理画面から登録する）
insert into public.solvents (id, name, cas_number, formula, molecular_weight, designated_quantity) values
  ('30000000-0000-4000-8000-000000000001', 'メタノール', '67-56-1', 'CH₄O', '32.04', 400),
  ('30000000-0000-4000-8000-000000000002', 'エタノール', '64-17-5', 'C₂H₆O', '46.07', 400),
  ('30000000-0000-4000-8000-000000000003', 'アセトン', '67-64-1', 'C₃H₆O', '58.08', 400),
  ('30000000-0000-4000-8000-000000000004', 'トルエン', '108-88-3', 'C₇H₈', '92.14', 200),
  ('30000000-0000-4000-8000-000000000005', 'ヘキサン', '110-54-3', 'C₆H₁₄', '86.18', 200);

-- 3. 在庫（45 日前に開始した残量。現在量は下の履歴で決まる）
insert into public.inventory (id, room_id, solvent_id, amount, opening_amount, opened_at, low_stock_threshold) values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 40, 40, now() - interval '45 days', 5),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 25, 25, now() - interval '45 days', 5),
  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 8, 8, now() - interval '45 days', 5),
  ('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004', 1.5, 1.5, now() - interval '45 days', 3),
  ('40000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 25, 25, now() - interval '45 days', 4),
  ('40000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', 180, 180, now() - interval '45 days', 20);

-- 4. 入出庫の履歴（アプリと同じ Command で記録する）
create function pg_temp.seed_command(p_account uuid, p_operation text, p_target uuid, p_payload jsonb)
returns jsonb
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_account, 'role', 'authenticated')::text, false);
  return public.inventory_command(p_operation, p_target, p_payload, gen_random_uuid());
end;
$$;

create function pg_temp.seed_movement(p_account uuid, p_inventory uuid, p_amount numeric, p_days_ago numeric, p_operator text, p_purpose text default null)
returns jsonb
language sql
as $$
  select pg_temp.seed_command(p_account, 'movement', p_inventory, jsonb_build_object(
    'changeAmount', p_amount, 'operatorName', p_operator, 'purpose', p_purpose,
    'occurredAt', now() - make_interval(secs => (p_days_ago * 86400)::double precision)
  ));
$$;

do $$
declare
  lab constant uuid := '20000000-0000-4000-8000-000000000001';
  admin constant uuid := '20000000-0000-4000-8000-000000000003';
  v_log uuid;
begin
  -- 山田研 メタノール: 毎週使用し、途中で 1 回入庫（40 → 32.50 L）
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', -2.5, 40, '学生A', '合成');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', -2.5, 33, '学生B', '合成');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', -2.5, 26, '学生A', '合成');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', 10, 20, '学生C', '購入分の入庫');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', -2.5, 19, '学生A', '合成');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', -2.5, 12, '学生B', '合成');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', -2.5, 5, '学生A', '合成');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000001', -2.5, 2, '学生B', '合成');
  -- 山田研 エタノール（25 → 18.00 L）
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000002', -2, 30, '学生A', '洗浄');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000002', -2, 21, '学生A', '洗浄');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000002', -2, 14, '学生B', '洗浄');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000002', 3, 10, '学生C', '購入分の入庫');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000002', -2, 7, '学生A', '洗浄');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000002', -2, 3, '学生B', '洗浄');
  -- 山田研 アセトン: 下限値（5 L）を下回る（8 → 2.00 L）。二重に記録した入庫を取り消した履歴も 1 件入れる
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000003', -1, 35, '学生B', '実験');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000003', -1, 28, '学生B', '実験');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000003', -1, 21, '学生A', '実験');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000003', -1, 14, '学生B', '実験');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000003', -1, 4, '学生A', '実験');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000003', -1, 1, '学生B', '実験');
  perform pg_temp.seed_movement(lab, '40000000-0000-4000-8000-000000000003', 3, 0.5, '学生C', '購入分の入庫');
  select id into v_log from public.inventory_logs
   where inventory_id = '40000000-0000-4000-8000-000000000003' and change_amount = 3;
  perform pg_temp.seed_command(lab, 'cancel', v_log, jsonb_build_object('operatorName', '学生C', 'reason', '同じ入庫を二重に記録した'));
  -- トルエン（山田研）は履歴なし → 予測なしの表示を確認できる
  -- 鈴木研 メタノール（25 → 21.00 L）
  perform pg_temp.seed_movement(admin, '40000000-0000-4000-8000-000000000005', -2, 20, '鈴木研 学生', '抽出');
  perform pg_temp.seed_movement(admin, '40000000-0000-4000-8000-000000000005', -2, 8, '鈴木研 学生', '抽出');
  -- 鈴木研 ヘキサン: 斗缶で入出庫（180 → 180.00 L）。全室合算で指定数量の 1 倍を超え、通知が出る
  perform pg_temp.seed_movement(admin, '40000000-0000-4000-8000-000000000006', 18, 15, '鈴木研 学生', '斗缶 1 缶の入庫');
  perform pg_temp.seed_movement(admin, '40000000-0000-4000-8000-000000000006', -18, 6, '鈴木研 学生', 'カラム');
  perform set_config('request.jwt.claims', '', false);
end;
$$;
