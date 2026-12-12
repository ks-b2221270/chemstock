// 既存アカウントの Supabase Auth のメールアドレスを、ログイン ID から決まる形（lib/login-email.mjs）に移す（#98）。
// service role key を使う管理用スクリプト。Web アプリの実行環境では使わない。
//
// 使い方:
//   ローカル Supabase:        node scripts/migrate_auth_emails.mjs --local [--apply]
//   検証環境・本番:            CHEMSTOCK_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate_auth_emails.mjs [--apply]
// 既定は確認だけで、何も変えない。--apply を付けたときだけ変更する。
// 変更前の Auth のメールアドレスは、戻すために auth-emails.backup.<日時>.json（所有者だけが読める）に保存する。コミットしない。
// 画面とログには、アカウントの UUID と件数だけを出す（ログイン ID・メールアドレス・鍵は出さない）。
import { writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { loginEmail } from "../lib/login-email.mjs";
import { localSupabaseEnv } from "./local-supabase-env.mjs";

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
let url, serviceRoleKey;
if (args.has("--local")) {
  const env = localSupabaseEnv();
  url = env.NEXT_PUBLIC_SUPABASE_URL;
  serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
} else {
  url = process.env.CHEMSTOCK_SUPABASE_URL;
  serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) throw new Error("CHEMSTOCK_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を設定するか、--local を付けてください。");
}
const client = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });

async function checked(result, context) {
  if (result.error) throw new Error(`${context}に失敗しました（${result.error.code ?? result.error.status ?? "不明"}）`);
  return result.data;
}

async function readAccounts() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = await checked(await client.from("accounts").select("id, login_id").order("id").range(from, from + 999), "accounts の読み込み");
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function readAuthUsers() {
  const users = [];
  for (let page = 1; ; page += 1) {
    const data = await checked(await client.auth.admin.listUsers({ page, perPage: 1000 }), "Auth ユーザーの読み込み");
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

/** 移す必要のあるアカウントと、移せない問題を調べる */
async function plan() {
  const accounts = await readAccounts();
  const users = await readAuthUsers();
  const emailById = new Map(users.map((user) => [user.id, user.email?.toLowerCase() ?? ""]));
  const idByEmail = new Map(users.filter((user) => user.email).map((user) => [user.email.toLowerCase(), user.id]));
  const expectedOwners = new Map();
  const changes = [], problems = [];
  for (const account of accounts) {
    const expected = loginEmail(account.login_id.trim());
    if (account.login_id !== account.login_id.trim()) problems.push([account.id, "ログイン ID の前後に空白がある（ログインでは除かれるため一致しない）"]);
    if (expectedOwners.has(expected)) problems.push([account.id, `別のアカウント（${expectedOwners.get(expected)}）と同じメールアドレスになる`]);
    expectedOwners.set(expected, account.id);
    if (!emailById.has(account.id)) { problems.push([account.id, "同じ UUID の Auth ユーザーがない"]); continue; }
    if (emailById.get(account.id) === expected) continue;
    const owner = idByEmail.get(expected);
    if (owner && owner !== account.id) { problems.push([account.id, `移す先のメールアドレスを別の Auth ユーザー（${owner}）が使っている`]); continue; }
    changes.push({ id: account.id, expected, previous: emailById.get(account.id) });
  }
  return { accounts, changes, problems };
}

const before = await plan();
console.log(`アカウント ${before.accounts.length} 件 / 移す必要あり ${before.changes.length} 件 / 問題 ${before.problems.length} 件`);
for (const change of before.changes) console.log(`  移す: ${change.id}`);
for (const [id, reason] of before.problems) console.log(`  問題: ${id} … ${reason}`);
if (before.problems.length) {
  console.error("問題を解消してから実行してください。何も変更していません。");
  process.exit(1);
}
if (!apply) {
  console.log(before.changes.length ? "確認だけを行いました。移すときは --apply を付けて実行してください。" : "移す必要はありません。");
  process.exit(0);
}
if (!before.changes.length) {
  console.log("移す必要はありません。");
  process.exit(0);
}

const backupPath = `auth-emails.backup.${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
await writeFile(backupPath, `${JSON.stringify({ url: new URL(url).origin, accounts: before.changes.map(({ id, previous }) => ({ id, previousEmail: previous })) }, null, 2)}\n`, { mode: 0o600, flag: "wx" });
console.log(`変更前のメールアドレスを ${backupPath} に保存しました（コミットしない）。`);
for (const change of before.changes) {
  await checked(await client.auth.admin.updateUserById(change.id, { email: change.expected, email_confirm: true }), `${change.id} の更新`);
  console.log(`  移した: ${change.id}`);
}
const after = await plan();
if (after.changes.length || after.problems.length) {
  console.error(`移した後の確認で、移す必要あり ${after.changes.length} 件 / 問題 ${after.problems.length} 件が残りました。`);
  process.exit(1);
}
console.log(`${before.changes.length} 件を移しました。全アカウントがログイン ID から決まるメールアドレスになっています。`);
