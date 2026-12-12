import { toLogStatus, type DataSet, type StockLog } from "@/lib/chemstock-ui";
import type { createClient } from "./client";

const LOG_BATCH_SIZE = 500;

export async function readAllInventoryLogs(client: ReturnType<typeof createClient>): Promise<DataSet["logs"]> {
  const logs: DataSet["logs"] = [];
  let lastId: string | null = null;

  while (true) {
    let query = client.from("inventory_logs")
      .select("id, inventory_id, change_amount, operator_name, purpose, status, occurred_at");
    if (lastId) query = query.gt("id", lastId);
    const result = await query.order("id", { ascending: true }).limit(LOG_BATCH_SIZE);
    if (result.error) throw result.error;
    if (!result.data) throw new Error("入出庫履歴の読み込みに失敗しました。");

    const page = result.data;
    logs.push(...page.map((log) => ({ ...log, change_amount: Number(log.change_amount), status: toLogStatus(log.status) })));
    if (page.length === 0) return logs;

    // Use the last returned ID even if the server caps this page below LOG_BATCH_SIZE.
    lastId = page[page.length - 1].id;
  }
}

const LOG_COLUMNS = "id, inventory_id, change_amount, operator_name, purpose, status, occurred_at";
type LogRow = { id: string; inventory_id: string; change_amount: number | string; operator_name: string; purpose: string | null; status: string; occurred_at: string };
const toStockLog = (log: LogRow): StockLog => ({ ...log, change_amount: Number(log.change_amount), status: toLogStatus(log.status) });

/** 履歴の 1 ページ。after はこのページの最後の行（続きを読むときの起点） */
export type LogPage = { logs: StockLog[]; hasMore: boolean; total: number | null };

/**
 * 指定した在庫の履歴を、日時の新しい順に limit 件だけ取得する（#90）。
 * 同じ日時の記録は ID の昇順に並べる。after を渡すと、その行の次から取得する（キーセット方式）。
 * withTotal で全体の件数も数える。研究室ユーザーには RLS で自室の在庫の履歴だけが返る。
 */
export async function readLogPage(client: ReturnType<typeof createClient>, { inventoryIds, limit, after, withTotal = false }: { inventoryIds: string[]; limit: number; after?: Pick<StockLog, "id" | "occurred_at">; withTotal?: boolean }): Promise<LogPage> {
  if (inventoryIds.length === 0) return { logs: [], hasMore: false, total: 0 };
  let query = client.from("inventory_logs").select(LOG_COLUMNS, withTotal ? { count: "exact" } : undefined).in("inventory_id", inventoryIds);
  // 日時に + や : が入るので、PostgREST の or の中では値を二重引用符で囲む
  if (after) query = query.or(`occurred_at.lt."${after.occurred_at}",and(occurred_at.eq."${after.occurred_at}",id.gt.${after.id})`);
  // 1 件多く取り、続きがあるかを判定する
  const result = await query.order("occurred_at", { ascending: false }).order("id", { ascending: true }).limit(limit + 1);
  if (result.error) throw result.error;
  const rows = (result.data || []) as LogRow[];
  return { logs: rows.slice(0, limit).map(toStockLog), hasMore: rows.length > limit, total: withTotal ? result.count ?? null : null };
}

/** 履歴を 1 件だけ ID で取得する。見つからない（自室の記録でない場合も含む）ときは null */
export async function readLogById(client: ReturnType<typeof createClient>, id: string): Promise<StockLog | null> {
  const result = await client.from("inventory_logs").select(LOG_COLUMNS).eq("id", id).maybeSingle();
  if (result.error) throw result.error;
  return result.data ? toStockLog(result.data as LogRow) : null;
}

/** 1 回の問い合わせで取得する最大件数（PostgREST の上限より小さくする） */
const TREND_BATCH_SIZE = 1000;

/**
 * 残量推移グラフ用に、1 つの在庫の有効な記録のうち since 以降のものを、日時の古い順にすべて取得する（#91）。
 * 期間の始まりより前の記録は読まない（始まりの残量は現在量と期間内の記録から求める）。
 */
export async function readTrendLogs(client: ReturnType<typeof createClient>, inventoryId: string, since: string): Promise<StockLog[]> {
  const logs: StockLog[] = [];
  for (let from = 0; ; from += TREND_BATCH_SIZE) {
    const result = await client.from("inventory_logs").select(LOG_COLUMNS)
      .eq("inventory_id", inventoryId).eq("status", "active").gte("occurred_at", since)
      .order("occurred_at", { ascending: true }).order("id", { ascending: true })
      .range(from, from + TREND_BATCH_SIZE - 1);
    if (result.error) throw result.error;
    const rows = (result.data || []) as LogRow[];
    logs.push(...rows.map(toStockLog));
    if (rows.length < TREND_BATCH_SIZE) return logs;
  }
}
