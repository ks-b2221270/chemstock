// ローカル Supabase（`supabase start`）の接続先と鍵を、`supabase status` から読み取る（#57）。
// .env ファイルは読まない・書かない。鍵は画面やログに出さず、子プロセスの環境変数として渡すだけにする。
import { execFileSync } from "node:child_process";
import { loginEmail } from "../lib/login-email.mjs";

export function localSupabaseEnv() {
  let status;
  try {
    status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    throw new Error("ローカル Supabase が起動していません。先に `npm run db:local:start` を実行してください。");
  }
  const url = status.API_URL;
  const publishableKey = status.PUBLISHABLE_KEY || status.ANON_KEY;
  const serviceRoleKey = status.SERVICE_ROLE_KEY || status.SECRET_KEY;
  if (!url || !publishableKey || !serviceRoleKey) throw new Error("supabase status から接続先と鍵を読み取れませんでした。");
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(new URL(url).origin)) throw new Error("ローカル以外の接続先には使えません。");
  return {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
  };
}

// シード（supabase/seed.sql）で作るログイン用アカウント。パスワードはローカル専用の固定値
// email は Auth のメールアドレス（ログイン ID から決まる。#98）。accounts.email の連絡先とは別
export const LOCAL_PASSWORD = "chemstock-local";
export const LOCAL_ACCOUNTS = {
  lab: { loginId: "test-lab", email: loginEmail("test-lab") },
  solvent_room_admin: { loginId: "test-solvent-admin", email: loginEmail("test-solvent-admin") },
  global_admin: { loginId: "test-admin", email: loginEmail("test-admin") },
};
