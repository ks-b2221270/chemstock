// データの取得の E2E。DB は書き換えない。
// - 共通データを取り直すきっかけ（#89）: 画面を移っただけでは共通データを取り直さず、フォーカスが戻ったときには取り直す
// - ログインの失敗（#98）: 存在しない ID と誤ったパスワードで応答が同じ
// - 訂正・取消の確認（#101）: 途中の残量が負にならない訂正・取消では注意を出さない（保存はしない）
// - 履歴のページング（#90）: 研究室ユーザーとして、件数を区切って続きを読んでも、全件を一度に読んだ結果と同じになる
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { LOCAL_ACCOUNTS, LOCAL_PASSWORD, localSupabaseEnv } from "../scripts/local-supabase-env.mjs";
import { readLogPage } from "../lib/supabase/inventory-logs";

async function loginAsLab(page: Page) {
  await page.goto("/");
  await page.getByLabel("アカウントID").fill(LOCAL_ACCOUNTS.lab.loginId);
  await page.getByLabel("パスワード").fill(LOCAL_PASSWORD);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.locator(".cs-tabbar")).toBeVisible();
  await expect(page.getByText("読み込み中…")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  // next dev の開発モード表示（左下の丸）は本番に出ず、下部タブの「ホーム」に重なってクリックを妨げるので隠す
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
}

/** 共通データ（provider がまとめて取得するもの）の取得先。画面ごとの取得（グラフの記録など）は含めない */
const COMMON_DATA_PATHS = [
  "/rest/v1/accounts", "/rest/v1/rooms", "/rest/v1/solvents", "/rest/v1/inventory",
  "/rest/v1/rpc/app_settings", "/rest/v1/rpc/inventory_forecasts",
  "/rest/v1/rpc/admin_overview", "/rest/v1/rpc/admin_email_status", "/rest/v1/rpc/admin_management",
];

/** Supabase の REST（テーブルと RPC）へのリクエストのパスを記録する */
function recordRestRequests(page: Page) {
  const paths: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/rest/v1/")) paths.push(pathname);
  });
  return paths;
}

test("存在しない ID と誤ったパスワードで、ログイン画面の応答が同じ（#98）", async ({ page }) => {
  const messages: string[] = [];
  for (const [loginId, password] of [["no-such-account", LOCAL_PASSWORD], [LOCAL_ACCOUNTS.lab.loginId, "wrong-password"]]) {
    await page.goto("/");
    await page.getByLabel("アカウントID").fill(loginId);
    await page.getByLabel("パスワード").fill(password);
    await page.getByRole("button", { name: "ログイン" }).click();
    const alert = page.getByText("ログインできませんでした。IDとパスワードを確認してください。");
    await expect(alert).toBeVisible();
    await expect(page).toHaveURL(/\/$|\/auth\/login/);
    messages.push(await alert.innerText());
  }
  expect(messages[0]).toBe(messages[1]);
});

test("画面を移っても共通データを取り直さず、フォーカスが戻ったら取り直す", async ({ page }) => {
  await loginAsLab(page);
  const requests = recordRestRequests(page);
  const tabs = page.getByRole("navigation", { name: "メインメニュー" });
  const route: [string, RegExp][] = [["在庫", /\/inventory$/], ["グラフ", /\/graph$/], ["管理", /\/manage$/], ["登録・使用", /\/inventory\/adjust$/], ["ホーム", /\/home$/]];
  for (const [name, url] of route) {
    await tabs.getByRole("link", { name }).click();
    await expect(page).toHaveURL(url);
    await page.waitForLoadState("networkidle");
  }
  // グラフは選んだ在庫の期間内の記録を自分で取得する（#91）ので、共通データの取得だけを数える
  expect(requests.filter((path) => COMMON_DATA_PATHS.includes(path)), "画面の移動だけで共通データを取り直している").toEqual([]);

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => requests.filter((path) => path === "/rest/v1/accounts").length, { message: "フォーカスが戻っても取り直していない" }).toBeGreaterThan(0);
});

test("履歴を件数で区切って続きを読んでも、全件を一度に読んだ結果と同じ順番になる", async () => {
  const env = localSupabaseEnv();
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: signInError } = await client.auth.signInWithPassword({ email: LOCAL_ACCOUNTS.lab.email, password: LOCAL_PASSWORD });
  expect(signInError).toBeNull();
  // RLS で研究室ユーザーには自室の在庫だけが見える
  const { data: stocks } = await client.from("inventory").select("id").throwOnError();
  const inventoryIds = (stocks || []).map((stock) => stock.id);
  const reader = client as unknown as Parameters<typeof readLogPage>[0];

  const all = await readLogPage(reader, { inventoryIds, limit: 1000, withTotal: true });
  expect(all.hasMore).toBe(false);
  expect(all.logs.length).toBeGreaterThan(3);
  expect(all.total).toBe(all.logs.length);

  const paged: string[] = [];
  let page = await readLogPage(reader, { inventoryIds, limit: 2 });
  paged.push(...page.logs.map((log) => log.id));
  while (page.hasMore) {
    page = await readLogPage(reader, { inventoryIds, limit: 2, after: page.logs[page.logs.length - 1] });
    paged.push(...page.logs.map((log) => log.id));
  }
  expect(paged).toEqual(all.logs.map((log) => log.id));
  // 新しい順に並んでいる
  const times = all.logs.map((log) => new Date(log.occurred_at).getTime());
  expect(times).toEqual([...times].sort((a, b) => b - a));
});

test("途中の残量が負にならない訂正・取消では、確認画面に注意を出さない（#101）", async ({ page }) => {
  const env = localSupabaseEnv();
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  await client.auth.signInWithPassword({ email: LOCAL_ACCOUNTS.lab.email, password: LOCAL_PASSWORD });
  // メタノール（シード）の最新の有効な記録。保存はしないので DB は変わらない
  const { data: log } = await client.from("inventory_logs").select("id").eq("inventory_id", "40000000-0000-4000-8000-000000000001").eq("status", "active")
    .order("occurred_at", { ascending: false }).limit(1).single().throwOnError();
  await loginAsLab(page);
  await page.goto(`/inventory/history/${log!.id}/edit`);
  await page.getByLabel(/今回の実操作者名/).fill("確認者");
  await page.getByLabel(/変更理由/).fill("確認");
  await page.getByRole("button", { name: "確認して保存" }).click();
  const confirm = page.getByRole("dialog", { name: "この内容で記録を変更しますか？" });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText("途中の残量を確かめています…")).toHaveCount(0);
  await expect(confirm.locator(".cs-midway-warning")).toHaveCount(0);
  await expect(confirm.getByText("途中の残量を確かめられませんでした")).toHaveCount(0);
  await confirm.getByRole("button", { name: "修正する" }).click();

  await page.getByRole("button", { name: "この記録を取り消す" }).click();
  const cancel = page.getByRole("dialog", { name: "取消確認" });
  await expect(cancel).toBeVisible();
  await expect(cancel.getByText("途中の残量を確かめています…")).toHaveCount(0);
  await expect(cancel.locator(".cs-midway-warning")).toHaveCount(0);
  await expect(cancel.getByText("途中の残量を確かめられませんでした")).toHaveCount(0);
});
