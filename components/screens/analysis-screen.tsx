"use client";

import { useState } from "react";
import { Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useNow } from "@/components/chemstock/use-now";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount } from "@/lib/chemstock-ui";

/** 利用履歴分析（/manage/admin/analysis）。期間内の使用・入庫の件数と、溶媒ごとの使用量 */
export function AnalysisScreen() {
  const { data, room, scopedStocks, scopedLogs } = useScope();
  const [analysisDays, setAnalysisDays] = useState("90");
  const roomName = room?.name || "";
  const now = useNow();
  const cutoff = now - Number(analysisDays) * 86400000;
  const inRange = scopedLogs.filter((l) => l.status === "active" && new Date(l.occurred_at).getTime() >= cutoff);
  const uses = inRange.filter((l) => l.change_amount < 0);
  const adds = inRange.filter((l) => l.change_amount > 0);
  const used = uses.reduce((sum, l) => sum - l.change_amount, 0);
  const ranked = data.solvents.map((s) => ({ id: s.id, name: s.name, amount: uses.filter((l) => scopedStocks.find((stock) => stock.id === l.inventory_id)?.solvent_id === s.id).reduce((sum, l) => sum - l.change_amount, 0) })).filter((item) => item.amount > 0).sort((a, b) => b.amount - a.amount);
  const max = ranked[0]?.amount || 1;
  return <><ScreenHeader title="利用履歴分析" back="/manage/admin" />{roomName && <p className="cs-room-line">研究室：<strong>{roomName}</strong></p>}<label className="cs-field">期間<select value={analysisDays} onChange={(event) => setAnalysisDays(event.target.value)}><option value="30">1ヶ月</option><option value="90">3ヶ月</option><option value="365">1年</option></select></label><Card><dl className="cs-metrics"><div><dt>使用</dt><dd>{uses.length}件</dd></div><div><dt>入庫</dt><dd>{adds.length}件</dd></div><div><dt>累計使用量</dt><dd>{formatAmount(used)}</dd></div></dl></Card><h3 className="cs-section-title">使用量ランキング</h3>{ranked.length ? <div className="cs-card cs-rank"><table><caption className="sr-only">期間内の溶媒ごとの使用量（多い順）</caption><thead><tr><th scope="col">溶媒</th><th scope="col">使用量</th></tr></thead><tbody>{ranked.map((item) => <tr key={item.id}><th scope="row"><span className="cs-rank-name">{item.name}</span><span className="cs-rank-bar" aria-hidden="true"><span style={{ width: `${Math.max(2, (item.amount / max) * 100)}%` }} /></span></th><td>{formatAmount(item.amount)}</td></tr>)}</tbody></table></div> : <Card>この期間の使用記録はありません。</Card>}</>;
}
