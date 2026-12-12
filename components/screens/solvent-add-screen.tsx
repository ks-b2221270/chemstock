"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors, type FieldErrors } from "@/components/use-field-errors";
import { ChangeList } from "@/components/chemstock/change-list";
import { dqError, operatorError, reasonError } from "@/components/chemstock/form-rules";
import { ActionButton, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount } from "@/lib/chemstock-ui";

const emptySolvent = { name: "", cas_number: "", formula: "", molecular_weight: "" };

/** 溶媒を追加（/manage/types/new）。登録済みの溶媒を研究室で使い始める（再開も）。全体管理者は新しい溶媒をマスタに登録できる */
export function SolventAddScreen() {
  const router = useRouter();
  const { ctx, data, selectedRoomId, room, scopedStocks } = useScope();
  const roomName = room?.name || "";
  const [targetId, setTargetId] = useState("");
  const [newSolvent, setNewSolvent] = useState(emptySolvent);
  const [manageOperator, setManageOperator] = useState("");
  const [manageReason, setManageReason] = useState("");
  const [manageError, setManageError] = useState("");
  const [manageSaving, setManageSaving] = useState(false);
  const [newDesignatedQuantity, setNewDesignatedQuantity] = useState("");
  const [manageAction, setManageAction] = useState<"activate" | "create">("activate");
  const [manageConfirm, setManageConfirm] = useState<"" | "activate" | "create">("");
  const manageForm = useFieldErrors();
  const modalRef = useDialog(!!manageConfirm, () => setManageConfirm(""));
  const manageErrors: Record<"activate" | "create", FieldErrors> = {
    activate: { target: !targetId ? "追加する溶媒を選択してください。" : undefined, operator: operatorError(manageOperator), reason: reasonError(manageReason) },
    create: { operator: operatorError(manageOperator), reason: reasonError(manageReason), name: !newSolvent.name.trim() ? "溶媒名を入力してください。" : undefined, cas_number: !newSolvent.cas_number.trim() ? "CAS番号を入力してください。" : undefined, dq: newDesignatedQuantity ? dqError(newDesignatedQuantity) : undefined },
  };
  const manageCheck = manageForm.bind(manageErrors[manageAction]);
  const available = data.solvents.filter((s) => !scopedStocks.some((stock) => stock.solvent_id === s.id && stock.is_active));
  const canCreateMaster = data.account.role === "global_admin";
  const confirmManaged = (action: "activate" | "create") => {
    if (manageSaving) return;
    setManageAction(action); setManageError("");
    if (!manageForm.bind(manageErrors[action]).check()) return;
    if (action === "activate" && !selectedRoomId) { setManageError("研究室を選択してください。"); return; }
    setManageConfirm(action);
  };
  const saveManaged = async (action: "activate" | "create") => {
    if (manageSaving) return;
    setManageSaving(true); setManageError("");
    try {
      if (action === "activate") await ctx.runActivateRoomSolvent(selectedRoomId, targetId, manageOperator.trim(), manageReason.trim());
      else await ctx.runAdminManagementCommand("create_solvent", null, { name: newSolvent.name.trim(), casNumber: newSolvent.cas_number.trim(), formula: newSolvent.formula.trim() || null, molecularWeight: newSolvent.molecular_weight.trim() || null, designatedQuantity: newDesignatedQuantity || null, operatorName: manageOperator.trim(), reason: manageReason.trim() });
      setManageOperator(""); setManageReason(""); setTargetId("");
      if (action === "create") { setNewSolvent(emptySolvent); setNewDesignatedQuantity(""); }
      setManageConfirm("");
      router.push("/manage/types");
    } catch (cause) { setManageConfirm(""); setManageError(cause instanceof Error ? cause.message : "保存に失敗しました。"); }
    finally { setManageSaving(false); }
  };
  const confirmDialog = () => { const target = data.solvents.find((s) => s.id === targetId); const resumed = scopedStocks.some((stock) => stock.solvent_id === targetId && !stock.is_active); return <div className="cs-overlay"><div ref={modalRef} className="cs-modal" role="dialog" aria-modal="true" aria-labelledby="cs-manage-confirm-title">{manageConfirm === "activate" ? <><h2 id="cs-manage-confirm-title">{resumed ? "この溶媒の利用を再開しますか？" : "この溶媒を追加しますか？"}</h2><ChangeList rows={[{ label: "研究室", after: roomName || "—" }, { label: "溶媒", after: target ? `${target.name}（${target.cas_number || "CAS未設定"}）` : "—" }, { label: "状態", before: resumed ? "利用停止中" : "未追加", after: resumed ? "利用中" : `利用中（残量 ${formatAmount(0)}）` }]} /></> : <><h2 id="cs-manage-confirm-title">新しい溶媒を登録しますか？</h2><ChangeList rows={[{ label: "溶媒名", after: newSolvent.name.trim() }, { label: "CAS番号", after: newSolvent.cas_number.trim() }, { label: "分子式", after: newSolvent.formula.trim() || "—" }, { label: "分子量", after: newSolvent.molecular_weight.trim() || "—" }, { label: "指定数量", after: newDesignatedQuantity ? formatAmount(Number(newDesignatedQuantity)) : "未設定" }]} /></>}<ChangeList rows={[{ label: "実操作者", after: manageOperator.trim() }, { label: "理由", after: manageReason.trim() }]} />{manageError && <p className="cs-message" role="alert">{manageError}</p>}<div className="cs-pair"><ActionButton label="修正する" onClick={() => setManageConfirm("")} secondary disabled={manageSaving} /><ActionButton label={manageConfirm === "activate" ? (resumed ? "再開する" : "追加する") : "登録する"} onClick={() => { if (manageConfirm) void saveManaged(manageConfirm); }} disabled={manageSaving} /></div></div></div>; };

  return <><ScreenHeader title="溶媒を追加" back="/manage/types" /><p className="cs-muted">{roomName ? `${roomName}で` : ""}使う溶媒を追加します。利用停止中の溶媒を選ぶと、利用を再開します。</p><label className="cs-field">追加する溶媒<span className="cs-field-hint">ChemStock に登録済みの溶媒から選びます。</span><select {...manageCheck.field("target")} value={targetId} onChange={(event) => setTargetId(event.target.value)}><option value="">選択してください</option>{available.map((s) => <option key={s.id} value={s.id}>{s.name}（{s.cas_number || "CAS未設定"}）{scopedStocks.some((stock) => stock.solvent_id === s.id && !stock.is_active) ? "・利用停止中" : ""}</option>)}</select></label>{manageCheck.error("target")}<label className="cs-field">実操作者名 <em>必須</em><input {...manageCheck.field("operator")} value={manageOperator} onChange={(event) => setManageOperator(event.target.value)} maxLength={100} /></label>{manageCheck.error("operator")}<label className="cs-field">理由 <em>必須</em><input {...manageCheck.field("reason")} value={manageReason} onChange={(event) => setManageReason(event.target.value)} maxLength={200} /></label>{manageCheck.error("reason")}{manageError && <p className="cs-message" role="alert">{manageError}</p>}<div className="cs-actions"><ActionButton label="この溶媒を追加" onClick={() => confirmManaged("activate")} disabled={!available.length || manageSaving} /></div>{canCreateMaster && <details className="cs-card"><summary>一覧にない溶媒を新しく登録</summary>{(["name", "cas_number", "formula", "molecular_weight"] as const).map((key) => <Fragment key={key}><label className="cs-field">{key === "name" ? "溶媒名" : key === "cas_number" ? "CAS番号" : key === "formula" ? "分子式" : "分子量"}{(key === "name" || key === "cas_number") && <em>必須</em>}<input {...manageCheck.field(key)} value={newSolvent[key]} onChange={(event) => setNewSolvent({ ...newSolvent, [key]: event.target.value })} /></label>{manageCheck.error(key)}</Fragment>)}<label className="cs-field">指定数量（L、任意）<input {...manageCheck.field("dq")} type="number" min="0.01" step="0.01" value={newDesignatedQuantity} onChange={(event) => setNewDesignatedQuantity(event.target.value)} /></label>{manageCheck.error("dq")}<p className="cs-muted">登録には上の実操作者名と理由を使用します。</p><ActionButton label="確認して登録" onClick={() => confirmManaged("create")} disabled={manageSaving} /></details>}{manageConfirm && confirmDialog()}</>;
}
