"use client";

import { useEffect, useState } from "react";
import { StockTrend } from "@/components/stock-trend";
import { Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { GRAPH_SOLVENT_KEY } from "@/components/chemstock/session-state";
import { useNow } from "@/components/chemstock/use-now";
import { useScope } from "@/components/chemstock/use-scope";
import { useTrendLogs } from "@/components/chemstock/use-trend-logs";

const PERIOD_KEY = "chemstock-graph-period";

/** 残量推移（/graph・/graph/forecast）。選んだ溶媒と期間は画面をまたいで覚えておく */
export function GraphScreen() {
  const { data, room, scopedStocks } = useScope();
  const now = useNow();
  const [period, setPeriod] = useState(() => typeof window === "undefined" ? "30" : sessionStorage.getItem(PERIOD_KEY) || "30");
  const [graphSolventId, setGraphSolventId] = useState(() => typeof window === "undefined" ? "" : sessionStorage.getItem(GRAPH_SOLVENT_KEY) || "");
  useEffect(() => { sessionStorage.setItem(PERIOD_KEY, period); }, [period]);
  useEffect(() => { sessionStorage.setItem(GRAPH_SOLVENT_KEY, graphSolventId); }, [graphSolventId]);
  const roomName = room?.name || "";
  const solventName = (id: string) => data.solvents.find((s) => s.id === id)?.name || "不明";
  const activeStock = scopedStocks.filter((s) => s.is_active);
  const solventId = graphSolventId || activeStock[0]?.solvent_id || "";
  const stock = activeStock.find((item) => item.solvent_id === solventId);
  // 選んだ在庫の、期間内の記録だけを取得する（#91）
  const trend = useTrendLogs(stock?.id, new Date(now - Number(period) * 86400000).toISOString());
  return <>
    <ScreenHeader title="残量推移" />
    {roomName && <p className="cs-room-line">研究室：<strong>{roomName}</strong></p>}
    <div className="cs-two-selects">
      <label className="cs-field">溶媒<select value={solventId} onChange={(event) => setGraphSolventId(event.target.value)}>{activeStock.map((item) => <option key={item.id} value={item.solvent_id}>{solventName(item.solvent_id)}</option>)}</select></label>
      <label className="cs-field">実績期間<select value={period} onChange={(event) => setPeriod(event.target.value)}><option value="7">1週間</option><option value="30">1ヶ月</option><option value="90">3ヶ月</option><option value="365">1年</option></select></label>
    </div>
    {stock ? trend.loading ? <Card><p className="cs-muted">残量推移を読み込み中…</p></Card> : trend.error ? <Card><p role="alert">{trend.error}</p></Card> : <StockTrend stock={stock} logs={trend.logs} periodDays={Number(period)} now={now} name={solventName(stock.solvent_id)} roomName={roomName} forecast={data.forecasts.find((item) => item.inventoryId === stock.id)} /> : <Card>表示できる在庫がありません。</Card>}
  </>;
}
