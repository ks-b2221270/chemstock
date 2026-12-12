// ローカル Supabase（シード投入済み）で、Auth のメールアドレスの移行（scripts/migrate_auth_emails.mjs）を確かめる（#98）。
// 使い方: npm run db:local:start → npm run db:local:reset → npm run verify:auth-migration
// シードの Auth ユーザーのメールアドレスを旧形式に戻してから移すので、終わったら `npm run db:local:reset` で元に戻す。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdir, rm } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { loginEmail } from "../lib/login-email.mjs";
import { LOCAL_ACCOUNTS, LOCAL_PASSWORD, localSupabaseEnv } from "./local-supabase-env.mjs";

const env = localSupabaseEnv();
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const service = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, options);
const accounts = Object.values(LOCAL_ACCOUNTS);
const step = async (name, fn) => { await fn(); console.log(`ok - ${name}`); };

async function authEmailOf(loginId) {
  const { data, error } = await service.from("accounts").select("id").eq("login_id", loginId).single();
  assert.ifError(error);
  const user = await service.auth.admin.getUserById(data.id);
  assert.ifError(user.error);
  return { id: data.id, email: user.data.user.email };
}
async function canSignIn(email) {
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
  const { error } = await client.auth.signInWithPassword({ email, password: LOCAL_PASSWORD });
  return !error;
}
const migrate = (...args) => execFileSync(process.execPath, ["scripts/migrate_auth_emails.mjs", "--local", ...args], { encoding: "utf8" });
const backups = async () => (await readdir(".")).filter((name) => /^auth-emails\.backup\..+\.json$/.test(name));

await step("シードの Auth のメールアドレスが、ログイン ID から決まる形になっている", async () => {
  for (const { loginId } of accounts) assert.equal((await authEmailOf(loginId)).email, loginEmail(loginId), loginId);
});

await step("旧形式のメールアドレスに戻すと、ログイン ID から決まるメールアドレスではログインできない", async () => {
  for (const { loginId } of accounts) {
    const { id } = await authEmailOf(loginId);
    const { error } = await service.auth.admin.updateUserById(id, { email: `${loginId}@chemstock.test`, email_confirm: true });
    assert.ifError(error);
    assert.equal(await canSignIn(loginEmail(loginId)), false, loginId);
  }
});

await step("既定（確認だけ）では何も変えない", async () => {
  const output = migrate();
  assert.match(output, /移す必要あり 3 件 \/ 問題 0 件/);
  assert.match(output, /確認だけを行いました/);
  for (const { loginId } of accounts) assert.equal((await authEmailOf(loginId)).email, `${loginId}@chemstock.test`);
  assert.deepEqual(await backups(), []);
});

await step("--apply で移すと、3 ロールでログインできる。変更前のメールアドレスを保存する", async () => {
  const output = migrate("--apply");
  assert.match(output, /3 件を移しました/);
  assert.doesNotMatch(output, /test-(lab|admin|solvent-admin)|@/, "ログイン ID とメールアドレスを出さない");
  const saved = await backups();
  assert.equal(saved.length, 1);
  await Promise.all(saved.map((name) => rm(name)));
  for (const { loginId } of accounts) {
    assert.equal((await authEmailOf(loginId)).email, loginEmail(loginId));
    assert.equal(await canSignIn(loginEmail(loginId)), true, loginId);
  }
});

await step("移した後にもう一度流しても、何も変えない", async () => {
  assert.match(migrate("--apply"), /移す必要はありません/);
  assert.deepEqual(await backups(), []);
});
