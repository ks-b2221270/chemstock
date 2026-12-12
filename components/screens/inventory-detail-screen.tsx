"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { LogRow } from "@/components/chemstock/log-row";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useDraft } from "@/components/chemstock/draft-context";
import { GRAPH_SOLVENT_KEY } from "@/components/chemstock/session-state";
import { ThresholdDialog } from "@/components/chemstock/threshold-dialog";
import { useLogPages } from "@/components/chemstock/use-logs";
import { useScope } from "@/components/chemstock/use-scope";
import { forecastLabel, formatAmount, isLowStock } from "@/lib/chemstock-ui";

/** 詳細に出す最近の入出庫の件数 */
const RECENT_COUNT = 5;

/** 在庫の詳細情報（/inventory/detail/[id]）。from=home ならホームへ戻る */
export function InventoryDetailScreen({ id, from }: { id: string; from?: string }) {
  const router = useRouter();
  const { ctx, data, selectedRoomId, stockFor, solventFor } = useScope();
  const { startDraft } = useDraft();
  const [thresholdOpen, setThresholdOpen] = useState(false);
  const detail = stockFor(id);
  const solvent = solventFor(detail);
  // 最近の入出庫は 5 件だけ取得し、全体の件数は数だけ数える（#90）
  const recent = useLogPages(detail ? [detail.id] : [], RECENT_COUNT, { withTotal: true });
  const logCount = recent.total ?? recent.logs.length;
  const low = detail ? isLowStock(detail) : false;
  const forecast = detail ? data.forecasts.find((item) => item.inventoryId === detail.id) : undefined;
  const startMovement = (type: "add" | "use") => {
    if (!detail) return;
    if (detail.room_id !== selectedRoomId) ctx.selectRoom(detail.room_id);
    startDraft({ roomId: detail.room_id, solventId: detail.solvent_id, type });
    router.push("/inventory/action/add?from=detail");
  };

  return <><ScreenHeader title="詳細情報" back={from === "home" ? "/home" : "/inventory"} />{detail && solvent ? <><Card className="cs-detail-card"><div className="cs-detail-head"><div><h2>{solvent.name}</h2><small>{data.rooms.find((item) => item.id === detail.room_id)?.name || "研究室不明"}</small></div><div className="cs-detail-amount"><small>現在量</small><strong className={`cs-big-amount ${low ? "cs-big-amount-low" : ""}`}>{formatAmount(detail.amount)}</strong></div></div>{low ? <p className="cs-detail-status cs-detail-low"><AlertTriangle size={16} aria-hidden="true" />下限（{formatAmount(detail.low_stock_threshold ?? 0)}）以下です</p> : forecast?.status === "forecast" && forecast.forecastAt ? <p className="cs-detail-status"><CalendarClock size={16} aria-hidden="true" />{forecastLabel(forecast.forecastAt)}</p> : null}<div className="cs-pair cs-detail-actions"><ActionButton label="使用を記録" onClick={() => startMovement("use")} /><ActionButton label="入庫を記録" onClick={() => startMovement("add")} secondary /></div><div className="cs-threshold"><span>下限値：{detail.low_stock_threshold == null ? "未設定" : formatAmount(detail.low_stock_threshold)}</span><button className="cs-small-button" onClick={() => setThresholdOpen(true)}>変更</button></div><Link className="cs-inline-link cs-detail-graph" href={"/graph"} onClick={() => sessionStorage.setItem(GRAPH_SOLVENT_KEY, detail.solvent_id)}>残量推移グラフを見る</Link><details className="cs-detail-props"><summary>CAS番号・分子式・分子量</summary><div className="cs-properties"><div><small>CAS番号</small><strong>{solvent.cas_number || "—"}</strong></div><div><small>分子式</small><strong>{solvent.formula || "—"}</strong></div><div><small>分子量</small><strong>{solvent.molecular_weight || "—"}</strong></div></div></details></Card><h3 className="cs-section-title">最近の入出庫</h3>{recent.loading ? <Card><p className="cs-muted">履歴を読み込み中…</p></Card> : recent.error ? <Card><p role="alert">{recent.error}</p></Card> : logCount ? <><ul className="cs-card cs-log-list" aria-label="最近の入出庫">{recent.logs.map((log) => <LogRow key={log.id} log={log} />)}</ul><button type="button" className="cs-inline-link cs-log-more" onClick={() => { if (detail.room_id !== selectedRoomId) ctx.selectRoom(detail.room_id); router.push(`/inventory/history?solvent=${encodeURIComponent(detail.solvent_id)}&from=detail&stock=${encodeURIComponent(detail.id)}`); }}>{logCount > RECENT_COUNT ? `入出庫履歴ですべて見る（${logCount}件）・取消・編集` : "入出庫履歴で取消・編集"}</button></> : <Card>履歴はありません。</Card>}</> : <Card>在庫が見つかりません。</Card>}
    {thresholdOpen && detail && <ThresholdDialog stock={detail} onClose={() => setThresholdOpen(false)} />}
  </>;
}
