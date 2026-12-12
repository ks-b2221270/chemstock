"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { typeLabel, useDraft } from "@/components/chemstock/draft-context";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { formatAmount, formatSignedAmount } from "@/lib/chemstock-ui";

/** 完了（/inventory/complete）。直前に記録した入出庫を出す */
export function CompleteScreen() {
  const router = useRouter();
  const { lastResult } = useDraft();
  return <><ScreenHeader title="完了" /><div className="cs-done"><span><Check size={46} /></span><h2>{lastResult ? `${typeLabel(lastResult.type)}を記録しました` : "記録しました"}</h2><Card>{lastResult ? <>{lastResult.roomName} ／ {lastResult.solventName}<br /><strong className="cs-tabular">{formatSignedAmount(lastResult.change)}</strong><span className="cs-complete-after">更新後の残量 <strong className="cs-tabular">{formatAmount(lastResult.after)}</strong></span></> : "記録しました"}</Card><div className="cs-actions"><ActionButton label="ホームに戻る" onClick={() => router.push("/home")} /><ActionButton label="続けて操作する" onClick={() => router.push("/inventory/adjust")} secondary /></div></div></>;
}
