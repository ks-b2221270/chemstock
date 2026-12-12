"use client";

import { useState } from "react";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors } from "@/components/use-field-errors";
import { ActionButton } from "@/components/chemstock/screen-parts";
import { ChangeList } from "@/components/chemstock/change-list";
import { useCommand } from "@/components/chemstock/use-command";
import { formatAmount, isThresholdInput, type Stock } from "@/lib/chemstock-ui";

/** 在庫の下限値を変える確認ダイアログ。空欄で保存すると下限値の設定を解除する */
export function ThresholdDialog({ stock, onClose }: { stock: Stock; onClose: () => void }) {
  const { saving, execute } = useCommand();
  const [threshold, setThreshold] = useState(String(stock.low_stock_threshold ?? ""));
  const [operator, setOperator] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const form = useFieldErrors();
  const ref = useDialog(true, onClose);
  const thresholdValid = isThresholdInput(threshold);
  const check = form.bind({
    threshold: !thresholdValid ? "0以上・小数第2位までの数値を入力するか、空欄にして解除してください。" : undefined,
    operator: !operator.trim() ? "実操作者名を入力してください。" : undefined,
    reason: !reason.trim() ? "変更理由を入力してください。" : undefined,
  });

  const commit = async () => {
    const value = threshold.trim() === "" ? null : Number(threshold);
    if (!check.check()) return;
    if (!stock.last_updated) { setMessage("在庫の更新日時がありません。画面を読み込み直してください。"); return; }
    await execute("threshold", stock.id, { threshold: value, operatorName: operator.trim(), reason: reason.trim(), expectedLastUpdated: stock.last_updated }, onClose, "下限値の変更に失敗しました。", setMessage);
  };

  return <div className="cs-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="cs-modal" ref={ref} role="dialog" aria-modal="true" aria-label="下限値変更"><h2>在庫下限値を変更</h2><p className="cs-muted">空欄で保存すると下限値の設定を解除します。</p><ChangeList rows={[{ label: "下限値", before: stock.low_stock_threshold == null ? "未設定" : formatAmount(stock.low_stock_threshold), after: !thresholdValid ? "—" : threshold.trim() === "" ? "未設定（解除）" : formatAmount(Number(threshold)) }]} /><label className="cs-field">下限値（L）<input {...check.field("threshold")} type="number" min="0" step="0.01" value={threshold} onChange={(event) => setThreshold(event.target.value)} /></label>{check.error("threshold")}<label className="cs-field">実操作者名 <em>必須</em><input {...check.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{check.error("operator")}<label className="cs-field">変更理由 <em>必須</em><input {...check.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{check.error("reason")}
    {message && <div className="cs-message" role="alert">{message}</div>}
    <div className="cs-pair"><ActionButton label="閉じる" onClick={onClose} secondary disabled={saving} /><ActionButton label="変更を保存" onClick={commit} disabled={saving} /></div></div></div>;
}
