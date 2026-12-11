// シードの DB に実際にログインし、在庫の 5 操作（記録・取消・訂正・下限値変更・利用停止）を画面から実行する（#57）。
// 各操作のあと、在庫・履歴・監査ログが DB で更新されたことを確かめる。3 ロールの表示も見る。
// データを書き換えるので、実行前に `npm run db:local:reset` でシード直後の状態にしておく。
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { LOCAL_ACCOUNTS, LOCAL_PASSWORD, localSupabaseEnv } from "../scripts/local-supabase-env.mjs";

const env = localSupabaseEnv();
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const STOCK = {
  methanol: "40000000-0000-4000-8000-000000000001",
  ethanol: "40000000-0000-4000-8000-000000000002",
  acetone: "40000000-0000-4000-8000-000000000003",
  toluene: "40000000-0000-4000-8000-000000000004",
};
const OPERATOR = "E2E 学生";

type Role = keyof typeof LOCAL_ACCOUNTS;

async function login(page: Page, role: Role) {
  await page.goto("/");
  await page.getByLabel("アカウントID").fill(LOCAL_ACCOUNTS[role].loginId);
  await page.getByLabel("パスワード").fill(LOCAL_PASSWORD);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.locator(".cs-tabbar")).toBeVisible();
  await expect(page.getByText("読み込み中…")).toHaveCount(0);
}

async function shot(page: Page, name: string) {
  // next dev の開発モード表示（左下の丸）は本番に出ず、下部タブに重なるので撮影時だけ隠す
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });
}

async function stockRow(id: string) {
  const { data, error } = await db.from("inventory").select("amount, low_stock_threshold, is_active").eq("id", id).single();
  if (error) throw error;
  return { amount: Number(data.amount), threshold: data.low_stock_threshold == null ? null : Number(data.low_stock_threshold), active: data.is_active };
}

async function auditCount(targetId: string, action: string) {
  const { data, error } = await db.from("operation_audits").select("id, operator_name").eq("target_id", targetId).eq("action", action);
  if (error) throw error;
  return data.filter((row) => row.operator_name === OPERATOR).length;
}

async function recordUse(page: Page, solventName: string, amount: string) {
  await page.goto("/inventory/adjust");
  await page.locator(".cs-solvent-choice", { hasText: solventName }).click();
  await page.getByRole("button", { name: "使用する" }).click();
  await page.getByLabel("数量", { exact: true }).fill(amount);
  await page.getByLabel(/実操作者名/).fill(OPERATOR);
  await page.getByRole("button", { name: "確認へ" }).click();
  await page.getByRole("button", { name: "実行する" }).click();
  await expect(page).toHaveURL(/\/inventory\/complete$/);
}

async function fillReason(page: Page, reason: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/実操作者名/).fill(OPERATOR);
  await dialog.getByLabel(/理由/).fill(reason);
  return dialog;
}

test.describe.configure({ mode: "serial" });

