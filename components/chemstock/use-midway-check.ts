"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { makesMidwayNegative } from "@/lib/chemstock-ui";
import { readLogChangeCheck, type LogChangeCheck } from "@/lib/supabase/log-change-check";

/**
 * 確認画面を開いている間、訂正・取消で途中の残量が負になるかを DB に問い合わせる（#101）。
 * change を省くと取消として調べる。確かめられなくても保存は止めない（注意を出すだけ）。
 */
export function useMidwayCheck(logId: string, open: boolean, change?: { amount: number; occurredAt: string }) {
  const key = open ? `${logId}:${change ? `${change.amount}:${change.occurredAt}` : "cancel"}` : "";
  const [result, setResult] = useState<{ key: string; check: LogChangeCheck | null; failed: boolean } | null>(null);
  const amount = change?.amount;
  const occurredAt = change?.occurredAt;
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    readLogChangeCheck(createClient(), logId, amount === undefined || occurredAt === undefined ? undefined : { amount, occurredAt })
      .then((check) => { if (!cancelled) setResult({ key, check, failed: false }); })
      .catch((cause) => { if (cancelled) return; console.error("ChemStock: 途中の残量を確かめられませんでした", cause); setResult({ key, check: null, failed: true }); });
    return () => { cancelled = true; };
  }, [key, open, logId, amount, occurredAt]);
  const current = result?.key === key ? result : null;
  return {
    loading: open && !current,
    failed: current?.failed ?? false,
    warning: current?.check && makesMidwayNegative(current.check) ? current.check : null,
  };
}
