"use client";

import { useState } from "react";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors } from "@/components/use-field-errors";
import { AmountInput } from "@/components/chemstock/amount-input";
import { ChangeList } from "@/components/chemstock/change-list";
import { MidwayWarning } from "@/components/chemstock/midway-warning";
import { useMidwayCheck } from "@/components/chemstock/use-midway-check";
import { formatAmount, formatSignedAmount, isOccurredAtInRange, localDateTime, movementAmount, OCCURRED_AT_ERROR, type AppSettings, type Stock, type StockLog } from "@/lib/chemstock-ui";

export type EditLogChange = { change: number; operator: string; occurredAt: string; changedByName: string; reason: string };

/** 入出庫の記録の訂正フォーム。区分は変えられない（取り違えは取消して記録し直す） */
export function EditLogForm({ log, stock, name, saving, settings, onCancelRecord, onSave }: { log: StockLog; stock?: Stock; name: string; saving: boolean; settings: AppSettings; onCancelRecord: () => void; onSave: (change: EditLogChange) => void }) {
  const [amount, setAmount] = useState(String(Math.abs(log.change_amount)));
  const [unit, setUnit] = useState("L");
  const [operator, setOperator] = useState(log.operator_name);
  const [reason, setReason] = useState("");
  const [actualOperator, setActualOperator] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => new Date(new Date(log.occurred_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  const [confirming, setConfirming] = useState(false);
  const dialogRef = useDialog(confirming, () => setConfirming(false));
  const form = useFieldErrors();
  const date = new Date(occurredAt);
  const litres = movementAmount(amount, unit, settings);
  const amountValid = litres !== null;
  const change = (litres ?? 0) * Math.sign(log.change_amount);
  const after = stock ? Number((stock.amount - log.change_amount + change).toFixed(2)) : 0;
  const midway = useMidwayCheck(log.id, confirming, { amount: change, occurredAt: Number.isNaN(date.getTime()) ? "" : date.toISOString() });
  const check = form.bind({
    amount: !amountValid ? "0より大きい数量を入力してください。" : stock && after < 0 ? `変更後の残量が負になります（変更後 ${formatAmount(after)}）。` : undefined,
    occurredAt: !isOccurredAtInRange(date.getTime(), stock?.opened_at) ? OCCURRED_AT_ERROR : undefined,
    operator: !operator.trim() ? "記録の実操作者を入力してください。" : undefined,
    actualOperator: !actualOperator.trim() ? "今回の実操作者名を入力してください。" : undefined,
    reason: !reason.trim() ? "変更理由を入力してください。" : undefined,
  });
  return <><div className="cs-card cs-edit-target"><small>対象の記録</small><strong>{name}　{log.change_amount > 0 ? "入庫" : "使用"} {formatSignedAmount(log.change_amount)}</strong><small>{localDateTime(log.occurred_at)}　実操作者 {log.operator_name}</small><p className="cs-edit-kind-hint">入庫と使用を取り違えた記録は、区分を変えられません。この記録を取り消して、正しい区分で記録し直してください。</p><button type="button" className="cs-inline-link" onClick={onCancelRecord}>この記録を取り消す</button></div><div className="cs-field"><AmountInput label={<>{log.change_amount > 0 ? "入庫量" : "使用量"} <em>必須</em></>} amount={amount} unit={unit} onChange={(next) => { if (next.amount !== undefined) setAmount(next.amount); if (next.unit !== undefined) setUnit(next.unit); }} settings={settings} field={check.field("amount")} error={check.error("amount")} /></div>{stock && amountValid && <p className="cs-cancel-change" aria-live="polite">残量 {formatAmount(stock.amount)} → 変更後 <strong>{formatAmount(after)}</strong></p>}<label className="cs-field">入出庫日時 <em>必須</em><input {...check.field("occurredAt")} type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} /></label>{check.error("occurredAt")}<label className="cs-field">記録の実操作者 <em>必須</em><span className="cs-field-hint">履歴に「実操作者」として表示される氏名</span><input {...check.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{check.error("operator")}<label className="cs-field">今回の実操作者名（編集する人） <em>必須</em><input {...check.field("actualOperator")} value={actualOperator} onChange={(event) => setActualOperator(event.target.value)} placeholder="氏名を入力" /></label>{check.error("actualOperator")}<label className="cs-field">変更理由 <em>必須</em><input {...check.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{check.error("reason")}<div className="cs-actions"><button className="cs-button" disabled={saving || !stock} onClick={() => { if (!stock || !check.check()) return; setConfirming(true); }}>確認して保存</button></div>
    {confirming && stock && <div className="cs-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}><div className="cs-modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="cs-edit-confirm-title"><h2 id="cs-edit-confirm-title">この内容で記録を変更しますか？</h2><p className="cs-muted">{name} ／ {log.change_amount > 0 ? "入庫" : "使用"}の記録</p><ChangeList rows={[
      { label: log.change_amount > 0 ? "入庫量" : "使用量", before: formatSignedAmount(log.change_amount), after: formatSignedAmount(change) },
      { label: "入出庫日時", before: localDateTime(log.occurred_at), after: localDateTime(date) },
      { label: "記録の実操作者", before: log.operator_name, after: operator.trim() },
      { label: "現在の残量", before: formatAmount(stock.amount), after: formatAmount(after) },
    ]} /><MidwayWarning check={midway.warning} verb="訂正" loading={midway.loading} failed={midway.failed} /><ChangeList rows={[{ label: "編集する人", after: actualOperator.trim() }, { label: "変更理由", after: reason.trim() }]} /><div className="cs-pair"><button type="button" className="cs-button cs-secondary" disabled={saving} onClick={() => setConfirming(false)}>修正する</button><button type="button" className="cs-button" disabled={saving} onClick={() => { setConfirming(false); onSave({ change, operator: operator.trim(), occurredAt: date.toISOString(), changedByName: actualOperator.trim(), reason: reason.trim() }); }}>変更を保存</button></div></div></div>}</>;
}

