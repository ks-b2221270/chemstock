"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DeactivateDialog } from "@/components/chemstock/deactivate-dialog";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount, type Stock } from "@/lib/chemstock-ui";

/** 研究室で使う溶媒（/manage/types）。残量 0 L の溶媒は利用停止できる */
export function SolventTypesScreen() {
  const router = useRouter();
  const { data, room, scopedStocks, stockFor } = useScope();
  const [targetId, setTargetId] = useState("");
  const roomName = room?.name || "";
  const inUse = scopedStocks.filter((stock) => stock.is_active);
  const stopped = scopedStocks.filter((stock) => !stock.is_active);
  const row = (stock: Stock) => { const solvent = data.solvents.find((s) => s.id === stock.solvent_id); return <li className="cs-managed" key={stock.id}><span className="cs-row-body"><strong>{solvent?.name || "不明な溶媒"}</strong><small>CAS {solvent?.cas_number || "—"}</small></span>{stock.is_active ? <><span className="cs-managed-amount">{formatAmount(stock.amount)}</span>{stock.amount === 0 && <button type="button" className="cs-small-button danger" onClick={() => setTargetId(stock.id)}>利用停止</button>}</> : <span className="cs-managed-amount">利用停止中</span>}</li>; };
  return <><ScreenHeader title="研究室で使う溶媒" back="/manage" />{roomName && <p className="cs-room-line">研究室：<strong>{roomName}</strong></p>}<p className="cs-muted">在庫一覧や登録・使用に出る溶媒です。使わなくなった溶媒は、残量がなくなると「利用停止」を押せます。</p><div className="cs-actions"><ActionButton label="＋ 溶媒を追加" onClick={() => router.push("/manage/types/new")} /></div>
    <h3 className="cs-section-title">利用中（{inUse.length}件）</h3>{inUse.length ? <ul className="cs-card cs-managed-list">{inUse.map(row)}</ul> : <Card>利用中の溶媒はありません。</Card>}
    {stopped.length > 0 && <><h3 className="cs-section-title">利用停止中（{stopped.length}件）</h3><ul className="cs-card cs-managed-list">{stopped.map(row)}</ul><p className="cs-muted">再開するときは「溶媒を追加」で選びます。</p></>}
    {targetId && <DeactivateDialog stock={stockFor(targetId)} onClose={() => setTargetId("")} />}</>;
}
