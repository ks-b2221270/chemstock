// 履歴が 1 万件ある DB で、画面を移るときに読み込む履歴の件数を数える（#92）。DB は書き換えない。
// 先に `npm run db:local:bulk-logs` で履歴を足しておく（scripts/bulk_logs.sql）。終わったら `npm run db:local:reset`。
// 各画面は page.goto で開き直すので、共通データの読み込み（provider）も毎回数に入る。
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { LOCAL_ACCOUNTS, LOCAL_PASSWORD, localSupabaseEnv } from "../scripts/local-supabase-env.mjs";

type Role = keyof typeof LOCAL_ACCOUNTS;

const METHANOL = "40000000-0000-4000-8000-000000000001";
/** 1 画面で読み込んでよい履歴の上限。履歴の 1 ページ（20 件）とグラフの 1 ヶ月分（約 30 件）が収まる */
const MAX_LOGS_PER_SCREEN = 50;

const SCREENS: { name: string; path: string; admin?: boolean }[] = [
  { name: "ホーム", path: "/home" },
  { name: "在庫", path: "/inventory" },
  { name: "在庫一覧", path: "/inventory/list" },
  { name: "詳細", path: `/inventory/detail/${METHANOL}` },
  { name: "入出庫履歴", path: "/inventory/history" },
  { name: "グラフ（1ヶ月）", path: "/graph" },
  { name: "利用履歴分析", path: "/manage/admin/analysis", admin: true },
];

async function login(page: Page, role: Role) {
  await page.goto("/");
  await page.getByLabel("アカウントID").fill(LOCAL_ACCOUNTS[role].loginId);
  await page.getByLabel("パスワード").fill(LOCAL_PASSWORD);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.locator(".cs-tabbar")).toBeVisible();
  await page.waitForLoadState("networkidle");
}

/**
 * inventory_logs から返ってきた行の数を、リクエストの URL ごとに数える。
 * next dev では React の StrictMode が effect を 2 回実行し、同じ URL へのリクエストが 2 回出る（本番のビルドでは出ない）。
 * そのため、同じ URL は 1 回として数えた行数（unique）で判定し、そのままの合計（raw）も記録する。
 */
function countLogRows(page: Page) {
  const rowsByUrl = new Map<string, number[]>();
  page.on("response", async (response) => {
    if (!new URL(response.url()).pathname.startsWith("/rest/v1/inventory_logs")) return;
    const body = await response.json().catch(() => null);
    const rows = Array.isArray(body) ? body.length : body && typeof body === "object" ? 1 : 0;
    rowsByUrl.set(response.url(), [...(rowsByUrl.get(response.url()) ?? []), rows]);
  });
  return {
    reset: () => rowsByUrl.clear(),
    summary: () => {
      const all = [...rowsByUrl.values()];
      return {
        unique: all.reduce((sum, rows) => sum + Math.max(...rows), 0),
        raw: all.flat().reduce((sum, rows) => sum + rows, 0),
        requests: all.flat().length,
      };
    },
  };
}

test("DB に履歴が 1 万件以上入っている", async () => {
  const env = localSupabaseEnv();
  const service = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { count } = await service.from("inventory_logs").select("id", { count: "exact", head: true }).throwOnError();
  expect(count, "先に npm run db:local:bulk-logs を実行する").toBeGreaterThanOrEqual(10_000);
});

for (const role of ["lab", "global_admin"] as const) {
  test(`主要な画面を移っても、読み込む履歴は 1 画面 ${MAX_LOGS_PER_SCREEN} 件以内（${role}）`, async ({ page }) => {
    await login(page, role);
    const counter = countLogRows(page);
    const results: { screen: string; unique: number; raw: number; requests: number }[] = [];
    for (const screen of SCREENS.filter((item) => !item.admin || role !== "lab")) {
      counter.reset();
      await page.goto(screen.path);
      await expect(page.locator(".cs-tabbar")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page.getByText(/読み込み中…/)).toHaveCount(0);
      if (screen.path.startsWith("/inventory/detail/")) {
        // 1 万件を読まずに、件数だけを数えて表示している
        await expect(page.getByRole("button", { name: /すべて見る（\d{4,}件）/ })).toBeVisible();
      }
      results.push({ screen: screen.name, ...counter.summary() });
    }
    console.log(`[${role}] 画面ごとに読み込んだ履歴の行数\n${results.map((item) => `  ${item.screen}: ${item.unique} 行（重複を含む合計 ${item.raw} 行・${item.requests} リクエスト）`).join("\n")}`);
    for (const item of results) expect.soft(item.unique, `${role} / ${item.screen}`).toBeLessThanOrEqual(MAX_LOGS_PER_SCREEN);
  });
}
