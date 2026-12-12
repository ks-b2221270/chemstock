"use client";

import { useEffect, useState } from "react";
import { useChemstock } from "@/components/chemstock-provider";
import { loadErrorMessage } from "@/lib/error-messages";
import type { StockLog } from "@/lib/chemstock-ui";
import { createClient } from "@/lib/supabase/client";
import { readTrendLogs } from "@/lib/supabase/inventory-logs";

/** 残量推移グラフ用に、1 つの在庫の since 以降の記録を取得する（#91）。共通データを取り直したときも取り直す */
export function useTrendLogs(inventoryId: string | undefined, since: string) {
  const { lastSyncedAt } = useChemstock();
  const key = inventoryId ? `${inventoryId}:${since}` : "";
  const [result, setResult] = useState<{ key: string; logs: StockLog[]; error: string } | null>(null);
  useEffect(() => {
    if (!inventoryId) return;
    let cancelled = false;
    readTrendLogs(createClient(), inventoryId, since)
      .then((logs) => { if (!cancelled) setResult({ key, logs, error: "" }); })
      .catch((cause) => { if (cancelled) return; console.error("ChemStock: 残量推移の取得に失敗しました", cause); setResult({ key, logs: [], error: loadErrorMessage(cause) }); });
    return () => { cancelled = true; };
  }, [key, inventoryId, since, lastSyncedAt]);
  const current = result?.key === key ? result : null;
  return { logs: current?.logs ?? [], loading: !!inventoryId && !current, error: current?.error ?? "" };
}
