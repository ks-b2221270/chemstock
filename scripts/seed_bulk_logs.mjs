// ローカル Supabase（シード投入済み）に入出庫の履歴を 1 万件足す（#92）。
// 使い方: npm run db:local:start → npm run db:local:reset → npm run db:local:bulk-logs → npm run e2e:bulk
// シードのデータを書き換えるので、終わったら `npm run db:local:reset` で元に戻す。
import { execFileSync } from "node:child_process";
import { join } from "node:path";

let status;
try {
  status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
} catch {
  throw new Error("ローカル Supabase が起動していません。先に `npm run db:local:start` を実行してください。");
}
const dbUrl = status.DB_URL;
if (!dbUrl || !["127.0.0.1", "localhost"].includes(new URL(dbUrl).hostname)) throw new Error("ローカル以外の DB には流せません。");

// psql は PATH か、検証スクリプトと同じ PG_BIN_DIR から使う
const psql = process.env.PG_BIN_DIR ? join(process.env.PG_BIN_DIR, "psql") : "psql";
execFileSync(psql, [dbUrl, "-X", "-q", "-f", "scripts/bulk_logs.sql"], { stdio: "inherit" });
