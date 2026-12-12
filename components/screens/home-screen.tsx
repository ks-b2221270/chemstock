"use client";

import Link from "next/link";
import { AlertTriangle, Bell, CalendarClock, ChevronRight, Plus, Search } from "lucide-react";
import { DqIcon } from "@/components/chemstock/dq-icon";
import { Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useNow } from "@/components/chemstock/use-now";
import { useScope } from "@/components/chemstock/use-scope";
import { dqLabel, dqStateFor, formatAmount, formatRatio, type Forecast, type Stock } from "@/lib/chemstock-ui";

// ホームのお知らせに出す予測の範囲。発注から納品までの期間（1〜2週間程度を想定）に余裕を持たせた日数。
const HOME_FORECAST_DAYS = 30;

/** ホーム（/home）。研究室の在庫の状況と、管理者には指定数量の状態を出す */
export function HomeScreen() {
  const { data, room, scopedStocks, namedStock, canAdmin, unreadCount } = useScope();
  const dqOverview = canAdmin ? data.adminOverview : null;
  const dqWarning = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
  const forecastFor = (stock: Stock): Forecast | undefined => data.forecasts.find((item) => item.inventoryId === stock.id);
  const low = scopedStocks.filter((stock) => stock.is_active && stock.low_stock_threshold != null && stock.amount <= stock.low_stock_threshold);
  const now = useNow();
  const horizon = now + HOME_FORECAST_DAYS * 86400000;
  const activeCount = scopedStocks.filter((stock) => stock.is_active).length;
  const upcoming = scopedStocks.filter((stock) => { const forecast = forecastFor(stock); return stock.is_active && forecast?.status === "forecast" && !!forecast.forecastAt && new Date(forecast.forecastAt).getTime() <= horizon; }).sort((a, b) => (forecastFor(a)?.forecastAt || "").localeCompare(forecastFor(b)?.forecastAt || ""));
  return <><ScreenHeader title="ホーム" />
    {room && <p className="cs-room-line">研究室：<strong>{room.name}</strong></p>}
    {canAdmin && (dqOverview ? (() => { const state = dqStateFor(dqOverview.totalRatio, dqWarning); return <div className={`cs-card cs-dq-status cs-dq-status-${state}`}>
      <Link className="cs-dq-status-row" href={"/manage/admin/designated-quantity"}><DqIcon state={state} size={22} /><span className="cs-row-body"><strong>指定数量：{dqLabel[state]}</strong><small>溶媒庫の合算倍率 {formatRatio(Number(dqOverview.totalRatio))} 倍</small></span><ChevronRight size={18} aria-hidden="true" /></Link>
      {unreadCount > 0 && <Link className="cs-dq-status-row cs-dq-status-notice" href={"/manage/admin/notifications"}><Bell size={18} aria-hidden="true" /><span className="cs-row-body"><strong>未確認の通知 {unreadCount}件</strong></span><ChevronRight size={18} aria-hidden="true" /></Link>}
    </div>; })() : <Link className="cs-card cs-dq-status cs-dq-status-row" href={"/manage/admin/designated-quantity"}><AlertTriangle size={20} aria-hidden="true" /><span className="cs-row-body"><strong>指定数量の状態を取得できませんでした</strong><small>指定数量モニターで確認してください</small></span><ChevronRight size={18} aria-hidden="true" /></Link>)}
    <Link className="cs-card cs-home-summary" href={"/inventory"} aria-label={`在庫の状況：管理中 ${activeCount}種類、下限以下 ${low.length}件、${HOME_FORECAST_DAYS}日以内に下限の見込み ${upcoming.length}件。在庫一覧を開く`}>
      <div><span>管理中</span><strong>{activeCount}<small>種類</small></strong></div>
      <div className={low.length ? "cs-home-summary-low" : ""}><span>下限以下</span><strong>{low.length > 0 && <AlertTriangle size={15} aria-hidden="true" />}{low.length}<small>件</small></strong></div>
      <div><span>{HOME_FORECAST_DAYS}日以内に下限</span><strong>{upcoming.length}<small>件</small></strong></div>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
    {low.length > 0 && <Card className="cs-alert"><><h2 className="cs-alert-title"><AlertTriangle size={18} aria-hidden="true" />下限以下</h2>{low.map((stock) => <Link className="cs-alert-row" href={`/inventory/detail/${stock.id}?from=home`} key={stock.id}><span>{namedStock(stock)}</span><span className="cs-alert-value">残量 {formatAmount(stock.amount)} ／ 下限 {formatAmount(stock.low_stock_threshold ?? 0)}<ChevronRight size={15} aria-hidden="true" /></span></Link>)}</></Card>}
    {upcoming.length > 0 && <Card className="cs-soon"><><h2 className="cs-alert-title cs-alert-title-soon"><CalendarClock size={18} aria-hidden="true" />{HOME_FORECAST_DAYS}日以内に下限に届く見込み</h2>{upcoming.map((stock) => <Link className="cs-alert-row" href={`/inventory/detail/${stock.id}?from=home`} key={stock.id}><span>{namedStock(stock)}</span><span className="cs-alert-value">{new Date(forecastFor(stock)!.forecastAt!).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}頃<ChevronRight size={15} aria-hidden="true" /></span></Link>)}</></Card>}
    <div className="cs-home-links"><Link className="cs-home-link" href={"/inventory/adjust"}><Plus size={20} aria-hidden="true" />登録・使用</Link><Link className="cs-home-link" href={"/inventory"}><Search size={20} aria-hidden="true" />在庫一覧</Link></div>
  </>;
}
