// ローカル Supabase（シード投入済み）に対して、実際にログインして画面を確かめる E2E テスト（#57・#74）。
// - flows: 在庫の操作を画面から実行する（npm run e2e）。データを書き換える
// - screens: 全画面を幅 375px で撮り、基準の画像と比べる（npm run e2e:screens）。読み取りだけ
// - bulk: 履歴 1 万件の DB で、画面を移るときに読む履歴の件数を数える（npm run e2e:bulk）。読み取りだけ
// 使い方は README の「画面を確認する」を参照。CI でも同じものを流す。
import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT || 3123);
// 画面比較では、ベースブランチのアプリ（別の作業ツリー）を起動して基準を撮る（#74）
const appDir = process.env.E2E_APP_DIR || ".";
const screensDir = process.env.SCREENS_DIR || "test-results/screens-baseline";

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results/e2e",
  snapshotPathTemplate: `${screensDir}/{arg}{ext}`,
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // スマホ前提の画面なので、幅 375px のモバイル表示で操作する
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "flows", testMatch: ["data-loading.spec.ts", "seed-operations.spec.ts"] },
    { name: "screens", testMatch: "screens.spec.ts" },
    // 履歴 1 万件を足した DB で、画面を移るときに読む履歴の件数を数える（npm run e2e:bulk。先に db:local:bulk-logs）
    { name: "bulk", testMatch: "bulk-logs.spec.ts" },
  ],
  webServer: {
    // ローカル Supabase の接続先と鍵を環境変数で渡して next dev を起動する（.env* は読まない）
    command: `node scripts/dev_local.mjs -p ${port}`,
    cwd: appDir,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
