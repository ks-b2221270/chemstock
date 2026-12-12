"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldErrors } from "@/components/use-field-errors";
import { AmountInput } from "@/components/chemstock/amount-input";
import { draftTarget, useDraft } from "@/components/chemstock/draft-context";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount } from "@/lib/chemstock-ui";

const occurredError = (value: string, openedAt?: string) => {
  if (!value) return undefined;
  const time = new Date(value).getTime();
  return !Number.isFinite(time) || time > Date.now() || time < new Date(openedAt || 0).getTime() ? "入出庫日時は在庫の開始時刻から現在までで入力してください。" : undefined;
};

/** 数量入力（/inventory/action/[type]）。type が use なら区分を「使用」で始める。from=detail なら詳細情報へ戻る */
export function MovementInputScreen({ type, from }: { type: string; from?: string }) {
  const router = useRouter();
  const { data, selectedRoomId, room, scopedStocks } = useScope();
  const { draft, updateDraft } = useDraft();
  const amountForm = useFieldErrors();
  const [message, setMessage] = useState("");
  useEffect(() => { if (type === "use") updateDraft({ type: "use" }); }, [type, updateDraft]);
  const { currentStock, positiveAmount } = draftTarget(draft, scopedStocks, data.settings);
  const fromQuery = from ? `?from=${from}` : "";
  const name = data.solvents.find((solvent) => solvent.id === draft.solventId)?.name;
  const amountCheck = amountForm.bind({
    type: !draft.type ? "区分を選んでください（使用する／入庫する）。" : undefined,
    amount: positiveAmount === null ? "0より大きい数量を入力してください。"
      : draft.type === "use" && (!currentStock || currentStock.amount < positiveAmount) ? `在庫（${currentStock ? formatAmount(currentStock.amount) : formatAmount(0)}）を超える量は使用できません。` : undefined,
    operator: !draft.operator.trim() ? "実操作者名を入力してください。" : undefined,
    occurredAt: occurredError(draft.occurredAt, currentStock?.opened_at),
  });
  const toConfirm = () => {
    if (!selectedRoomId || !draft.solventId) { setMessage("研究室と溶媒を選び直してください。"); return; }
    if (!amountCheck.check()) return;
    router.push(`/inventory/action/add/confirm${fromQuery}`);
  };

  return <><ScreenHeader title="数量入力" back={from === "detail" && currentStock ? `/inventory/detail/${currentStock.id}` : "/inventory/adjust"} /><Card className="cs-target"><span className="cs-target-name"><small>{room?.name || "研究室未選択"}</small><strong>{name || "溶媒未選択"}</strong></span>{currentStock && <span className="cs-target-amount"><small>現在量</small><strong>{formatAmount(currentStock.amount)}</strong></span>}</Card>
    <div className="cs-field"><span id="cs-type-label">区分</span><div className="cs-segment" role="group" aria-labelledby="cs-type-label" tabIndex={-1} {...amountCheck.field("type")}><button type="button" aria-pressed={draft.type === "use"} className={draft.type === "use" ? "active" : ""} onClick={() => updateDraft({ type: "use" })}>使用する</button><button type="button" aria-pressed={draft.type === "add"} className={draft.type === "add" ? "active" : ""} onClick={() => updateDraft({ type: "add" })}>入庫する</button></div>{!draft.type && !amountCheck.has("type") && <span className="cs-field-hint">使用か入庫かを選んでください。</span>}{amountCheck.error("type")}</div>
    <div className="cs-field"><AmountInput label="数量" amount={draft.amount} unit={draft.unit} onChange={(next) => updateDraft(next)} settings={data.settings} field={amountCheck.field("amount")} error={amountCheck.error("amount")} /></div>
    <label className="cs-field">実操作者名 <em>必須</em><input {...amountCheck.field("operator")} value={draft.operator} onChange={(event) => updateDraft({ operator: event.target.value })} placeholder="氏名を入力" maxLength={100} /></label>{amountCheck.error("operator")}
    <details className="cs-card cs-amount-more" open={!!draft.purpose || amountCheck.has("occurredAt")}><summary>用途・メモと入出庫日時（任意）</summary><label className="cs-field">用途・メモ<input value={draft.purpose} onChange={(event) => updateDraft({ purpose: event.target.value })} placeholder="任意" maxLength={500} /></label><label className="cs-field">入出庫日時<span className="cs-field-hint">後日まとめて記録するときだけ変更します。</span><input {...amountCheck.field("occurredAt")} type="datetime-local" value={draft.occurredAt} onChange={(event) => updateDraft({ occurredAt: event.target.value })} /></label>{amountCheck.error("occurredAt")}</details>
    <div className="cs-actions"><ActionButton label="確認へ" onClick={toConfirm} /></div>
    {message && <div className="cs-message" role="alert">{message}</div>}
  </>;
}
