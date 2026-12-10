// ローカル Supabase に接続して `next dev` を起動する（#57）。
// 使い方: npm run dev:local（引数は next dev に渡る。例: npm run dev:local -- -p 3001）
// 接続先と鍵は環境変数で渡す。Next.js は起動時に設定済みの環境変数を .env* で上書きしないため、.env.local があってもローカル DB に向く。
import { spawn } from "node:child_process";
import { localSupabaseEnv } from "./local-supabase-env.mjs";

const env = { ...process.env, ...localSupabaseEnv() };
console.log(`ローカル Supabase（${env.NEXT_PUBLIC_SUPABASE_URL}）に接続して起動します。`);
const child = spawn("npx", ["next", "dev", ...process.argv.slice(2)], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
