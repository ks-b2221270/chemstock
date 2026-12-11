// 全画面を幅 375px で撮り、基準の画像と比べる（#74）。データは書き換えない。
// 画面の分割（#58）の前後で見た目が変わらないことを確かめるために使う。
// CI では、ベースブランチのアプリで基準を撮り（--update-snapshots=all）、PR のアプリで撮って比べる。
// 手元で比べるときの手順は README の「画面を確認する」を参照。
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { LOCAL_ACCOUNTS, LOCAL_PASSWORD, localSupabaseEnv } from "../scripts/local-supabase-env.mjs";

const env = localSupabaseEnv();
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const METHANOL = "40000000-0000-4000-8000-000000000001";

type Role = keyof typeof LOCAL_ACCOUNTS;
type Screen = { name: string; path?: string; open?: (page: Page) => Promise<void> };

// 撮るたびに変わる部分（最終更新の時刻）と、本番に出ない next dev の開発モード表示を隠す
const HIDE = "e2e/screens-hide.css";

async function login(page: Page, role: Role) {
  await page.goto("/");
  await page.getByLabel("アカウントID").fill(LOCAL_ACCOUNTS[role].loginId);
  await page.getByLabel("パスワード").fill(LOCAL_PASSWORD);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.locator(".cs-tabbar")).toBeVisible();
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".cs-tabbar")).toBeVisible();
  await expect(page.getByText("読み込み中…")).toHaveCount(0);
}

async function screensFor(): Promise<Screen[]> {
  // 記録の編集は、メタノールの最新の有効な記録で撮る（シードで決まる）
  const { data: log } = await db.from("inventory_logs").select("id").eq("inventory_id", METHANOL).eq("status", "active")
    .order("occurred_at", { ascending: false }).limit(1).single().throwOnError();
  return [
    { name: "home", path: "/home" },
    { name: "inventory", path: "/inventory" },
    { name: "inventory-list", path: "/inventory/list" },
    { name: "inventory-detail", path: `/inventory/detail/${METHANOL}` },
    { name: "inventory-history", path: "/inventory/history" },
    { name: "inventory-history-edit", path: `/inventory/history/${log.id}/edit` },
    { name: "inventory-history-recalculated", path: "/inventory/history/recalculated" },
    { name: "inventory-adjust", path: "/inventory/adjust" },
    {
      name: "inventory-action-add",
      open: async (page) => {
        await page.goto("/inventory/adjust");
        await settle(page);
        await page.locator(".cs-solvent-choice", { hasText: "メタノール" }).click();
        await expect(page).toHaveURL(/\/inventory\/action\/add/);
      },
    },
    {
      name: "inventory-action-confirm",
      open: async (page) => {
        await page.goto("/inventory/adjust");
        await settle(page);
        await page.locator(".cs-solvent-choice", { hasText: "メタノール" }).click();
        await page.getByRole("button", { name: "使用する" }).click();
        await page.getByLabel("数量", { exact: true }).fill("2");
        await page.getByLabel(/実操作者名/).fill("画面比較");
        await page.getByRole("button", { name: "確認へ" }).click();
        await expect(page).toHaveURL(/\/confirm/);
      },
    },
    { name: "inventory-complete", path: "/inventory/complete" },
    { name: "graph", path: "/graph" },
    { name: "manage", path: "/manage" },
    { name: "manage-types", path: "/manage/types" },
    { name: "manage-types-new", path: "/manage/types/new" },
    { name: "manage-admin", path: "/manage/admin" },
    { name: "manage-admin-notifications", path: "/manage/admin/notifications" },
    { name: "manage-admin-designated-quantity", path: "/manage/admin/designated-quantity" },
    { name: "manage-admin-analysis", path: "/manage/admin/analysis" },
    { name: "manage-admin-master", path: "/manage/admin/master" },
    { name: "manage-admin-settings", path: "/manage/admin/settings" },
  ];
}

const roles: Role[] = ["lab", "solvent_room_admin", "global_admin"];

for (const role of roles) {
  test(`全画面の見た目（${role}）`, async ({ page }) => {
    await login(page, role);
    for (const screen of await screensFor()) {
      if (screen.open) await screen.open(page);
      else await page.goto(screen.path!);
      await settle(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      // 1 画面の差で止めず、全画面を撮ってから失敗をまとめて報告する
      await expect.soft(page, `${role} / ${screen.name}`).toHaveScreenshot(`${role}-${screen.name}.png`, {
        fullPage: true,
        stylePath: HIDE,
        animations: "disabled",
      });
    }
  });
}
