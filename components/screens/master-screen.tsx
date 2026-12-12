"use client";

import { useState } from "react";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors } from "@/components/use-field-errors";
import { ChangeList } from "@/components/chemstock/change-list";
import { DQ_PATTERN, dqError, operatorError, reasonError } from "@/components/chemstock/form-rules";
import { ActionButton, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";
import { formatAmount } from "@/lib/chemstock-ui";

/** 溶媒マスタ管理（/manage/admin/master）。指定数量は全体管理者だけが変更できる */
export function MasterScreen() {
  const { ctx, data } = useScope();
  const [masterEditId, setMasterEditId] = useState("");
  const [masterValue, setMasterValue] = useState("");
  const [masterOperator, setMasterOperator] = useState("");
  const [masterReason, setMasterReason] = useState("");
  const [masterError, setMasterError] = useState("");
  const [saving, setSaving] = useState(false);
  const masterForm = useFieldErrors();
  const masterCheck = masterForm.bind({ value: dqError(masterValue), operator: operatorError(masterOperator), reason: reasonError(masterReason, "変更理由") });
  const modalRef = useDialog(!!masterEditId, () => setMasterEditId(""));
  const solventName = (id: string) => data.solvents.find((s) => s.id === id)?.name || "不明";
  const saveMaster = async () => {
    if (!masterCheck.check()) return;
    setMasterError(""); setSaving(true);
    try {
      await ctx.runAdminManagementCommand("update_designated", masterEditId, { designatedQuantity: masterValue, operatorName: masterOperator.trim(), reason: masterReason.trim() });
      setMasterEditId("");
    } catch (cause) { setMasterError(cause instanceof Error ? cause.message : "保存に失敗しました。"); }
    finally { setSaving(false); }
  };
  const current = data.solvents.find((s) => s.id === masterEditId)?.designated_quantity;
  return <><ScreenHeader title="溶媒マスタ管理" back="/manage/admin" /><ul className="cs-card cs-managed-list" aria-label="溶媒マスタ">{data.solvents.map((s) => <li className="cs-managed" key={s.id}><span className="cs-row-body"><strong>{s.name}</strong><small>CAS: {s.cas_number || "—"}</small></span><span className="cs-master-dq"><small>指定数量</small>{s.designated_quantity == null ? "未設定" : formatAmount(s.designated_quantity)}</span>{data.account.role === "global_admin" && <button className="cs-small-button" aria-label={`${s.name}の指定数量を編集`} onClick={() => { setMasterEditId(s.id); setMasterValue(String(s.designated_quantity ?? "")); setMasterOperator(""); setMasterReason(""); setMasterError(""); masterForm.reset(); }}>編集</button>}</li>)}</ul>{masterEditId && <div className="cs-overlay"><div ref={modalRef} className="cs-modal" role="dialog" aria-modal="true" aria-label="指定数量の編集"><h2>{solventName(masterEditId)}の指定数量</h2><p className="cs-muted">法令値を確認して入力してください。</p><ChangeList rows={[{ label: "指定数量", before: current == null ? "未設定" : formatAmount(current), after: DQ_PATTERN.test(masterValue) && Number(masterValue) > 0 ? formatAmount(Number(masterValue)) : "—" }]} /><label className="cs-field">指定数量（L）<input {...masterCheck.field("value")} type="number" min="0.01" step="0.01" value={masterValue} onChange={(event) => setMasterValue(event.target.value)} /></label>{masterCheck.error("value")}<label className="cs-field">実操作者名 <em>必須</em><input {...masterCheck.field("operator")} value={masterOperator} onChange={(event) => setMasterOperator(event.target.value)} maxLength={100} /></label>{masterCheck.error("operator")}<label className="cs-field">変更理由 <em>必須</em><input {...masterCheck.field("reason")} value={masterReason} onChange={(event) => setMasterReason(event.target.value)} maxLength={200} /></label>{masterCheck.error("reason")}{masterError && <p className="cs-message" role="alert">{masterError}</p>}<div className="cs-pair"><ActionButton label="閉じる" onClick={() => setMasterEditId("")} secondary disabled={saving} /><ActionButton label="変更を保存" onClick={() => { void saveMaster(); }} disabled={saving} /></div></div></div>}</>;
}