test("研究室ユーザー: 5 操作を画面から実行し、在庫・履歴・監査が更新される", async ({ page }) => {
  await login(page, "lab");
  await shot(page, "lab-home");

  // 自室（山田研）の在庫だけが見える
  await page.goto("/inventory");
  await expect(page.locator(".cs-stock-list")).toContainText("メタノール");
  await expect(page.locator(".cs-stock-list")).not.toContainText("ヘキサン");
  await shot(page, "lab-inventory");

  // 1. 記録（エタノールを 1 L 使用）
  const ethanolBefore = (await stockRow(STOCK.ethanol)).amount;
  await recordUse(page, "エタノール", "1");
  await shot(page, "lab-record-complete");
  expect((await stockRow(STOCK.ethanol)).amount).toBe(ethanolBefore - 1);
  const { data: recorded } = await db.from("inventory_logs").select("id, change_amount, status")
    .eq("inventory_id", STOCK.ethanol).eq("operator_name", OPERATOR).single().throwOnError();
  expect(Number(recorded.change_amount)).toBe(-1);

  // 2. 取消（いま記録した 1 件）
  await page.goto("/inventory/history");
  const recordedRow = page.locator(".cs-log-list > li").filter({ hasText: "エタノール" }).filter({ hasText: OPERATOR });
  await recordedRow.getByRole("button", { name: "取消" }).click();
  await fillReason(page, "E2E の取消");
  await shot(page, "lab-cancel-dialog");
  await page.getByRole("button", { name: "記録を取り消す" }).click();
  await expect(page).toHaveURL(/\/inventory\/history\/recalculated$/);
  expect((await stockRow(STOCK.ethanol)).amount).toBe(ethanolBefore);
  const { data: cancelled } = await db.from("inventory_logs").select("status").eq("id", recorded.id).single().throwOnError();
  expect(cancelled.status).toBe("cancelled");
  expect(await auditCount(recorded.id, "cancel")).toBe(1);

  // 3. 訂正（メタノールの最新の使用 2.50 L を 2.00 L に直す）
  const methanolBefore = (await stockRow(STOCK.methanol)).amount;
  await page.goto("/inventory/history");
  const editLink = page.locator(".cs-log-list > li").filter({ hasText: "メタノール" }).getByRole("link", { name: "編集" }).first() // 最新の有効な記録（取消済みには編集がない）;
  const logId = (await editLink.getAttribute("href"))!.split("/")[3];
  await editLink.click();
  await page.getByLabel("数量", { exact: true }).fill("2");
  await page.getByLabel(/今回の実操作者名/).fill(OPERATOR);
  await page.getByLabel(/変更理由/).fill("E2E の訂正");
  await page.getByRole("button", { name: "確認して保存" }).click();
  await shot(page, "lab-correct-dialog");
  await page.getByRole("dialog").getByRole("button", { name: "変更を保存" }).click();
  await expect(page).toHaveURL(/\/inventory\/history\/recalculated$/);
  expect((await stockRow(STOCK.methanol)).amount).toBe(methanolBefore + 0.5);
  const { data: corrected } = await db.from("inventory_logs").select("change_amount").eq("id", logId).single().throwOnError();
  expect(Number(corrected.change_amount)).toBe(-2);
  const { data: correctAudits } = await db.from("operation_audits").select("id").eq("target_id", logId).eq("action", "correct").throwOnError();
  expect(correctAudits).toHaveLength(1);

  // 4. 下限値の変更（アセトン 5.00 L → 1.50 L）
  await page.goto(`/inventory/detail/${STOCK.acetone}`);
  await page.getByRole("button", { name: "変更", exact: true }).click();
  const thresholdDialog = await fillReason(page, "E2E の下限値見直し");
  await thresholdDialog.getByLabel(/下限値/).fill("1.5");
  await shot(page, "lab-threshold-dialog");
  await thresholdDialog.getByRole("button", { name: "変更を保存" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await stockRow(STOCK.acetone)).threshold).toBe(1.5);
  expect(await auditCount(STOCK.acetone, "threshold")).toBe(1);

  // 5. 利用停止（トルエンを使い切ってから停止する）
  await recordUse(page, "トルエン", String((await stockRow(STOCK.toluene)).amount));
  expect((await stockRow(STOCK.toluene)).amount).toBe(0);
  await page.goto("/manage/types");
  await page.locator("li", { hasText: "トルエン" }).getByRole("button", { name: "利用停止" }).click();
  await fillReason(page, "E2E の使用終了");
  await shot(page, "lab-deactivate-dialog");
  await page.getByRole("dialog").getByRole("button", { name: "利用停止する" }).click();
  await expect(page.locator("li", { hasText: "トルエン" })).toContainText("利用停止中");
  await shot(page, "lab-deactivated");
  const toluene = await stockRow(STOCK.toluene);
  expect(toluene).toMatchObject({ active: false, amount: 0 }); // 行は残る（物理削除しない）
  expect(await auditCount(STOCK.toluene, "deactivate")).toBe(1);
});

test("溶媒庫管理: 指定数量の超過と未確認の通知が見える", async ({ page }) => {
  await login(page, "solvent_room_admin");
  await expect(page.locator(".cs-dq-status-row").first()).toContainText("指定数量");
  await expect(page.locator(".cs-dq-status-notice")).toBeVisible();
  await shot(page, "solvent-admin-home");
  await page.goto("/manage/admin/designated-quantity");
  await expect(page.getByText("溶媒庫 合算倍率")).toBeVisible();
  await expect(page.locator(".cs-dq")).toHaveClass(/cs-dq-exceeded/);
  await shot(page, "solvent-admin-designated-quantity");
});

test("全体管理者: 研究室を選んでほかの研究室の在庫を見られる", async ({ page }) => {
  await login(page, "global_admin");
  await shot(page, "global-admin-home");
  await page.goto("/inventory");
  await page.getByLabel("対象研究室").selectOption({ label: "鈴木研" });
  await expect(page.locator(".cs-stock-list")).toContainText("ヘキサン");
  await shot(page, "global-admin-inventory-suzuki");
});
