// ローカル Supabase（シード投入済み）に対して、実際にログインして画面を操作する E2E テスト（#57）。
// 使い方: npm run db:local:start（または db:local:reset）→ npm run e2e。CI でも同じものを流す。
import { defineConfig } from "@playwright/test";

const port = 3123;

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results/e2e",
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
  webServer: {
    // ローカル Supabase の接続先と鍵を環境変数で渡して next dev を起動する（.env* は読まない）
    command: `node scripts/dev_local.mjs -p ${port}`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
