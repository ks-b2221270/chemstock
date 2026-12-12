"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors } from "@/components/use-field-errors";
import { DqIcon } from "@/components/chemstock/dq-icon";
import { operatorError, reasonError } from "@/components/chemstock/form-rules";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { dqLabel, dqStateFor, formatDate, formatRatio, localDateTime } from "@/lib/chemstock-ui";

/** 通知一覧（/manage/admin/notifications）。指定数量の通知を確認済み・対応済みにする */
export function NotificationsScreen() {
  const router = useRouter();
  const { ctx, data, unreadCount } = useScope();
  const [noticeFilter, setNoticeFilter] = useState<"unread" | "acknowledged" | "resolved">("unread");
  const [noticeEditId, setNoticeEditId] = useState("");
  const [noticeNextStatus, setNoticeNextStatus] = useState<"acknowledged" | "resolved">("acknowledged");
  const [noticeOperator, setNoticeOperator] = useState("");
  const [noticeReason, setNoticeReason] = useState("");
  const [noticeError, setNoticeError] = useState("");
  const [noticeSaving, setNoticeSaving] = useState(false);
  const noticeForm = useFieldErrors();
  const noticeCheck = noticeForm.bind({ operator: operatorError(noticeOperator), reason: noticeNextStatus === "resolved" ? reasonError(noticeReason) : undefined });
  const modalRef = useDialog(!!noticeEditId, () => setNoticeEditId(""));
  const beginNoticeChange = (id: string, status: "acknowledged" | "resolved") => {
    setNoticeEditId(id);
    setNoticeNextStatus(status);
    setNoticeOperator("");
    setNoticeReason("");
    setNoticeError("");
    noticeForm.reset();
  };
  const saveNoticeChange = async () => {
    if (!noticeCheck.check()) return;
    if (noticeSaving) return;
    setNoticeSaving(true);
    try {
      await ctx.runNotificationCommand(noticeEditId, {
        status: noticeNextStatus,
        operatorName: noticeOperator.trim(),
        reason: noticeReason.trim() || null,
      });
      setNoticeEditId("");
    } catch (cause) {
      setNoticeError(cause instanceof Error ? cause.message : "通知の変更に失敗しました。");
    } finally {
      setNoticeSaving(false);
    }
  };
  const notices = data.notices.filter((n) => n.status === noticeFilter);
  const warningRatio = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
  return <><ScreenHeader title="通知一覧" back="/manage/admin" />
    <div className="cs-segment cs-notice-tabs">{(["unread", "acknowledged", "resolved"] as const).map((status) => <button type="button" key={status} aria-pressed={noticeFilter === status} className={noticeFilter === status ? "active" : ""} onClick={() => setNoticeFilter(status)}>{status === "unread" ? `未確認${unreadCount ? ` ${unreadCount}` : ""}` : status === "acknowledged" ? "確認済み" : "対応済み"}</button>)}</div>
    {notices.length ? notices.map((notice) => { const state = dqStateFor(Number(notice.ratio), warningRatio); return <div className={`cs-card cs-notice cs-notice-${state}`} key={notice.id}><p className="cs-notice-level"><DqIcon state={state} />{state === "normal" ? "通知" : dqLabel[state]}（{formatRatio(Number(notice.ratio))} 倍）</p><small className="cs-notice-meta">通知時点の溶媒庫の合算倍率 ／ <time dateTime={notice.notified_at}>{localDateTime(notice.notified_at)}</time></small><p><button className="cs-inline-link" onClick={() => router.push("/manage/admin/designated-quantity")}>現在の倍率を見る</button></p>{notice.status !== "resolved" && <div className="cs-pair">{notice.status === "unread" && <ActionButton label="確認済みにする" onClick={() => beginNoticeChange(notice.id, "acknowledged")} secondary />}<ActionButton label="対応済みにする" onClick={() => beginNoticeChange(notice.id, "resolved")} /></div>}</div>; }) : <Card>この状態の通知はありません。</Card>}
    {data.adminEmailStatus ? <details className="cs-card"><summary>共有アドレスへのメール通知</summary><div>
      <strong>共有アドレスへのメール通知</strong>
      <p>{data.adminEmailStatus.enabled ? "有効" : "無効（送信しません）"}</p>
      <small>差出人：{data.adminEmailStatus.senderEmail || "未設定"} ／ 宛先：{data.adminEmailStatus.recipientEmail || "未設定"}</small>
      <p><small>送信待ち {data.adminEmailStatus.pendingCount} 件 ／ 送信サービス受付済み {data.adminEmailStatus.acceptedCount} 件 ／ 要確認 {data.adminEmailStatus.failedCount} 件</small></p>
      {data.adminEmailStatus.recentFailures.map((failure) => { const notice = data.notices.find((item) => item.id === failure.notificationId); return <p key={failure.notificationId} className="cs-muted">要確認：{formatDate(failure.updatedAt)}　{notice ? `${localDateTime(notice.notified_at)}の通知（合算 ${formatRatio(Number(notice.ratio))} 倍）` : "通知"}／送信エラー {failure.errorCode}</p>; })}
    </div></details> : null}
    {noticeEditId && <div className="cs-overlay"><div ref={modalRef} className="cs-modal" role="dialog" aria-modal="true" aria-label="通知の状態変更"><h2>{noticeNextStatus === "acknowledged" ? "通知を確認済みにする" : "通知を対応済みにする"}</h2><label className="cs-field">実操作者名 <em>必須</em><input {...noticeCheck.field("operator")} value={noticeOperator} onChange={(event) => setNoticeOperator(event.target.value)} maxLength={100} /></label>{noticeCheck.error("operator")}<label className="cs-field">理由 {noticeNextStatus === "resolved" && <em>必須</em>}<input {...noticeCheck.field("reason")} value={noticeReason} onChange={(event) => setNoticeReason(event.target.value)} maxLength={200} /></label>{noticeCheck.error("reason")}{noticeError && <p className="cs-message" role="alert">{noticeError}</p>}<div className="cs-pair"><ActionButton label="閉じる" onClick={() => setNoticeEditId("")} secondary disabled={noticeSaving} /><ActionButton label="保存" onClick={saveNoticeChange} disabled={noticeSaving} /></div></div></div>}
  </>;
}
