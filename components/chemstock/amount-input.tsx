"use client";

import { formatAmount, movementAmount, type AppSettings } from "@/lib/chemstock-ui";

export type FieldProps = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };

/** 数量と単位の入力。−／＋は選んだ単位で 1 ずつ増減し、単位は利用者が選んだまま変えない */
export function AmountInput({ label, amount, unit, onChange, settings, field, error }: { label: React.ReactNode; amount: string; unit: string; onChange: (next: { amount?: string; unit?: string }) => void; settings: AppSettings; field: FieldProps; error?: React.ReactNode }) {
  const step = (delta: number) => onChange({ amount: String(Number(Math.max(0, Number(amount || 0) + delta).toFixed(4))) });
  const litres = movementAmount(amount, unit, settings);
  // 換算の注記は L 以外のときだけ、見出しと同じ行に出す（高さを増やさない）
  return <><span className="cs-amount-head"><span>{label}</span><small className="cs-unit-note" aria-live="polite">{unit !== "L" && <>{litres !== null && <><strong>{formatAmount(litres)}</strong> として記録</>}（1 {unit} = {unit === "gal" ? settings.unitGalToL : settings.unitTokanToL} L）</>}</small></span><div className="cs-stepper"><button type="button" aria-label={`数量を1 ${unit}減らす`} onClick={() => step(-1)}>−</button><input aria-label="数量" {...field} type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(event) => onChange({ amount: event.target.value })} /><button type="button" aria-label={`数量を1 ${unit}増やす`} onClick={() => step(1)}>＋</button><select aria-label="単位" value={unit} onChange={(event) => onChange({ unit: event.target.value })}><option>L</option><option value="gal">gal</option><option>斗缶</option></select></div>{error}</>;
}

