// ログイン ID から、Supabase Auth のメールアドレスを決める（#98）。
// アプリ（lib/account-login.ts）・スクリプト・シード（supabase/seed.sql）で同じ結果になるようにする。
// ログイン ID は大小文字を区別し、どんな文字も使える。Auth のメールアドレスは小文字にそろえられ、ローカル部は 64 文字までなので、
// ログイン ID をそのまま使わずに SHA-256 の先頭 40 桁（160 ビット）から作る。ドメインは配信されない予約済みの .invalid。
import { createHash } from "node:crypto";

export const LOGIN_EMAIL_DOMAIN = "accounts.chemstock.invalid";

/**
 * @param {string} loginId 前後の空白を除いたログイン ID（accounts.login_id と同じ値）
 * @returns {string}
 */
export function loginEmail(loginId) {
  return `id-${createHash("sha256").update(loginId, "utf8").digest("hex").slice(0, 40)}@${LOGIN_EMAIL_DOMAIN}`;
}
