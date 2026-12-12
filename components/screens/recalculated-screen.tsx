"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";

/** 記録の取消・編集を反映した後の画面（/inventory/history/recalculated） */
export function RecalculatedScreen() {
  const router = useRouter();
  return <><ScreenHeader title="反映しました" /><div className="cs-done"><span><Check size={46} /></span><h2>取消・編集を反映しました</h2><Card>変更を保存しました</Card><div className="cs-actions"><ActionButton label="ホームに戻る" onClick={() => router.push("/home")} /><ActionButton label="履歴に戻る" onClick={() => router.push("/inventory/history")} secondary /></div></div></>;
}
