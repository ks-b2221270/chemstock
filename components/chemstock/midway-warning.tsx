import { AlertTriangle } from "lucide-react";
import { formatAmount, localDateTime } from "@/lib/chemstock-ui";
import type { LogChangeCheck } from "@/lib/supabase/log-change-check";

/** 訂正・取消の確認画面に出す、途中の残量が負になる期間ができることの注意（#101）。保存は止めない */
export function MidwayWarning({ check, verb, loading, failed }: { check: LogChangeCheck | null; verb: "訂正" | "取消"; loading: boolean; failed: boolean }) {
  if (loading) return <p className="cs-muted" aria-live="polite">途中の残量を確かめています…</p>;
  if (failed) return <p className="cs-muted" role="status">途中の残量を確かめられませんでした。保存はできます。</p>;
  if (!check) return null;
  return <p className="cs-midway-warning" role="status"><AlertTriangle size={16} aria-hidden="true" /><span>この{verb}で、途中の残量が負になる期間ができます（最小 {formatAmount(check.minAfter)}{check.minAfterAt ? `・${localDateTime(check.minAfterAt)}` : ""}）。保存はできます。後で棚卸の記録で調整してください。</span></p>;
}
