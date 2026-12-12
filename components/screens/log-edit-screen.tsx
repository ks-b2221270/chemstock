"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CancelLogDialog } from "@/components/chemstock/cancel-log-dialog";
import { EditLogForm } from "@/components/chemstock/edit-log-form";
import { Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useCommand } from "@/components/chemstock/use-command";
import { useLog } from "@/components/chemstock/use-logs";
import { useScope } from "@/components/chemstock/use-scope";

/** 入出庫の記録の編集（/inventory/history/[id]/edit）。取消済みや自室以外の記録は編集できない */
export function LogEditScreen({ id }: { id: string }) {
  const router = useRouter();
  const { data, scopedStocks, stockFor, solventFor } = useScope();
  const { saving, execute } = useCommand();
  const [message, setMessage] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const { log, loading, error } = useLog(id);
  // 取消済みの記録と、選択中の研究室以外の記録は編集できない
  const editLog = log && log.status === "active" && scopedStocks.some((stock) => stock.id === log.inventory_id) ? log : undefined;

  return <><ScreenHeader title="記録の編集" back="/inventory/history" />{loading ? <Card><p className="cs-muted">記録を読み込み中…</p></Card> : error ? <Card><p role="alert">{error}</p></Card> : editLog ? <EditLogForm log={editLog} stock={stockFor(editLog.inventory_id)} name={solventFor(stockFor(editLog.inventory_id))?.name || ""} saving={saving} settings={data.settings} onCancelRecord={() => setCancelOpen(true)} onSave={async ({ change, operator, occurredAt, changedByName, reason }) => {
    const stock = stockFor(editLog.inventory_id);
    if (!stock || stock.amount - editLog.change_amount + change < 0) { setMessage("変更後の残量が負になります。"); return; }
    await execute("correct", editLog.id, { changeAmount: change, operatorName: operator, occurredAt, changedByName, reason }, () => router.push("/inventory/history/recalculated"), "訂正に失敗しました。", setMessage);
  }} /> : <Card>対象の記録が見つかりません。</Card>}
    {message && <div className="cs-message" role="alert">{message}</div>}
    {cancelOpen && editLog && <CancelLogDialog log={editLog} onClose={() => setCancelOpen(false)} />}
  </>;
}
