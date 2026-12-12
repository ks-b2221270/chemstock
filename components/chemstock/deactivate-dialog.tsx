"use client";

import { useState } from "react";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors } from "@/components/use-field-errors";
import { ActionButton } from "@/components/chemstock/screen-parts";
import { useCommand } from "@/components/chemstock/use-command";
import type { Stock } from "@/lib/chemstock-ui";

/** 溶媒の利用停止の確認ダイアログ。残量が 0 L のときだけ停止できる。在庫と履歴は残る（論理的な状態変更） */
export function DeactivateDialog({ stock, onClose }: { stock: Stock | undefined; onClose: () => void }) {
  const { saving, execute } = useCommand();
  const [operator, setOperator] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const form = useFieldErrors();
  const ref = useDialog(true, onClose);
  const check = form.bind({
    operator: !operator.trim() ? "実操作者名を入力してください。" : undefined,
    reason: !reason.trim() ? "停止理由を入力してください。" : undefined,
  });

  const commit = async () => {
    if (!check.check()) return;
    if (!stock || stock.amount !== 0) { setMessage("残量が0 Lの溶媒だけ利用停止できます。"); return; }
    await execute("deactivate", stock.id, { operatorName: operator.trim(), reason: reason.trim() }, onClose, "利用停止に失敗しました。", setMessage);
  };

  return <div className="cs-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="cs-modal" ref={ref} role="dialog" aria-modal="true" aria-label="利用停止確認"><h2>この溶媒を利用停止しますか？</h2><p className="cs-muted">残量がないときだけ停止できます。在庫と履歴は残ります。</p><label className="cs-field">実操作者名 <em>必須</em><input {...check.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{check.error("operator")}<label className="cs-field">停止理由 <em>必須</em><input {...check.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{check.error("reason")}
    {message && <div className="cs-message" role="alert">{message}</div>}
    <div className="cs-pair"><ActionButton label="閉じる" onClick={onClose} secondary disabled={saving} /><ActionButton label="利用停止する" onClick={commit} disabled={saving} danger /></div></div></div>;
}
