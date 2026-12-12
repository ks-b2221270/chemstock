"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CancelLogDialog } from "@/components/chemstock/cancel-log-dialog";
import { LogRow } from "@/components/chemstock/log-row";
import { RoomPicker } from "@/components/chemstock/room-picker";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useLogPages } from "@/components/chemstock/use-logs";
import { useScope } from "@/components/chemstock/use-scope";
import type { StockLog } from "@/lib/chemstock-ui";

/**
 * 入出庫履歴（/inventory/history）。solvent で溶媒を絞り込んだ状態で開ける。
 * 在庫詳細から来たとき（from=detail&stock=在庫ID）は、戻り先をその詳細にする。
 */
/** 1 回に取得する件数 */
const PAGE_SIZE = 20;

export function InventoryHistoryScreen({ solvent, from, stock }: { solvent?: string; from?: string; stock?: string }) {
  const { data, scopedStocks, inventoryFor, solventFor } = useScope();
  const [filterSolvent, setFilterSolvent] = useState(solvent || "");
  const [cancelLog, setCancelLog] = useState<StockLog | null>(null);
  // 溶媒の絞り込みはサーバー側の条件にする（対象の在庫の ID で取得する）
  const inventoryIds = useMemo(() => scopedStocks.filter((item) => !filterSolvent || item.solvent_id === filterSolvent).map((item) => item.id), [scopedStocks, filterSolvent]);
  const { logs, hasMore, loading, loadingMore, error, loadMore } = useLogPages(inventoryIds, PAGE_SIZE);
  const selectableSolvents = data.solvents.filter((item) => scopedStocks.some((target) => target.solvent_id === item.id && target.is_active));

  return <><ScreenHeader title="入出庫履歴" back={from === "detail" && stock ? `/inventory/detail/${encodeURIComponent(stock)}` : "/inventory/adjust"} /><RoomPicker /><label className="cs-field">溶媒<select value={filterSolvent} onChange={(event) => setFilterSolvent(event.target.value)}><option value="">すべて</option>{selectableSolvents.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {loading ? <Card><p className="cs-muted">履歴を読み込み中…</p></Card> : error && !logs.length ? <Card><p role="alert">{error}</p></Card> : logs.length ? <ul className="cs-card cs-log-list" aria-label="入出庫履歴">{logs.map((log) => <LogRow key={log.id} log={log} name={solventFor(inventoryFor(log))?.name} actions={log.status === "active" ? <div className="cs-log-actions"><Link className="cs-small-button cs-log-action" href={`/inventory/history/${log.id}/edit`}>編集</Link><button type="button" className="cs-small-button cs-log-action danger" onClick={() => setCancelLog(log)}>取消</button></div> : undefined} />)}</ul> : <Card><p className="cs-muted">履歴はありません。</p></Card>}
    {!loading && error && logs.length > 0 && <p className="cs-message" role="alert">{error}</p>}
    {!loading && hasMore && <ActionButton label={loadingMore ? "読み込み中…" : "さらに表示"} onClick={() => { void loadMore(); }} secondary disabled={loadingMore} />}
    {cancelLog && <CancelLogDialog log={cancelLog} onClose={() => setCancelLog(null)} />}
  </>;
}
