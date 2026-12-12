"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { RoomPicker } from "@/components/chemstock/room-picker";
import { Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { SEARCH_QUERY_KEY } from "@/components/chemstock/session-state";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount, isLowStock } from "@/lib/chemstock-ui";

/** 在庫一覧（/inventory）。選択中の研究室の利用中の在庫を、下限以下を先頭に並べる */
export function InventoryListScreen() {
  const { scopedStocks, solventFor, namedStock } = useScope();
  const [query, setQuery] = useState(() => typeof window === "undefined" ? "" : sessionStorage.getItem(SEARCH_QUERY_KEY) || "");
  useEffect(() => { sessionStorage.setItem(SEARCH_QUERY_KEY, query); }, [query]);

  const keyword = query.trim().toLowerCase();
  const casKeyword = keyword.replaceAll("-", "");
  const listed = scopedStocks.filter((stock) => stock.is_active && (!keyword || namedStock(stock).toLowerCase().includes(keyword) || (casKeyword !== "" && (solventFor(stock)?.cas_number || "").replaceAll("-", "").includes(casKeyword))))
    .sort((a, b) => Number(isLowStock(b)) - Number(isLowStock(a)) || namedStock(a).localeCompare(namedStock(b), "ja"));
  const lowCount = listed.filter(isLowStock).length;

  return <><ScreenHeader title="在庫一覧" /><RoomPicker />
    <form role="search" onSubmit={(event) => { event.preventDefault(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }}><label className="cs-field">絞り込み（溶媒名・CAS番号）<input type="search" enterKeyHint="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="例: メタノール、67-56-1" /></label></form>
    <div className="cs-filter-status" aria-live="polite">{keyword ? <><span>「{query.trim()}」で絞り込み中：{listed.length}件</span><button type="button" className="cs-small-button" onClick={() => setQuery("")}>解除</button></> : <span>{listed.length}件{lowCount ? `（下限以下 ${lowCount}件）` : ""}</span>}</div>
    {listed.length ? <ul className="cs-card cs-managed-list cs-stock-list" aria-label="在庫一覧">{listed.map((stock) => <li key={stock.id}><Link className="cs-stock-link" href={`/inventory/detail/${stock.id}`}><span className="cs-row-body"><strong>{namedStock(stock)}</strong><small>CAS: {solventFor(stock)?.cas_number || "—"}</small>{isLowStock(stock) && <small className="cs-low-label"><AlertTriangle size={13} aria-hidden="true" />下限以下</small>}</span><strong className="cs-tabular cs-row-amount">{formatAmount(stock.amount)}</strong><ChevronRight size={17} aria-hidden="true" /></Link></li>)}</ul> : <Card>{keyword ? "条件に合う在庫はありません。" : "表示できる在庫はありません。"}</Card>}
  </>;
}
