"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { draftTarget, typeLabel, useDraft } from "@/components/chemstock/draft-context";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useCommand } from "@/components/chemstock/use-command";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount, formatSignedAmount } from "@/lib/chemstock-ui";

/** 確認（/inventory/action/[type]/confirm）。実行すると在庫を更新して完了画面へ進む */
export function MovementConfirmScreen({ type, from }: { type: string; from?: string }) {
  const router = useRouter();
  const { data, selectedRoomId, room, scopedStocks } = useScope();
  const { draft, updateDraft, finishDraft } = useDraft();
  const { saving, execute } = useCommand();
  const [message, setMessage] = useState("");
  useEffect(() => { if (type === "use") updateDraft({ type: "use" }); }, [type, updateDraft]);
  const { currentStock, positiveAmount, signedAmount } = draftTarget(draft, scopedStocks, data.settings);
  const fromQuery = from ? `?from=${from}` : "";
  const name = data.solvents.find((solvent) => solvent.id === draft.solventId)?.name;

  const submit = async () => {
    if (!draft.type) { setMessage("区分（入庫する／使用する）を選んでください。"); return; }
    if (!draft.roomId || draft.roomId !== selectedRoomId || !draft.solventId || positiveAmount === null || !draft.operator.trim()) { setMessage("研究室・溶媒・正の数量・実操作者名を確認してください。"); return; }
    const occurred = draft.occurredAt ? new Date(draft.occurredAt) : null;
    if (occurred && (!Number.isFinite(occurred.getTime()) || occurred.getTime() > Date.now() || occurred.getTime() < new Date(currentStock?.opened_at || 0).getTime())) { setMessage("入出庫日時は在庫の開始時刻から現在までで入力してください。"); return; }
    if (draft.type === "use" && (!currentStock || currentStock.amount + signedAmount < 0)) { setMessage("在庫が不足しています。"); return; }
    if (!currentStock || !currentStock.is_active) { setMessage("対象の在庫が見つかりません。画面を読み込み直してください。"); return; }
    const result = { roomName: room?.name || "", solventName: name || "", type: draft.type, change: signedAmount, after: Number((currentStock.amount + signedAmount).toFixed(2)) };
    await execute("movement", currentStock.id, { changeAmount: signedAmount, operatorName: draft.operator.trim(), purpose: draft.purpose.trim() || null, occurredAt: occurred?.toISOString() || null }, () => { finishDraft(result); router.push("/inventory/complete"); }, "保存に失敗しました。", setMessage);
  };

  return <><ScreenHeader title="確認" /><Card className="cs-target"><span className="cs-target-name"><small>{room?.name || "研究室未選択"}</small><strong>{name || "溶媒未選択"}</strong></span></Card>
    <Card><p className={`cs-confirm-type ${draft.type === "use" ? "cs-confirm-use" : ""}`}>{draft.type === "add" ? <Plus size={18} aria-hidden="true" /> : draft.type === "use" ? <Minus size={18} aria-hidden="true" /> : null}区分：{typeLabel(draft.type)}</p><table className="cs-confirm-amounts"><caption className="sr-only">在庫の変化</caption><tbody><tr><th scope="row">現在量</th><td>{currentStock ? formatAmount(currentStock.amount) : "—"}</td></tr><tr><th scope="row">{typeLabel(draft.type)}量</th><td>{formatSignedAmount(signedAmount)}</td></tr><tr className="cs-confirm-after"><th scope="row">更新後</th><td>{currentStock ? formatAmount(currentStock.amount + signedAmount) : "—"}</td></tr></tbody></table></Card>
    <Card><div className="cs-summary"><span>実操作者</span><strong>{draft.operator}</strong>{draft.purpose && <><span>用途・メモ</span><strong>{draft.purpose}</strong></>}{draft.occurredAt && <><span>入出庫日時</span><strong>{new Date(draft.occurredAt).toLocaleString("ja-JP")}</strong></>}</div></Card>
    <p className="cs-muted">この内容で在庫を更新します。</p><div className="cs-actions cs-pair"><ActionButton label="修正する" onClick={() => router.push(`/inventory/action/add${fromQuery}`)} secondary /><ActionButton label="実行する" onClick={submit} disabled={saving || !draft.type} /></div>
    {message && <div className="cs-message" role="alert">{message}</div>}
  </>;
}
