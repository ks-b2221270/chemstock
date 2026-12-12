import { fromRpcJson } from "@/lib/chemstock-ui";
import type { createClient } from "./client";

/** 利用履歴分析の集計（#91）。数量は基準単位（L） */
export type UsageAnalysis = { useCount: number; addCount: number; usedTotal: number; ranking: { solventId: string; amount: number }[] };

export const EMPTY_USAGE_ANALYSIS: UsageAnalysis = { useCount: 0, addCount: 0, usedTotal: 0, ranking: [] };

/** 研究室の、直近 days 日の有効な記録の件数と使用量を DB で集計して取得する（usage_analysis RPC） */
export async function readUsageAnalysis(client: ReturnType<typeof createClient>, roomId: string, days: number): Promise<UsageAnalysis> {
  const { data, error } = await client.rpc("usage_analysis", { p_room_id: roomId, p_days: days });
  if (error) throw error;
  const result = fromRpcJson<UsageAnalysis>(data);
  return {
    useCount: Number(result.useCount),
    addCount: Number(result.addCount),
    usedTotal: Number(result.usedTotal),
    ranking: result.ranking.map((item) => ({ solventId: item.solventId, amount: Number(item.amount) })),
  };
}
