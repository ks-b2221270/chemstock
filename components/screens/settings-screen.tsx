"use client";

import { useState } from "react";
import { useDialog } from "@/components/use-dialog";
import { useFieldErrors } from "@/components/use-field-errors";
import { ChangeList } from "@/components/chemstock/change-list";
import { operatorError, reasonError } from "@/components/chemstock/form-rules";
import { ActionButton, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";

type SettingKey = "warning_ratio" | "forecast_window_days";

/** 各種設定（/manage/admin/settings）。早期警告倍率と予測参照期間は全体管理者だけが変更できる */
export function SettingsScreen() {
  const { ctx, data } = useScope();
  const [settingEdit, setSettingEdit] = useState<SettingKey | "">("");
  const [settingValue, setSettingValue] = useState("");
  const [settingOperator, setSettingOperator] = useState("");
  const [settingReason, setSettingReason] = useState("");
  const [settingError, setSettingError] = useState("");
  const [settingSaving, setSettingSaving] = useState(false);
  const settingForm = useFieldErrors();
  const modalRef = useDialog(!!settingEdit, () => setSettingEdit(""));
  const settingValid = settingEdit === "warning_ratio"
    ? /^(?:0\.\d+)$/.test(settingValue) && Number(settingValue) > 0 && Number(settingValue) < 1
    : /^\d{1,3}$/.test(settingValue) && Number(settingValue) >= 1 && Number(settingValue) <= 365;
  const settingCheck = settingForm.bind({ value: settingValid ? undefined : settingEdit === "warning_ratio" ? "0より大きく1未満の数値を入力してください。" : "1〜365の整数を入力してください。", operator: operatorError(settingOperator), reason: reasonError(settingReason, "変更理由") });
  const warning = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
  const saveSetting = async () => {
    if (!settingCheck.check()) return;
    setSettingSaving(true); setSettingError("");
    try {
      await ctx.runAdminManagementCommand("update_setting", settingEdit, { value: settingValue, operatorName: settingOperator.trim(), reason: settingReason.trim() });
      setSettingEdit("");
    } catch (cause) { setSettingError(cause instanceof Error ? cause.message : "保存に失敗しました。"); }
    finally { setSettingSaving(false); }
  };
  const canEdit = data.account.role === "global_admin";
  const openSetting = (key: SettingKey) => { setSettingEdit(key); setSettingValue(String(key === "warning_ratio" ? warning : data.settings.forecastWindowDays)); setSettingOperator(""); setSettingReason(""); setSettingError(""); settingForm.reset(); };
  const settingRow = (label: string, value: string, note?: string, key?: SettingKey) => <div className="cs-setting-row"><div className="cs-row-body"><span>{label}</span>{note && <small>{note}</small>}</div><strong>{value}</strong>{key && canEdit && <button type="button" className="cs-small-button" aria-label={`${label}を変更`} onClick={() => openSetting(key)}>変更</button>}</div>;
  const unit = settingEdit === "warning_ratio" ? " 倍" : " 日";
  const current = settingEdit === "warning_ratio" ? warning : data.settings.forecastWindowDays;
  return <><ScreenHeader title="各種設定" back="/manage/admin" /><Card><h2>表示・予測設定</h2>{settingRow("早期警告倍率", `${warning} 倍`, "アプリ独自の表示基準", "warning_ratio")}{settingRow("予測参照期間", `${data.settings.forecastWindowDays} 日`, "下限到達の予測に使う期間", "forecast_window_days")}{settingRow("ガロン換算", `${data.settings.unitGalToL} L`)}{settingRow("斗缶換算", `${data.settings.unitTokanToL} L`)}</Card>{!canEdit && <p className="cs-muted">設定の変更は全体管理者だけができます。</p>}{settingEdit && <div className="cs-overlay"><div ref={modalRef} className="cs-modal" role="dialog" aria-modal="true" aria-label="設定の変更"><h2>{settingEdit === "warning_ratio" ? "早期警告倍率" : "予測参照期間"}を変更</h2><ChangeList rows={[{ label: settingEdit === "warning_ratio" ? "早期警告倍率" : "予測参照期間", before: `${current}${unit}`, after: settingValid ? `${Number(settingValue)}${unit}` : "—" }]} /><label className="cs-field">新しい値 {settingEdit === "warning_ratio" ? "（0より大きく1未満）" : "（1〜365日）"}<input {...settingCheck.field("value")} type="number" step={settingEdit === "warning_ratio" ? "0.01" : "1"} value={settingValue} onChange={(event) => setSettingValue(event.target.value)} /></label>{settingCheck.error("value")}<label className="cs-field">実操作者名 <em>必須</em><input {...settingCheck.field("operator")} value={settingOperator} onChange={(event) => setSettingOperator(event.target.value)} maxLength={100} /></label>{settingCheck.error("operator")}<label className="cs-field">変更理由 <em>必須</em><input {...settingCheck.field("reason")} value={settingReason} onChange={(event) => setSettingReason(event.target.value)} maxLength={200} /></label>{settingCheck.error("reason")}{settingError && <p className="cs-message" role="alert">{settingError}</p>}<div className="cs-pair"><ActionButton label="閉じる" onClick={() => setSettingEdit("")} secondary disabled={settingSaving} /><ActionButton label="変更を保存" onClick={() => { void saveSetting(); }} disabled={settingSaving} /></div></div></div>}</>;
}
