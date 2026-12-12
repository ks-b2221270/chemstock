"use client";

import { useMemo } from "react";
import { useChemstock } from "@/components/chemstock-provider";
import type { Stock, StockLog } from "@/lib/chemstock-ui";

/**
 * 画面で使うデータと、選択中の研究室に絞った在庫・履歴。
 * 画面は AppShell（app/(app)/layout.tsx）がデータを読み込んだ後にだけ描画されるので、data は必ずある。
 */
export function useScope() {
  const ctx = useChemstock();
  const { data, selectedRoomId } = ctx;
  const scopedStocks = useMemo(() => data?.stocks.filter((stock) => stock.room_id === selectedRoomId) || [], [data, selectedRoomId]);
  const scopedLogs = useMemo(() => data?.logs.filter((log) => scopedStocks.some((stock) => stock.id === log.inventory_id)) || [], [data, scopedStocks]);
  if (!data) throw new Error("画面は AppShell の中で描画してください。");
  const room = data.rooms.find((item) => item.id === selectedRoomId);
  const solventFor = (stock?: Stock) => data.solvents.find((solvent) => solvent.id === stock?.solvent_id);
  /** 研究室ユーザーには自室の在庫だけを返す */
  const stockFor = (id: string) => data.stocks.find((stock) => stock.id === id && (data.account.role === "global_admin" || stock.room_id === data.account.room_id));
  const inventoryFor = (log: StockLog) => data.stocks.find((stock) => stock.id === log.inventory_id);
  const namedStock = (stock: Stock) => solventFor(stock)?.name || "不明な溶媒";
  return { ctx, data, selectedRoomId, room, scopedStocks, scopedLogs, solventFor, stockFor, inventoryFor, namedStock };
}
