// 共通データ（アカウント・研究室・溶媒・在庫・設定・予測）を取り直すきっかけの E2E（#89）。
// 画面を移っただけでは Supabase に問い合わせず、フォーカスが戻ったときには取り直すことを確かめる。DB は書き換えない。
import { expect, test, type Page } from "@playwright/test";
import { LOCAL_ACCOUNTS, LOCAL_PASSWORD } from "../scripts/local-supabase-env.mjs";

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

/** Supabase の REST（テーブルと RPC）へのリクエストのパスを記録する */
function recordRestRequests(page: Page) {
  const paths: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/rest/v1/")) paths.push(pathname);
  });
  return paths;
}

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
  expect(requests, "画面の移動だけで Supabase に問い合わせている").toEqual([]);

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => requests.filter((path) => path === "/rest/v1/accounts").length, { message: "フォーカスが戻っても取り直していない" }).toBeGreaterThan(0);
});
