// ローカル Supabase（シード投入済み）で、3 ロールのログインと在庫の 5 操作を Auth・Data API 経由で確かめる（#57）。
// 使い方: npm run db:local:start → npm run db:local:reset → npm run verify:local
// この検証はシードのデータを書き換える。終わったら `npm run db:local:reset` で元に戻す。
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { LOCAL_ACCOUNTS, LOCAL_PASSWORD, localSupabaseEnv } from "./local-supabase-env.mjs";

const env = localSupabaseEnv();
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const service = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, options);

const ID = {
  ethanol: "40000000-0000-4000-8000-000000000002",
  acetone: "40000000-0000-4000-8000-000000000003",
  toluene: "40000000-0000-4000-8000-000000000004",
  methanol: "40000000-0000-4000-8000-000000000001",
};

async function signIn(role) {
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
  const { data, error } = await client.auth.signInWithPassword({ email: LOCAL_ACCOUNTS[role].email, password: LOCAL_PASSWORD });
  assert.ifError(error);
  const account = await client.from("accounts").select("login_id, role").eq("id", data.user.id).single();
  assert.ifError(account.error);
  assert.deepEqual(account.data, { login_id: LOCAL_ACCOUNTS[role].loginId, role });
  return client;
}

const one = async (query) => { const { data, error } = await query; assert.ifError(error); return data; };
const amountOf = async (id) => Number((await one(service.from("inventory").select("amount").eq("id", id).single())).amount);
const auditsFor = async (targetId, action) => (await one(service.from("operation_audits").select("id").eq("target_id", targetId).eq("action", action))).length;
async function command(client, operation, targetId, payload) {
  const { error } = await client.rpc("inventory_command", { p_operation: operation, p_target_id: targetId, p_payload: payload, p_idempotency_key: randomUUID() });
  assert.ifError(error);
}

const steps = [];
const step = async (name, fn) => { await fn(); steps.push(name); console.log(`ok - ${name}`); };

await step("シードの件数（研究室2・溶媒5・在庫6・アカウント3）", async () => {
  for (const [table, count] of [["rooms", 2], ["solvents", 5], ["inventory", 6], ["accounts", 3]]) {
    assert.equal((await one(service.from(table).select("id"))).length, count, table);
  }
  assert.equal((await one(service.from("inventory_logs").select("id").eq("status", "cancelled"))).length, 1, "取消済みの履歴");
});

const lab = await signIn("lab");
const solventAdmin = await signIn("solvent_room_admin");
const globalAdmin = await signIn("global_admin");

await step("3 ロールでログインでき、研究室ユーザーには自室の在庫だけが見える", async () => {
  assert.equal((await one(lab.from("inventory").select("id"))).length, 4);
  assert.equal((await one(solventAdmin.from("inventory").select("id"))).length, 4);
  assert.equal((await one(globalAdmin.from("inventory").select("id"))).length, 6);
});

await step("管理者には指定数量の超過（1 倍以上）と未確認の通知が出る", async () => {
  for (const client of [solventAdmin, globalAdmin]) {
    const overview = await one(client.rpc("admin_overview"));
    assert.ok(overview.totalRatio >= 1, `totalRatio=${overview.totalRatio}`);
    assert.ok(overview.unreadNotificationCount >= 1);
  }
  const { error } = await lab.rpc("admin_overview");
  assert.ok(error, "研究室ユーザーは管理者向けの集計を読めない");
});

let movementLogId;
await step("記録（使用 1 L）で在庫と履歴が更新される", async () => {
  const before = await amountOf(ID.ethanol);
  await command(lab, "movement", ID.ethanol, { changeAmount: -1, operatorName: "検証 学生", purpose: "検証" });
  assert.equal(await amountOf(ID.ethanol), before - 1);
  const log = await one(lab.from("inventory_logs").select("id, change_amount, operator_name").eq("inventory_id", ID.ethanol).eq("operator_name", "検証 学生").single());
  assert.equal(Number(log.change_amount), -1);
  movementLogId = log.id;
});

await step("取消で在庫が戻り、履歴が取消済みになり、監査が残る", async () => {
  const before = await amountOf(ID.ethanol);
  await command(lab, "cancel", movementLogId, { operatorName: "検証 学生", reason: "検証の取消" });
  assert.equal(await amountOf(ID.ethanol), before + 1);
  assert.equal((await one(lab.from("inventory_logs").select("status").eq("id", movementLogId).single())).status, "cancelled");
  assert.equal(await auditsFor(movementLogId, "cancel"), 1);
});

await step("訂正で在庫が再計算され、監査が残る", async () => {
  const log = await one(lab.from("inventory_logs").select("id, change_amount, operator_name, occurred_at").eq("inventory_id", ID.methanol).eq("status", "active").order("occurred_at", { ascending: false }).limit(1).single());
  const before = await amountOf(ID.methanol);
  const corrected = Number(log.change_amount) + 0.5;
  await command(lab, "correct", log.id, { changeAmount: corrected, operatorName: log.operator_name, occurredAt: log.occurred_at, changedByName: "検証 学生", reason: "数量の訂正" });
  assert.equal(await amountOf(ID.methanol), before + 0.5);
  assert.equal(await auditsFor(log.id, "correct"), 1);
});

await step("下限値の変更が保存され、監査が残る", async () => {
  const stock = await one(lab.from("inventory").select("last_updated").eq("id", ID.acetone).single());
  await command(lab, "threshold", ID.acetone, { threshold: 1.5, operatorName: "検証 学生", reason: "下限値の見直し", expectedLastUpdated: stock.last_updated });
  assert.equal(Number((await one(service.from("inventory").select("low_stock_threshold").eq("id", ID.acetone).single())).low_stock_threshold), 1.5);
  assert.equal(await auditsFor(ID.acetone, "threshold"), 1);
});

await step("残量 0 L の在庫を利用停止でき、監査が残る（物理削除されない）", async () => {
  await command(lab, "movement", ID.toluene, { changeAmount: -(await amountOf(ID.toluene)), operatorName: "検証 学生", purpose: "使い切り" });
  await command(lab, "deactivate", ID.toluene, { operatorName: "検証 学生", reason: "使用終了" });
  const stock = await one(service.from("inventory").select("is_active, amount").eq("id", ID.toluene).single());
  assert.deepEqual({ is_active: stock.is_active, amount: Number(stock.amount) }, { is_active: false, amount: 0 });
  assert.equal(await auditsFor(ID.toluene, "deactivate"), 1);
});

console.log(`\n${steps.length} 項目を確認しました。シードに戻すには npm run db:local:reset を実行してください。`);
