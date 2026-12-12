"use client";

import { useState } from "react";
import Link from "next/link";
import { CancelLogDialog } from "@/components/chemstock/cancel-log-dialog";
import { LogRow } from "@/components/chemstock/log-row";
import { RoomPicker } from "@/components/chemstock/room-picker";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";

/**
 * 入出庫履歴（/inventory/history）。solvent で溶媒を絞り込んだ状態で開ける。
 * 在庫詳細から来たとき（from=detail&stock=在庫ID）は、戻り先をその詳細にする。
 */
export function InventoryHistoryScreen({ solvent, from, stock }: { solvent?: string; from?: string; stock?: string }) {
  const { data, scopedStocks, scopedLogs, inventoryFor, solventFor } = useScope();
  const [filterSolvent, setFilterSolvent] = useState(solvent || "");
  const [pageSize, setPageSize] = useState(20);
  const [cancelId, setCancelId] = useState("");
  const selectableSolvents = data.solvents.filter((item) => scopedStocks.some((target) => target.solvent_id === item.id && target.is_active));
  const filteredLogs = scopedLogs.filter((log) => !filterSolvent || inventoryFor(log)?.solvent_id === filterSolvent).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));

  return <><ScreenHeader title="入出庫履歴" back={from === "detail" && stock ? `/inventory/detail/${encodeURIComponent(stock)}` : "/inventory/adjust"} /><RoomPicker /><label className="cs-field">溶媒<select value={filterSolvent} onChange={(event) => { setFilterSolvent(event.target.value); setPageSize(20); }}><option value="">すべて</option>{selectableSolvents.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {filteredLogs.length ? <ul className="cs-card cs-log-list" aria-label="入出庫履歴">{filteredLogs.slice(0, pageSize).map((log) => <LogRow key={log.id} log={log} name={solventFor(inventoryFor(log))?.name} actions={log.status === "active" ? <div className="cs-log-actions"><Link className="cs-small-button cs-log-action" href={`/inventory/history/${log.id}/edit`}>編集</Link><button type="button" className="cs-small-button cs-log-action danger" onClick={() => setCancelId(log.id)}>取消</button></div> : undefined} />)}</ul> : <Card><p className="cs-muted">履歴はありません。</p></Card>}
    {filteredLogs.length > pageSize && <ActionButton label="さらに表示" onClick={() => setPageSize((size) => size + 20)} secondary />}
    {cancelId && <CancelLogDialog logId={cancelId} onClose={() => setCancelId("")} />}
  </>;
}
