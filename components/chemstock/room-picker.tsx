"use client";

import { useChemstock } from "@/components/chemstock-provider";
import { useDraft } from "@/components/chemstock/draft-context";
import { GRAPH_SOLVENT_KEY } from "@/components/chemstock/session-state";

/**
 * 対象の研究室。全体管理者は選べ、ほかのロールは所属研究室の名前だけを出す。
 * 研究室を変えると、登録・使用の下書きとグラフの溶媒の選択を消す（別の研究室の溶媒を引き継がないため）。
 */
export function RoomPicker() {
  const { data, selectedRoomId, selectRoom } = useChemstock();
  const { clearDraft } = useDraft();
  if (!data) return null;
  if (data.account.role !== "global_admin") {
    const room = data.rooms.find((item) => item.id === selectedRoomId);
    return <p className="cs-room-line">研究室：<strong>{room?.name || "未設定"}</strong></p>;
  }
  return <label className="cs-field">対象研究室<select value={selectedRoomId} onChange={(event) => { selectRoom(event.target.value); sessionStorage.removeItem(GRAPH_SOLVENT_KEY); clearDraft(); }}><option value="">選択してください</option>{data.rooms.map((r) => <option value={r.id} key={r.id}>{r.name}</option>)}</select></label>;
}
