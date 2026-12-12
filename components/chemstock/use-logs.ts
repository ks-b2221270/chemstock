"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChemstock } from "@/components/chemstock-provider";
import { readLogById, readLogPage } from "@/lib/supabase/inventory-logs";
import { createClient } from "@/lib/supabase/client";
import { loadErrorMessage } from "@/lib/error-messages";
import type { StockLog } from "@/lib/chemstock-ui";

/**
 * 指定した在庫の履歴を、新しい順に pageSize 件ずつ取得する（#90）。loadMore で続きを取得する。
 * 共通データを取り直したとき（保存の後・フォーカスが戻ったとき）は、表示中の件数のまま取り直す。
 */
export function useLogPages(inventoryIds: string[], pageSize: number, { withTotal = false } = {}) {
  const { lastSyncedAt } = useChemstock();
  const [logs, setLogs] = useState<StockLog[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  // どの絞り込みの結果を持っているか。いまの絞り込みと違う間は読み込み中
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const shown = useRef(pageSize);
  const key = inventoryIds.join(",");
  const lastKey = useRef(key);

  useEffect(() => {
    // 絞り込みが変わったら最初のページから、同じ絞り込みの取り直しなら表示中の件数まで取得する
    if (lastKey.current !== key) { shown.current = pageSize; lastKey.current = key; }
    let cancelled = false;
    readLogPage(createClient(), { inventoryIds: key ? key.split(",") : [], limit: shown.current, withTotal })
      .then((page) => { if (cancelled) return; setLogs(page.logs); setHasMore(page.hasMore); setTotal(page.total); setError(""); setLoadedKey(key); })
      .catch((cause) => { if (cancelled) return; console.error("ChemStock: 履歴の取得に失敗しました", cause); setError(loadErrorMessage(cause)); setLoadedKey(key); });
    return () => { cancelled = true; };
  }, [key, pageSize, withTotal, lastSyncedAt]);

  const loadMore = useCallback(async () => {
    const last = logs[logs.length - 1];
    if (!last || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await readLogPage(createClient(), { inventoryIds: key.split(","), limit: pageSize, after: last });
      setLogs((current) => [...current, ...page.logs]);
      setHasMore(page.hasMore);
      shown.current = logs.length + page.logs.length;
      setError("");
    } catch (cause) {
      console.error("ChemStock: 履歴の取得に失敗しました", cause);
      setError(loadErrorMessage(cause));
    } finally {
      setLoadingMore(false);
    }
  }, [logs, key, pageSize, loadingMore]);

  return { logs, hasMore, total, loading: loadedKey !== key, loadingMore, error, loadMore };
}

/** 履歴を 1 件だけ ID で取得する。見つからないときは log が null */
export function useLog(id: string) {
  const { lastSyncedAt } = useChemstock();
  const [log, setLog] = useState<StockLog | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    readLogById(createClient(), id)
      .then((found) => { if (!cancelled) { setLog(found); setError(""); setLoadedId(id); } })
      .catch((cause) => { if (cancelled) return; console.error("ChemStock: 履歴の取得に失敗しました", cause); setError(loadErrorMessage(cause)); setLoadedId(id); });
    return () => { cancelled = true; };
  }, [id, lastSyncedAt]);
  return { log: loadedId === id ? log : null, loading: loadedId !== id, error };
}
