import { fromRpcJson } from "@/lib/chemstock-ui";
import type { createClient } from "./client";

/** 訂正・取消の前後で、対象の在庫の途中の残量の最小値（#101）。数量は基準単位（L） */
export type LogChangeCheck = { minBefore: number; minAfter: number; minAfterAt: string | null };

/**
 * 訂正（change を渡す）・取消（change を省く）をした場合の、途中の残量の最小値を DB で計算する（log_change_check RPC）。
 * 保存はしない。全履歴を画面に読み込まずに判定するため。
 */
export async function readLogChangeCheck(client: ReturnType<typeof createClient>, logId: string, change?: { amount: number; occurredAt: string }): Promise<LogChangeCheck> {
  const { data, error } = await client.rpc("log_change_check", change
    ? { p_log_id: logId, p_change_amount: change.amount, p_occurred_at: change.occurredAt }
    : { p_log_id: logId });
  if (error) throw error;
  const result = fromRpcJson<LogChangeCheck>(data);
  return { minBefore: Number(result.minBefore), minAfter: Number(result.minAfter), minAfterAt: result.minAfterAt };
}
