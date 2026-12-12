"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors } from "@/components/use-field-errors";
import { ActionButton } from "@/components/chemstock/screen-parts";
import { useCommand } from "@/components/chemstock/use-command";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount, formatSignedAmount } from "@/lib/chemstock-ui";

/** 入出庫の記録を取り消す確認ダイアログ。取消は論理的な状態変更で、監査ログが残る */
export function CancelLogDialog({ logId, onClose }: { logId: string; onClose: () => void }) {
  const router = useRouter();
  const { data, scopedLogs, stockFor, namedStock } = useScope();
  const { saving, execute } = useCommand();
  const [operator, setOperator] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const form = useFieldErrors();
  const ref = useDialog(true, onClose);
  const check = form.bind({
    operator: !operator.trim() ? "実操作者名を入力してください。" : undefined,
    reason: !reason.trim() ? "取消理由を入力してください。" : undefined,
  });
  const log = scopedLogs.find((item) => item.id === logId);
  const stock = log ? stockFor(log.inventory_id) : undefined;

  const commit = async () => {
    if (!check.check()) return;
    const active = scopedLogs.find((item) => item.id === logId && item.status === "active");
    if (!active) { setMessage("対象の記録が見つかりません。"); return; }
    const target = stockFor(active.inventory_id);
    if (!target || target.amount - active.change_amount < 0) { setMessage("取消後の残量が負になるため、反映できません。"); return; }
    await execute("cancel", active.id, { operatorName: operator.trim(), reason: reason.trim() }, () => { onClose(); router.push("/inventory/history/recalculated"); }, "取消に失敗しました。", setMessage);
  };

  return <div className="cs-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="cs-modal" ref={ref} role="dialog" aria-modal="true" aria-label="取消確認"><h2>この記録を取り消しますか？</h2>{log && stock && <p className="cs-muted">{data.rooms.find((item) => item.id === stock.room_id)?.name} ／ {namedStock(stock)} ／ {new Date(log.occurred_at).toLocaleString("ja-JP")} ／ {formatSignedAmount(log.change_amount)}</p>}{log && stock && <p className="cs-cancel-change">現在 {formatAmount(stock.amount)} → 取消後 <strong>{formatAmount(stock.amount - log.change_amount)}</strong></p>}<label className="cs-field">実操作者名 <em>必須</em><input {...check.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{check.error("operator")}<label className="cs-field">取消理由 <em>必須</em><input {...check.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{check.error("reason")}
    {message && <div className="cs-message" role="alert">{message}</div>}
    <div className="cs-pair"><ActionButton label="閉じる" onClick={onClose} secondary disabled={saving} /><ActionButton label="記録を取り消す" onClick={commit} disabled={saving} danger /></div></div></div>;
}
