"use client";

import { AlertTriangle } from "lucide-react";
import { Forecast, Stock, StockLog, formatAmount } from "@/lib/chemstock-ui";
import { quantityAxis } from "@/lib/stock-chart";

const forecastText = (stock: Stock, forecast?: Forecast) => {
  if (stock.low_stock_threshold == null) return "—";
  if (stock.amount <= stock.low_stock_threshold) return "下限以下";
  if (!forecast) return "—";
  if (forecast.status === "forecast" && forecast.forecastAt) return `${new Date(forecast.forecastAt).toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" })}頃`;
  if (forecast.status === "no_outbound_history") return "予測なし（使用の記録なし）";
  if (forecast.status === "beyond_horizon") return "1年以上先";
  return "—";
};

/**
 * 残量推移グラフ。logs には、期間の始まり以降のこの在庫の有効な記録を渡す（それより前の記録は要らない）。
 * 始まりの残量は「現在量 − 始まり以降の記録の合計」で求める（在庫量は記録の Command でだけ変わるため、開始量＋全記録の合計と同じ）。
 */
export function StockTrend({ stock, logs, periodDays, now, name, roomName, forecast }: { stock: Stock; logs: StockLog[]; periodDays: number; now: number; name: string; roomName: string; forecast?: Forecast }) {
  const start = Math.min(now, Math.max(new Date(stock.opened_at).getTime(), now - periodDays * 86400000));
  const active = logs.filter((log) => log.inventory_id === stock.id && log.status === "active")
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
  let amount = stock.amount - active.filter((log) => new Date(log.occurred_at).getTime() >= start)
    .reduce((total, log) => total + log.change_amount, 0);
  const points = [{ time: start, amount }];
  for (const log of active) {
    const time = new Date(log.occurred_at).getTime();
    if (time < start || time > now) continue;
    amount += log.change_amount;
    points.push({ time, amount });
  }
  const changes = points.length - 1;

  const threshold = stock.low_stock_threshold;
  const belowThreshold = threshold != null && stock.amount <= threshold;
  const duration = Math.max(1, now - start);
  const axis = quantityAxis(Math.max(stock.amount, threshold ?? 0, ...points.map((point) => point.amount)));
  const left = Math.max(52, ...axis.ticks.map((tick) => tick.label.length * 8 + 12));
  const right = 344;
  const top = 24;
  const bottom = 204;
  const x = (time: number) => now === start ? right : left + (time - start) / duration * (right - left);
  const y = (litres: number) => bottom - Math.max(0, litres) / axis.maximum * (bottom - top);
  // 在庫は記録した時点で一度に変わるので、次の記録までは水平、記録の時点で垂直に描く（階段状）。
  const stepPath = points.map((point, index) => index === 0 ? `M${x(point.time)},${y(point.amount)}` : `H${x(point.time)}V${y(point.amount)}`).join("")
    + `H${x(now)}V${y(stock.amount)}`;
  const dateFormat = new Intl.DateTimeFormat("ja-JP", { month: "numeric", day: "numeric" });
  const shortPeriod = duration < 2 * 86400000;
  const timeFormat = new Intl.DateTimeFormat("ja-JP", shortPeriod ? { hour: "2-digit", minute: "2-digit" } : { month: "numeric", day: "numeric" });
  const dateTickCount = duration < 60000 ? 2 : shortPeriod ? 3 : 4;
  const dateTicks = Array.from({ length: dateTickCount }, (_, index) => start + (now - start) * index / (dateTickCount - 1));
  const thresholdText = threshold == null ? "未設定" : formatAmount(threshold);
  const forecastLabel = forecastText(stock, forecast);
  const summary = `現在${formatAmount(stock.amount)}、下限${thresholdText}、下限到達の見込み${forecastLabel}。`;

  return <div className="cs-card cs-chart-card">
    <h2 className="cs-chart-title">{roomName} ／ {name}の残量推移</h2>
    <dl className={`cs-trend-summary ${belowThreshold ? "cs-trend-summary-low" : ""}`}>
      <div><dt>現在量</dt><dd>{belowThreshold && <AlertTriangle size={15} aria-hidden="true" />}{formatAmount(stock.amount)}</dd></div>
      <div><dt>下限</dt><dd>{thresholdText}</dd></div>
      <div><dt>下限到達</dt><dd className="cs-trend-forecast">{forecastLabel.replace(/（(.+)）$/, "")}{/（.+）$/.test(forecastLabel) && <small>{forecastLabel.match(/（(.+)）$/)?.[1]}</small>}</dd></div>
    </dl>
    <p className="cs-chart-period">{dateFormat.format(start)} 〜 {dateFormat.format(now)}　期間内の記録 {changes} 件</p>
    <svg className="cs-chart cs-trend-chart" viewBox="0 0 360 240" role="img" aria-label={`${name}の残量推移。縦軸はリットル、0から${axis.maximum} L。${summary}`}>
      {threshold != null && <rect x={left} y={y(threshold)} width={right - left} height={bottom - y(threshold)} fill="#fbf1e3" />}
      {dateTicks.map((time, index) => {
        const position = left + index / (dateTickCount - 1) * (right - left);
        return <g key={index}>
          <line x1={position} y1={top} x2={position} y2={bottom} stroke="#e8eeea" strokeDasharray="2 4" />
          <text x={position} y="228" textAnchor={index === 0 ? "start" : index === dateTicks.length - 1 ? "end" : "middle"} fontSize="14" fill="#52675a">{duration < 60000 ? index === 0 ? "開始" : "現在" : timeFormat.format(time)}</text>
        </g>;
      })}
      {axis.ticks.map((tick) => <g key={tick.value}>
        <line x1={left} y1={y(tick.value)} x2={right} y2={y(tick.value)} stroke={tick.value === 0 ? "#9db0a6" : "#dbe6e0"} />
        <text x={left - 10} y={y(tick.value)} textAnchor="end" dominantBaseline="middle" fontSize="14" fill="#52675a">{tick.label}</text>
      </g>)}
      <text x={left - 10} y="10" textAnchor="end" fontSize="12" fill="#52675a">L</text>
      <line x1={left} y1={top} x2={left} y2={bottom} stroke="#9db0a6" />
      {threshold != null && <line x1={left} y1={y(threshold)} x2={right} y2={y(threshold)} stroke="#a06116" strokeWidth="2" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
      <path d={stepPath} fill="none" stroke="#2e6b58" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {changes <= 16 && points.slice(1).map((point, index) => <circle key={index} cx={x(point.time)} cy={y(point.amount)} r="3" fill="white" stroke="#2e6b58" strokeWidth="1.5"><title>{`${new Date(point.time).toLocaleString("ja-JP")}：${formatAmount(point.amount)}`}</title></circle>)}
      <circle cx={x(now)} cy={y(stock.amount)} r="4.5" fill="#2e6b58" stroke="white" strokeWidth="2"><title>{`現在：${formatAmount(stock.amount)}`}</title></circle>
    </svg>
    <div className="cs-trend-legend">
      <span><i className="cs-trend-line" />残量</span>
      {threshold != null ? <span className="cs-trend-limit"><i className="cs-trend-line" />下限 {formatAmount(threshold)}</span> : <span className="cs-trend-nolimit">下限未設定（詳細情報から設定できます）</span>}
    </div>
    <p className="cs-chart-legend">{changes ? "記録した時点で残量が変わる階段状の線です。白い点が記録です。" : "期間内に入出庫の記録はありません。"}</p>
  </div>;
}
