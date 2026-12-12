"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronRight, History } from "lucide-react";
import { useDraft } from "@/components/chemstock/draft-context";
import { RoomPicker } from "@/components/chemstock/room-picker";
import { Card, LinkRow, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount, isLowStock } from "@/lib/chemstock-ui";

/** 登録・使用（/inventory/adjust）。溶媒を選ぶと数量入力へ進む */
export function AdjustScreen() {
  const router = useRouter();
  const { data, selectedRoomId, scopedStocks } = useScope();
  const { startDraft } = useDraft();
  const selectableSolvents = data.solvents.filter((solvent) => scopedStocks.some((stock) => stock.solvent_id === solvent.id && stock.is_active));
  return <><ScreenHeader title="登録・使用" /><RoomPicker />
    <h2 className="cs-field" id="cs-solvent-label">溶媒を選ぶ</h2>
    {data.account.role === "global_admin" && !selectedRoomId ? <Card><p className="cs-muted">研究室を選ぶと溶媒が表示されます。</p></Card> : selectableSolvents.length ? <ul className="cs-option-list cs-solvent-choices" aria-labelledby="cs-solvent-label">{selectableSolvents.map((solvent) => { const stock = scopedStocks.find((item) => item.solvent_id === solvent.id && item.is_active); return <li key={solvent.id}><button type="button" className="cs-option cs-solvent-choice" onClick={() => { startDraft({ solventId: solvent.id, roomId: selectedRoomId }); router.push("/inventory/action/add"); }}><span className="cs-row-body"><strong>{solvent.name}</strong>{stock && isLowStock(stock) && <small className="cs-low-label"><AlertTriangle size={13} aria-hidden="true" />下限以下</small>}</span>{stock && <strong className="cs-tabular cs-row-amount">{formatAmount(stock.amount)}</strong>}<ChevronRight size={17} aria-hidden="true" /></button></li>; })}</ul> : <Card><p className="cs-muted">溶媒が登録されていません。</p></Card>}
    <h2 className="cs-field">記録を確認・訂正する</h2><LinkRow title="入出庫履歴" href="/inventory/history" icon={<History size={21} />} sub="時刻・用途の確認、記録の取消・編集" />
  </>;
}
