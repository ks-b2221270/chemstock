"use client";

import { useEffect, useState } from "react";
import { useChemstock } from "@/components/chemstock-provider";
import { Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { loadErrorMessage } from "@/lib/error-messages";
import { formatAmount } from "@/lib/chemstock-ui";
import { createClient } from "@/lib/supabase/client";
import { EMPTY_USAGE_ANALYSIS, readUsageAnalysis, type UsageAnalysis } from "@/lib/supabase/usage-analysis";

/**
 * 利用履歴分析（/manage/admin/analysis）。期間内の使用・入庫の件数と、溶媒ごとの使用量。
 * 集計は DB で選んだ研究室・期間に絞って行う（#91）。共通データを取り直したときに集計も取り直す
 */
export function AnalysisScreen() {
  const { data, room, selectedRoomId } = useScope();
  const { lastSyncedAt } = useChemstock();
  const [analysisDays, setAnalysisDays] = useState("90");
  const [result, setResult] = useState<{ key: string; summary: UsageAnalysis; error: string } | null>(null);
  const roomName = room?.name || "";
  const key = `${selectedRoomId}:${analysisDays}`;
  useEffect(() => {
    if (!selectedRoomId) return;
    let cancelled = false;
    readUsageAnalysis(createClient(), selectedRoomId, Number(analysisDays))
      .then((summary) => { if (!cancelled) setResult({ key, summary, error: "" }); })
      .catch((cause) => { if (cancelled) return; console.error("ChemStock: 利用履歴分析の取得に失敗しました", cause); setResult({ key, summary: EMPTY_USAGE_ANALYSIS, error: loadErrorMessage(cause) }); });
    return () => { cancelled = true; };
  }, [key, selectedRoomId, analysisDays, lastSyncedAt]);
  // 研究室を選んでいない（全体管理者）ときは集計しない
  const current = !selectedRoomId ? { key, summary: EMPTY_USAGE_ANALYSIS, error: "" } : result?.key === key ? result : null;
  const summary = current?.summary ?? EMPTY_USAGE_ANALYSIS;
  // 同じ使用量の溶媒は、溶媒の一覧（名前順）の順に並べる
  const ranked = data.solvents.map((s) => ({ id: s.id, name: s.name, amount: summary.ranking.find((item) => item.solventId === s.id)?.amount ?? 0 })).filter((item) => item.amount > 0).sort((a, b) => b.amount - a.amount);
  const max = ranked[0]?.amount || 1;
  return <><ScreenHeader title="利用履歴分析" back="/manage/admin" />{roomName && <p className="cs-room-line">研究室：<strong>{roomName}</strong></p>}<label className="cs-field">期間<select value={analysisDays} onChange={(event) => setAnalysisDays(event.target.value)}><option value="30">1ヶ月</option><option value="90">3ヶ月</option><option value="365">1年</option></select></label>{!current ? <Card><p className="cs-muted">集計を読み込み中…</p></Card> : current.error ? <Card><p role="alert">{current.error}</p></Card> : <><Card><dl className="cs-metrics"><div><dt>使用</dt><dd>{summary.useCount}件</dd></div><div><dt>入庫</dt><dd>{summary.addCount}件</dd></div><div><dt>累計使用量</dt><dd>{formatAmount(summary.usedTotal)}</dd></div></dl></Card><h3 className="cs-section-title">使用量ランキング</h3>{ranked.length ? <div className="cs-card cs-rank"><table><caption className="sr-only">期間内の溶媒ごとの使用量（多い順）</caption><thead><tr><th scope="col">溶媒</th><th scope="col">使用量</th></tr></thead><tbody>{ranked.map((item) => <tr key={item.id}><th scope="row"><span className="cs-rank-name">{item.name}</span><span className="cs-rank-bar" aria-hidden="true"><span style={{ width: `${Math.max(2, (item.amount / max) * 100)}%` }} /></span></th><td>{formatAmount(item.amount)}</td></tr>)}</tbody></table></div> : <Card>この期間の使用記録はありません。</Card>}</>}</>;
}
