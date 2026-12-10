"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, BarChart3, Bell, CalendarClock, Check, ChevronRight, CircleCheck, History, OctagonAlert, FlaskConical, Home, LogOut, Minus, Plus, Search, Settings, Shield, SlidersHorizontal } from "lucide-react";
import { signOutAction } from "@/app/actions";
import { useChemstock } from "@/components/chemstock-provider";
import { useFieldErrors, type FieldErrors } from "@/components/use-field-errors";
import { useDialog } from "@/components/use-dialog";
import { StockTrend } from "@/components/stock-trend";
import { AppSettings, DataSet, DemoAudit, Forecast, formatAmount, formatDate, formatRatio, formatSignedAmount, movementAmount, previewDesignatedQuantity, previewForecast, previewLinkEnabled, Role, Stock, StockLog } from "@/lib/chemstock-ui";
import "@/app/chemstock.css";

type Draft = { roomId: string; solventId: string; amount: string; unit: string; type: "" | "add" | "use"; operator: string; purpose: string; occurredAt: string };
type MovementResult = { roomName: string; solventName: string; type: "add" | "use"; change: number; after: number };
type EditLogChange = { change: number; operator: string; occurredAt: string; changedByName: string; reason: string };
const emptyDraft: Draft = { roomId: "", solventId: "", amount: "", unit: "L", type: "", operator: "", purpose: "", occurredAt: "" };
const DRAFT_KEY = "chemstock-adjust-draft";
const RESULT_KEY = "chemstock-last-movement";
const typeLabel = (type: Draft["type"]) => type === "add" ? "入庫" : type === "use" ? "使用" : "未選択";
const adminRoles: Role[] = ["solvent_room_admin", "global_admin"];
type DqState = "normal" | "warning" | "exceeded";
const dqStateFor = (ratio: number, warning: number): DqState => ratio >= 1 ? "exceeded" : ratio >= warning ? "warning" : "normal";
const dqLabel: Record<DqState, string> = { normal: "基準内", warning: "接近", exceeded: "基準超過" };
const DqIcon = ({ state, size = 18 }: { state: DqState; size?: number }) => state === "exceeded" ? <OctagonAlert size={size} aria-hidden="true" /> : state === "warning" ? <AlertTriangle size={size} aria-hidden="true" /> : <CircleCheck size={size} aria-hidden="true" />;
const forecastLabel = (value: string) => `${new Date(value).toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" })}頃に下限到達の見込み`;
type ChangeRow = { label: string; before?: string; after: string };
const ChangeList = ({ rows }: { rows: ChangeRow[] }) => <dl className="cs-change-list">{rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.before === undefined ? <strong>{row.after}</strong> : row.before === row.after ? <>{row.after}<small>変更なし</small></> : <><span>{row.before}</span><span className="sr-only">から</span><span className="cs-change-to"><span aria-hidden="true">→</span><strong>{row.after}</strong></span><span className="sr-only">に変更</span></>}</dd></div>)}</dl>;
const localDateTime = (value: string | Date) => new Date(value).toLocaleString("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
/** 一覧で桁を揃えるため、小数第2位まで固定して表示する */
const logTime = (value: string) => { const date = new Date(value); return date.toLocaleString("ja-JP", { ...(date.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}), month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
type FieldProps = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };

/** 数量と単位の入力。−／＋は選んだ単位で 1 ずつ増減し、単位は利用者が選んだまま変えない */
function AmountInput({ label, amount, unit, onChange, settings, field, error }: { label: React.ReactNode; amount: string; unit: string; onChange: (next: { amount?: string; unit?: string }) => void; settings: AppSettings; field: FieldProps; error?: React.ReactNode }) {
  const step = (delta: number) => onChange({ amount: String(Number(Math.max(0, Number(amount || 0) + delta).toFixed(4))) });
  const litres = movementAmount(amount, unit, settings);
  // 換算の注記は L 以外のときだけ、見出しと同じ行に出す（高さを増やさない）
  return <><span className="cs-amount-head"><span>{label}</span><small className="cs-unit-note" aria-live="polite">{unit !== "L" && <>{litres !== null && <><strong>{formatAmount(litres)}</strong> として記録</>}（1 {unit} = {unit === "gal" ? settings.unitGalToL : settings.unitTokanToL} L）</>}</small></span><div className="cs-stepper"><button type="button" aria-label={`数量を1 ${unit}減らす`} onClick={() => step(-1)}>−</button><input aria-label="数量" {...field} type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(event) => onChange({ amount: event.target.value })} /><button type="button" aria-label={`数量を1 ${unit}増やす`} onClick={() => step(1)}>＋</button><select aria-label="単位" value={unit} onChange={(event) => onChange({ unit: event.target.value })}><option>L</option><option value="gal">gal</option><option>斗缶</option></select></div>{error}</>;
}

/** 入出庫の記録 1 件。履歴と在庫詳細で同じ表示にする */
function LogRow({ log, name, actions }: { log: StockLog; name?: string; actions?: React.ReactNode }) {
  const cancelled = log.status === "cancelled";
  const add = log.change_amount > 0;
  return <li className={`cs-log ${cancelled ? "cs-log-cancelled" : ""}`}>
    <div className="cs-log-main"><span className="cs-log-type">{add ? <Plus size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}{add ? "入庫" : "使用"}</span>{name && <strong className="cs-log-name">{name}</strong>}{cancelled && <span className="cs-log-cancelled-label">取消済み</span>}<span className="cs-log-amount">{cancelled ? <del>{formatSignedAmount(log.change_amount)}</del> : formatSignedAmount(log.change_amount)}</span></div>
    <div className="cs-log-sub"><div className="cs-log-meta"><span><time dateTime={log.occurred_at}>{logTime(log.occurred_at)}</time>　実操作者 {log.operator_name}</span>{log.purpose && <span className="cs-log-purpose">用途・メモ：{log.purpose}</span>}</div>{actions}</div>
  </li>;
}

function demoLogAudit(data: DataSet, beforeLog: StockLog, afterLog: StockLog, beforeAmount: number, afterAmount: number, action: "cancel" | "correct", operatorName: string, reason: string): DemoAudit {
  return {
    id: crypto.randomUUID(),
    account_id: data.account.id,
    target_type: "log",
    target_id: beforeLog.id,
    action,
    operator_name: operatorName,
    reason,
    before_value: { log: beforeLog, inventory_amount: beforeAmount },
    after_value: { log: afterLog, inventory_amount: afterAmount },
    created_at: new Date().toISOString(),
  };
}

function demoInventoryAudit(data: DataSet, beforeStock: Stock, afterStock: Stock, action: "threshold" | "deactivate", operatorName: string, reason: string): DemoAudit {
  return {
    id: crypto.randomUUID(), account_id: data.account.id,
    target_type: "inventory", target_id: beforeStock.id, action,
    operator_name: operatorName, reason,
    before_value: { inventory: beforeStock }, after_value: { inventory: afterStock },
    created_at: new Date().toISOString(),
  };
}

// 戻るリンクに書く行き先の画面名
/** 読み込み中に出す見出し。読み込み後の画面の見出しと同じにする（#49） */
const PENDING_TITLES: Record<string, string> = { "/manage/admin/notifications": "通知一覧", "/manage/admin/designated-quantity": "指定数量モニター", "/manage/admin/analysis": "利用履歴分析", "/manage/admin/settings": "各種設定", "/manage/admin/master": "溶媒マスタ管理", "/manage/types/new": "溶媒を追加", "/inventory/action/add": "数量入力" };
const BACK_LABELS: Record<string, string> = { "/protected": "ホーム", "/inventory": "在庫一覧", "/inventory/list": "在庫一覧", "/inventory/adjust": "登録・使用", "/inventory/history": "入出庫履歴", "/inventory/action/add": "数量入力", "/graph": "残量推移", "/manage": "管理", "/manage/admin": "管理者画面", "/manage/types": "研究室で使う溶媒" };
// ホームのお知らせに出す予測の範囲。発注から納品までの期間（1〜2週間程度を想定）に余裕を持たせた日数。
const HOME_FORECAST_DAYS = 30;
const isLowStock = (stock: Stock) => stock.low_stock_threshold != null && stock.amount <= stock.low_stock_threshold;

function pathFor(pathname: string) {
  const path = pathname.startsWith("/preview") ? pathname.slice(8) || "/protected" : pathname;
  return path === "/home" ? "/protected" : path;
}

export function ChemstockApp() {
  const pathname = usePathname();
  const router = useRouter();
  const path = pathFor(pathname);
  const ctx = useChemstock();
  const { data, preview, selectedRoomId, href, mutateDemo } = ctx;
  const [draft, setDraft] = useState<Draft>(() => {
    if (typeof window === "undefined") return emptyDraft;
    try { return { ...emptyDraft, ...(JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null") || {}) }; } catch { return emptyDraft; }
  });
  const [message, setMessage] = useState("");
  const [lastResult, setLastResult] = useState<MovementResult | null>(() => {
    if (typeof window === "undefined") return null;
    try { return JSON.parse(sessionStorage.getItem(RESULT_KEY) || "null"); } catch { return null; }
  });
  const [modal, setModal] = useState<"" | "cancel" | "threshold" | "deactivate">("");
  const [modalMessage, setModalMessage] = useState("");
  const [from, setFrom] = useState("");
  const [fromStock, setFromStock] = useState("");
  const amountForm = useFieldErrors();
  const modalForm = useFieldErrors();
  const [targetId, setTargetId] = useState("");
  const [operator, setOperator] = useState("");
  const [reason, setReason] = useState("");
  const [threshold, setThreshold] = useState("");
  const [query, setQuery] = useState(() => typeof window === "undefined" ? "" : sessionStorage.getItem("chemstock-search-query") || "");
  const [filterSolvent, setFilterSolvent] = useState("");
  const [period, setPeriod] = useState(() => typeof window === "undefined" ? "30" : sessionStorage.getItem("chemstock-graph-period") || "30");
  const [graphSolventId, setGraphSolventId] = useState(() => typeof window === "undefined" ? "" : sessionStorage.getItem("chemstock-graph-solvent") || "");
  const [newSolvent, setNewSolvent] = useState({ name: "", cas_number: "", formula: "", molecular_weight: "" });
  const [pageSize, setPageSize] = useState(20);
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);
  const modalRef = useDialog(!!modal, () => setModal(""));
  const previousIdentity = useRef<string | null>(null);

  useEffect(() => { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }, [draft]);
  useEffect(() => { if (lastResult) sessionStorage.setItem(RESULT_KEY, JSON.stringify(lastResult)); }, [lastResult]);
  useEffect(() => { sessionStorage.setItem("chemstock-search-query", query); }, [query]);
  useEffect(() => { sessionStorage.setItem("chemstock-graph-period", period); }, [period]);
  useEffect(() => { sessionStorage.setItem("chemstock-graph-solvent", graphSolventId); }, [graphSolventId]);
  useEffect(() => { if (path === "/inventory/action/use" || path === "/inventory/action/use/confirm") setDraft((current) => ({ ...current, type: "use" })); }, [path]);
  const resetAmountForm = amountForm.reset;
  useEffect(() => { setMessage(""); setModal(""); resetAmountForm(); const params = new URLSearchParams(window.location.search); setFrom(params.get("from") || ""); setFromStock(params.get("stock") || ""); if (params.has("solvent")) setFilterSolvent(params.get("solvent") || ""); }, [pathname, resetAmountForm]);
  useEffect(() => {
    if (!data) return;
    const identity = `${data.account.id}:${data.account.role}`;
    if (previousIdentity.current && previousIdentity.current !== identity) setDraft((current) => ({ ...current, operator: "" }));
    previousIdentity.current = identity;
  }, [data]);

  const executeLive = async (operation: "movement" | "cancel" | "correct" | "threshold" | "deactivate", targetId: string, payload: Record<string, unknown>, onSuccess: () => void, failureMessage: string, onError: (text: string) => void = setMessage) => {
    if (sending.current) return;
    sending.current = true;
    setSaving(true);
    try {
      await ctx.runCommand(operation, targetId, payload);
      onSuccess();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : failureMessage);
    } finally {
      sending.current = false;
      setSaving(false);
    }
  };

  const room = data?.rooms.find((item) => item.id === selectedRoomId);
  const scopedStocks = useMemo(() => data?.stocks.filter((stock) => stock.room_id === selectedRoomId) || [], [data, selectedRoomId]);
  const scopedLogs = useMemo(() => data?.logs.filter((log) => scopedStocks.some((stock) => stock.id === log.inventory_id)) || [], [data, scopedStocks]);
  const inventoryFor = (log: StockLog) => data?.stocks.find((stock) => stock.id === log.inventory_id);
  const solventFor = (stock?: Stock) => data?.solvents.find((solvent) => solvent.id === stock?.solvent_id);
  const stockFor = (id: string) => data?.stocks.find((stock) => stock.id === id && (data.account.role === "global_admin" || stock.room_id === data.account.room_id));
  const go = (path: string) => router.push(href(path));
  const updateDraft = (part: Partial<Draft>) => setDraft((current) => ({ ...current, ...part }));
  const canAdmin = data ? adminRoles.includes(data.account.role) : false;

  const nav = [
    { path: "/protected", title: "ホーム", icon: Home },
    { path: "/inventory/adjust", title: "登録・使用", icon: Plus },
    { path: "/inventory", title: "在庫", icon: Search },
    { path: "/graph", title: "グラフ", icon: BarChart3 },
    { path: "/manage", title: "管理", icon: Settings },
  ];
  const active = path === "/inventory/adjust" || path.startsWith("/inventory/action") || path.startsWith("/inventory/history") || path === "/inventory/complete" ? "/inventory/adjust" : path.startsWith("/inventory") ? "/inventory" : path.startsWith("/graph") ? "/graph" : path.startsWith("/manage") ? "/manage" : "/protected";

  const backLabel = (target: string) => target.startsWith("/inventory/detail/") ? "詳細情報" : BACK_LABELS[target.split("?")[0]] || "前の画面";
  const header = (title: string, back?: string, action?: React.ReactNode) => <>
    <header className="cs-header"><div className="cs-header-row"><h1>{title}</h1><div className="cs-header-actions">{action}{path !== "/protected" && <Link href={href("/protected")} aria-label="ホームへ"><Home size={21} /></Link>}</div></div></header>
    {back && <Link className="cs-back" href={href(back)}><ArrowLeft size={16} />{backLabel(back)}に戻る</Link>}
  </>;
  const card = (children: React.ReactNode, className = "") => <div className={`cs-card ${className}`}>{children}</div>;
  const button = (label: string, onClick: () => void, secondary = false, disabled = false, danger = false) => <button type="button" className={`cs-button ${secondary ? "cs-secondary" : ""} ${danger ? "cs-danger" : ""}`} onClick={onClick} disabled={disabled}>{label}</button>;
  const linkRow = (title: string, path: string, icon: React.ReactNode, sub?: string, badge?: number) => <Link className="cs-link-row" href={href(path)}><span className="cs-row-icon">{icon}</span><span className="cs-row-body"><strong>{title}</strong>{sub && <small>{sub}</small>}</span>{badge ? <span className="cs-badge" aria-label={`未確認${badge}件`}>{badge}</span> : null}<ChevronRight size={18} /></Link>;
  const roomPicker = () => !data ? null : data.account.role === "global_admin" ? <><label className="cs-field">対象研究室<select value={selectedRoomId} onChange={(event) => { ctx.selectRoom(event.target.value); setDraft(emptyDraft); setGraphSolventId(""); }}><option value="">選択してください</option>{data.rooms.map((r) => <option value={r.id} key={r.id}>{r.name}</option>)}</select></label></> : <p className="cs-room-line">研究室：<strong>{room?.name || "未設定"}</strong></p>;

  // 下部タブはログイン画面以外の全画面に出す（読み込み中・読み込み失敗も含む。#49）
  const tabbar = (badge = 0) => <nav className="cs-tabbar" aria-label="メインメニュー">{nav.map(({ path: target, title, icon: Icon }) => <Link key={target} href={href(target)} className={active === target ? "active" : ""} aria-current={active === target ? "page" : undefined}><Icon size={21} strokeWidth={active === target ? 2.5 : 1.8} /><span>{title}</span>{target === "/manage" && badge > 0 && <span className="cs-badge cs-nav-badge" aria-label={`未確認${badge}件`}>{badge}</span>}</Link>)}</nav>;
  const frame = (children: React.ReactNode) => <div className="cs-viewport"><div className="cs-screen"><main className="cs-content">{children}</main>{tabbar()}</div></div>;
  const pendingTitle = path.startsWith("/inventory/detail/") ? "詳細情報" : PENDING_TITLES[path] || BACK_LABELS[path] || nav.find((item) => item.path === active)?.title || "ChemStock";
  if (ctx.loading) return frame(<>{header(pendingTitle)}{card(<p className="cs-loading-text" role="status">読み込み中…</p>)}</>);
  if (!data) return frame(<>{header(pendingTitle)}{card(<><p role="alert">{ctx.error || "データを読み込めませんでした。"}</p>{button("再読み込み", ctx.refresh)}{previewLinkEnabled && <p><Link className="cs-inline-link" href="/preview">画面確認用データで開く</Link></p>}</>)}</>);

  const namedStock = (stock: Stock) => solventFor(stock)?.name || "不明な溶媒";
  const currentStock = scopedStocks.find((stock) => stock.solvent_id === draft.solventId);
  const positiveAmount = movementAmount(draft.amount, draft.unit, data.settings);
  const signedAmount = (positiveAmount || 0) * (draft.type === "add" ? 1 : draft.type === "use" ? -1 : 0);
  const unreadCount = canAdmin ? preview ? data.notices.filter((notice) => notice.status === "unread").length : data.adminOverview?.unreadNotificationCount || 0 : 0;
  const dqOverview = canAdmin ? preview ? previewDesignatedQuantity(data) : data.adminOverview : null;
  const dqWarning = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
  const forecastFor = (stock: Stock): Forecast | undefined => preview ? previewForecast(stock, data.logs, data.settings) : data.forecasts.find((item) => item.inventoryId === stock.id);
  const selectableSolvents = data.solvents.filter((solvent) => scopedStocks.some((stock) => stock.solvent_id === solvent.id && stock.is_active));
  const detailId = path.startsWith("/inventory/detail/") ? decodeURIComponent(path.split("/")[3]) : "";
  const detail = detailId ? stockFor(detailId) : undefined;
  const editId = path.startsWith("/inventory/history/") ? decodeURIComponent(path.split("/")[3]) : "";
  const editLog = data.logs.find((log) => log.id === editId && log.status === "active" && scopedStocks.some((stock) => stock.id === log.inventory_id));

  const occurredError = (value: string, openedAt?: string) => {
    if (!value) return undefined;
    const time = new Date(value).getTime();
    return !Number.isFinite(time) || time > Date.now() || time < new Date(openedAt || 0).getTime() ? "入出庫日時は在庫の開始時刻から現在までで入力してください。" : undefined;
  };
  const amountCheck = amountForm.bind({
    type: !draft.type ? "区分を選んでください（使用する／入庫する）。" : undefined,
    amount: positiveAmount === null ? "0より大きい数量を入力してください。"
      : draft.type === "use" && (!currentStock || currentStock.amount < positiveAmount) ? `在庫（${currentStock ? formatAmount(currentStock.amount) : formatAmount(0)}）を超える量は使用できません。` : undefined,
    operator: !draft.operator.trim() ? "実操作者名を入力してください。" : undefined,
    occurredAt: occurredError(draft.occurredAt, currentStock?.opened_at),
  });
  const reasonLabel = modal === "cancel" ? "取消理由" : modal === "threshold" ? "変更理由" : "停止理由";
  const thresholdValid = threshold.trim() === "" || (/^\d+(\.\d{1,2})?$/.test(threshold.trim()) && Number(threshold) >= 0);
  const modalCheck = modalForm.bind({
    threshold: modal === "threshold" && !thresholdValid ? "0以上・小数第2位までの数値を入力するか、空欄にして解除してください。" : undefined,
    operator: !operator.trim() ? "実操作者名を入力してください。" : undefined,
    reason: !reason.trim() ? `${reasonLabel}を入力してください。` : undefined,
  } satisfies FieldErrors);
  const openModal = (next: "" | "cancel" | "threshold" | "deactivate") => { setOperator(""); setReason(""); setModalMessage(""); modalForm.reset(); setModal(next); };

  const submitAdjustment = async () => {
    if (!draft.type) { setMessage("区分（入庫する／使用する）を選んでください。"); return; }
    if (!draft.roomId || draft.roomId !== selectedRoomId || !draft.solventId || positiveAmount === null || !draft.operator.trim()) { setMessage("研究室・溶媒・正の数量・実操作者名を確認してください。"); return; }
    const finished: MovementResult = { roomName: room?.name || "", solventName: data.solvents.find((solvent) => solvent.id === draft.solventId)?.name || "", type: draft.type, change: signedAmount, after: Number(((currentStock?.amount || 0) + signedAmount).toFixed(2)) };
    const resetDraft = () => { setDraft((current) => ({ ...emptyDraft, roomId: current.roomId })); setLastResult(finished); };
    const occurred = draft.occurredAt ? new Date(draft.occurredAt) : null;
    if (occurred && (!Number.isFinite(occurred.getTime()) || occurred.getTime() > Date.now() || occurred.getTime() < new Date(currentStock?.opened_at || 0).getTime())) { setMessage("入出庫日時は在庫の開始時刻から現在までで入力してください。"); return; }
    if (draft.type === "use" && (!currentStock || currentStock.amount + signedAmount < 0)) { setMessage("在庫が不足しています。"); return; }
    if (!preview) {
      if (!currentStock || !currentStock.is_active) { setMessage("対象の在庫が見つかりません。画面を読み込み直してください。"); return; }
      await executeLive("movement", currentStock.id, { changeAmount: signedAmount, operatorName: draft.operator.trim(), purpose: draft.purpose.trim() || null, occurredAt: occurred?.toISOString() || null }, () => { resetDraft(); go("/inventory/complete"); }, "保存に失敗しました。");
      return;
    }
    mutateDemo((current) => {
      const existing = current.stocks.find((stock) => stock.room_id === draft.roomId && stock.solvent_id === draft.solventId);
      const id = existing?.id || crypto.randomUUID();
      return { ...current,
        stocks: existing ? current.stocks.map((stock) => stock.id === id ? { ...stock, amount: Number((stock.amount + signedAmount).toFixed(2)) } : stock) : [...current.stocks, { id, room_id: draft.roomId, solvent_id: draft.solventId, amount: signedAmount, opening_amount: 0, opened_at: new Date().toISOString(), low_stock_threshold: null, is_active: true }],
        logs: [{ id: crypto.randomUUID(), inventory_id: id, change_amount: signedAmount, operator_name: draft.operator.trim(), purpose: draft.purpose || null, status: "active", occurred_at: occurred?.toISOString() || new Date().toISOString() }, ...current.logs],
      };
    });
    resetDraft();
    go("/inventory/complete");
  };

  const commitCancellation = async () => {
    if (!modalCheck.check()) return;
    const log = scopedLogs.find((item) => item.id === targetId && item.status === "active");
    if (!log) { setModalMessage("対象の記録が見つかりません。"); return; }
    const stock = stockFor(log.inventory_id);
    if (!stock || stock.amount - log.change_amount < 0) { setModalMessage("取消後の残量が負になるため、反映できません。"); return; }
    if (!preview) {
      await executeLive("cancel", log.id, { operatorName: operator.trim(), reason: reason.trim() }, () => { setModal(""); go("/inventory/history/recalculated"); }, "取消に失敗しました。", setModalMessage);
      return;
    }
    const afterLog: StockLog = { ...log, status: "cancelled" };
    const afterAmount = Number((stock.amount - log.change_amount).toFixed(2));
    mutateDemo((current) => ({
      ...current,
      logs: current.logs.map((item) => item.id === log.id ? afterLog : item),
      stocks: current.stocks.map((item) => item.id === stock.id ? { ...item, amount: afterAmount } : item),
      audits: [demoLogAudit(current, log, afterLog, stock.amount, afterAmount, "cancel", operator.trim(), reason.trim()), ...current.audits],
    }));
    setModal(""); go("/inventory/history/recalculated");
  };

  const commitThreshold = async () => {
    const value = threshold.trim() === "" ? null : Number(threshold);
    if (!modalCheck.check()) return;
    if (!detail) { setModalMessage("対象の在庫が見つかりません。"); return; }
    if (!preview) {
      if (!detail.last_updated) { setModalMessage("在庫の更新日時がありません。画面を読み込み直してください。"); return; }
      await executeLive("threshold", detail.id, { threshold: value, operatorName: operator.trim(), reason: reason.trim(), expectedLastUpdated: detail.last_updated }, () => setModal(""), "下限値の変更に失敗しました。", setModalMessage);
      return;
    }
    mutateDemo((current) => {
      const before = current.stocks.find((stock) => stock.id === detail.id);
      if (!before) return current;
      const after = { ...before, low_stock_threshold: value };
      return { ...current, stocks: current.stocks.map((stock) => stock.id === detail.id ? after : stock), audits: [demoInventoryAudit(current, before, after, "threshold", operator.trim(), reason.trim()), ...current.audits] };
    });
    setModal("");
  };

  const commitDeactivation = async () => {
    const stock = stockFor(targetId);
    if (!modalCheck.check()) return;
    if (!stock || stock.amount !== 0) { setModalMessage("残量が0 Lの溶媒だけ利用停止できます。"); return; }
    if (!preview) {
      await executeLive("deactivate", stock.id, { operatorName: operator.trim(), reason: reason.trim() }, () => setModal(""), "利用停止に失敗しました。", setModalMessage);
      return;
    }
    mutateDemo((current) => {
      const before = current.stocks.find((item) => item.id === stock.id);
      if (!before) return current;
      const after = { ...before, is_active: false };
      return { ...current, stocks: current.stocks.map((item) => item.id === stock.id ? after : item), audits: [demoInventoryAudit(current, before, after, "deactivate", operator.trim(), reason.trim()), ...current.audits] };
    });
    setModal("");
  };

  let content: React.ReactNode;
  if (path === "/protected") {
    const low = scopedStocks.filter((stock) => stock.is_active && stock.low_stock_threshold != null && stock.amount <= stock.low_stock_threshold);
    const horizon = Date.now() + HOME_FORECAST_DAYS * 86400000;
    const activeCount = scopedStocks.filter((stock) => stock.is_active).length;
    const upcoming = scopedStocks.filter((stock) => { const forecast = forecastFor(stock); return stock.is_active && forecast?.status === "forecast" && !!forecast.forecastAt && new Date(forecast.forecastAt).getTime() <= horizon; }).sort((a, b) => (forecastFor(a)?.forecastAt || "").localeCompare(forecastFor(b)?.forecastAt || ""));
    content = <>{header("ホーム")}
      {room && <p className="cs-room-line">研究室：<strong>{room.name}</strong></p>}
      {canAdmin && (dqOverview ? (() => { const state = dqStateFor(dqOverview.totalRatio, dqWarning); return <div className={`cs-card cs-dq-status cs-dq-status-${state}`}>
        <Link className="cs-dq-status-row" href={href("/manage/admin/designated-quantity")}><DqIcon state={state} size={22} /><span className="cs-row-body"><strong>指定数量：{dqLabel[state]}</strong><small>溶媒庫の合算倍率 {formatRatio(Number(dqOverview.totalRatio))} 倍</small></span><ChevronRight size={18} aria-hidden="true" /></Link>
        {unreadCount > 0 && <Link className="cs-dq-status-row cs-dq-status-notice" href={href("/manage/admin/notifications")}><Bell size={18} aria-hidden="true" /><span className="cs-row-body"><strong>未確認の通知 {unreadCount}件</strong></span><ChevronRight size={18} aria-hidden="true" /></Link>}
      </div>; })() : <Link className="cs-card cs-dq-status cs-dq-status-row" href={href("/manage/admin/designated-quantity")}><AlertTriangle size={20} aria-hidden="true" /><span className="cs-row-body"><strong>指定数量の状態を取得できませんでした</strong><small>指定数量モニターで確認してください</small></span><ChevronRight size={18} aria-hidden="true" /></Link>)}
      <Link className="cs-card cs-home-summary" href={href("/inventory")} aria-label={`在庫の状況：管理中 ${activeCount}種類、下限以下 ${low.length}件、${HOME_FORECAST_DAYS}日以内に下限の見込み ${upcoming.length}件。在庫一覧を開く`}>
        <div><span>管理中</span><strong>{activeCount}<small>種類</small></strong></div>
        <div className={low.length ? "cs-home-summary-low" : ""}><span>下限以下</span><strong>{low.length > 0 && <AlertTriangle size={15} aria-hidden="true" />}{low.length}<small>件</small></strong></div>
        <div><span>{HOME_FORECAST_DAYS}日以内に下限</span><strong>{upcoming.length}<small>件</small></strong></div>
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
      {low.length > 0 && card(<><h2 className="cs-alert-title"><AlertTriangle size={18} aria-hidden="true" />下限以下</h2>{low.map((stock) => <Link className="cs-alert-row" href={href(`/inventory/detail/${stock.id}?from=home`)} key={stock.id}><span>{namedStock(stock)}</span><span className="cs-alert-value">残量 {formatAmount(stock.amount)} ／ 下限 {formatAmount(stock.low_stock_threshold ?? 0)}<ChevronRight size={15} aria-hidden="true" /></span></Link>)}</>, "cs-alert")}
      {upcoming.length > 0 && card(<><h2 className="cs-alert-title cs-alert-title-soon"><CalendarClock size={18} aria-hidden="true" />{HOME_FORECAST_DAYS}日以内に下限に届く見込み</h2>{upcoming.map((stock) => <Link className="cs-alert-row" href={href(`/inventory/detail/${stock.id}?from=home`)} key={stock.id}><span>{namedStock(stock)}</span><span className="cs-alert-value">{new Date(forecastFor(stock)!.forecastAt!).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}頃<ChevronRight size={15} aria-hidden="true" /></span></Link>)}</>, "cs-soon")}
      <div className="cs-home-links"><Link className="cs-home-link" href={href("/inventory/adjust")}><Plus size={20} aria-hidden="true" />登録・使用</Link><Link className="cs-home-link" href={href("/inventory")}><Search size={20} aria-hidden="true" />在庫一覧</Link></div>
    </>;
  } else if (path === "/inventory/adjust") {
    content = <>{header("登録・使用")}{roomPicker()}
      <h2 className="cs-field" id="cs-solvent-label">溶媒を選ぶ</h2>
      {data.account.role === "global_admin" && !selectedRoomId ? card(<p className="cs-muted">研究室を選ぶと溶媒が表示されます。</p>) : selectableSolvents.length ? <ul className="cs-option-list cs-solvent-choices" aria-labelledby="cs-solvent-label">{selectableSolvents.map((solvent) => { const stock = scopedStocks.find((item) => item.solvent_id === solvent.id && item.is_active); return <li key={solvent.id}><button type="button" className="cs-option cs-solvent-choice" onClick={() => { setDraft({ ...emptyDraft, solventId: solvent.id, roomId: selectedRoomId }); go("/inventory/action/add"); }}><span className="cs-row-body"><strong>{solvent.name}</strong>{stock && isLowStock(stock) && <small className="cs-low-label"><AlertTriangle size={13} aria-hidden="true" />下限以下</small>}</span>{stock && <strong className="cs-tabular cs-row-amount">{formatAmount(stock.amount)}</strong>}<ChevronRight size={17} aria-hidden="true" /></button></li>; })}</ul> : card(<p className="cs-muted">溶媒が登録されていません。</p>)}
      <h2 className="cs-field">記録を確認・訂正する</h2>{linkRow("入出庫履歴", "/inventory/history", <History size={21} />, "時刻・用途の確認、記録の取消・編集")}
    </>;
  } else if (path.startsWith("/inventory/action/")) {
    const confirm = path.endsWith("/confirm");
    const fromQuery = from ? `?from=${from}` : "";
    const name = data.solvents.find((solvent) => solvent.id === draft.solventId)?.name;
    content = <>{header(confirm ? "確認" : "数量入力", confirm ? undefined : from === "detail" && currentStock ? `/inventory/detail/${currentStock.id}` : "/inventory/adjust")}{card(<><span className="cs-target-name"><small>{room?.name || "研究室未選択"}</small><strong>{name || "溶媒未選択"}</strong></span>{!confirm && currentStock && <span className="cs-target-amount"><small>現在量</small><strong>{formatAmount(currentStock.amount)}</strong></span>}</>, "cs-target")}
      {!confirm ? <><div className="cs-field"><span id="cs-type-label">区分</span><div className="cs-segment" role="group" aria-labelledby="cs-type-label" tabIndex={-1} {...amountCheck.field("type")}><button type="button" aria-pressed={draft.type === "use"} className={draft.type === "use" ? "active" : ""} onClick={() => updateDraft({ type: "use" })}>使用する</button><button type="button" aria-pressed={draft.type === "add"} className={draft.type === "add" ? "active" : ""} onClick={() => updateDraft({ type: "add" })}>入庫する</button></div>{!draft.type && !amountCheck.has("type") && <span className="cs-field-hint">使用か入庫かを選んでください。</span>}{amountCheck.error("type")}</div>
        <div className="cs-field"><AmountInput label="数量" amount={draft.amount} unit={draft.unit} onChange={(next) => updateDraft(next)} settings={data.settings} field={amountCheck.field("amount")} error={amountCheck.error("amount")} /></div>
        <label className="cs-field">実操作者名 <em>必須</em><input {...amountCheck.field("operator")} value={draft.operator} onChange={(event) => updateDraft({ operator: event.target.value })} placeholder="氏名を入力" maxLength={100} /></label>{amountCheck.error("operator")}
        <details className="cs-card cs-amount-more" open={!!draft.purpose || amountCheck.has("occurredAt")}><summary>用途・メモと入出庫日時（任意）</summary><label className="cs-field">用途・メモ<input value={draft.purpose} onChange={(event) => updateDraft({ purpose: event.target.value })} placeholder="任意" maxLength={500} /></label><label className="cs-field">入出庫日時<span className="cs-field-hint">後日まとめて記録するときだけ変更します。</span><input {...amountCheck.field("occurredAt")} type="datetime-local" value={draft.occurredAt} onChange={(event) => updateDraft({ occurredAt: event.target.value })} /></label>{amountCheck.error("occurredAt")}</details>
        <div className="cs-actions">{button("確認へ", () => { if (!selectedRoomId || !draft.solventId) { setMessage("研究室と溶媒を選び直してください。"); return; } if (!amountCheck.check()) return; go(`/inventory/action/add/confirm${fromQuery}`); })}</div>
      </> : <>{card(<><p className={`cs-confirm-type ${draft.type === "use" ? "cs-confirm-use" : ""}`}>{draft.type === "add" ? <Plus size={18} aria-hidden="true" /> : draft.type === "use" ? <Minus size={18} aria-hidden="true" /> : null}区分：{typeLabel(draft.type)}</p><table className="cs-confirm-amounts"><caption className="sr-only">在庫の変化</caption><tbody><tr><th scope="row">現在量</th><td>{currentStock ? formatAmount(currentStock.amount) : "—"}</td></tr><tr><th scope="row">{typeLabel(draft.type)}量</th><td>{formatSignedAmount(signedAmount)}</td></tr><tr className="cs-confirm-after"><th scope="row">更新後</th><td>{currentStock ? formatAmount(currentStock.amount + signedAmount) : "—"}</td></tr></tbody></table></>)}{card(<div className="cs-summary"><span>実操作者</span><strong>{draft.operator}</strong>{draft.purpose && <><span>用途・メモ</span><strong>{draft.purpose}</strong></>}{draft.occurredAt && <><span>入出庫日時</span><strong>{new Date(draft.occurredAt).toLocaleString("ja-JP")}</strong></>}</div>)}<p className="cs-muted">この内容で在庫を更新します。</p><div className="cs-actions cs-pair">{button("修正する", () => go(`/inventory/action/add${fromQuery}`), true)}{button("実行する", submitAdjustment, false, saving || !draft.type)}</div></>}
    </>;
  } else if (path === "/inventory/complete" || path === "/inventory/history/recalculated") {
    content = <>{header(path === "/inventory/complete" ? "完了" : "反映しました")}<div className="cs-done"><span><Check size={46} /></span><h2>{path === "/inventory/complete" ? lastResult ? `${typeLabel(lastResult.type)}を記録しました` : "記録しました" : "取消・編集を反映しました"}</h2>{card(<>{path === "/inventory/complete" ? lastResult ? <>{lastResult.roomName} ／ {lastResult.solventName}<br /><strong className="cs-tabular">{formatSignedAmount(lastResult.change)}</strong><span className="cs-complete-after">更新後の残量 <strong className="cs-tabular">{formatAmount(lastResult.after)}</strong></span></> : "記録しました" : preview ? "画面確認用データに反映しました" : "変更を保存しました"}{preview && <p className="cs-preview-note">画面確認用データのため、実在庫には反映されていません。</p>}</>)}<div className="cs-actions">{button("ホームに戻る", () => go("/protected"))}{button(path === "/inventory/complete" ? "続けて操作する" : "履歴に戻る", () => go(path === "/inventory/complete" ? "/inventory/adjust" : "/inventory/history"), true)}</div></div></>;
  } else if (path === "/inventory/history") {
    const filteredLogs = scopedLogs.filter((log) => !filterSolvent || inventoryFor(log)?.solvent_id === filterSolvent).sort((a,b) => b.occurred_at.localeCompare(a.occurred_at));
    content = <>{header("入出庫履歴", from === "detail" && fromStock ? `/inventory/detail/${encodeURIComponent(fromStock)}` : "/inventory/adjust")}{roomPicker()}<label className="cs-field">溶媒<select value={filterSolvent} onChange={(event) => { setFilterSolvent(event.target.value); setPageSize(20); }}><option value="">すべて</option>{selectableSolvents.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      {filteredLogs.length ? <ul className="cs-card cs-log-list" aria-label="入出庫履歴">{filteredLogs.slice(0, pageSize).map((log) => <LogRow key={log.id} log={log} name={solventFor(inventoryFor(log))?.name} actions={log.status === "active" ? <div className="cs-log-actions"><Link className="cs-small-button cs-log-action" href={href(`/inventory/history/${log.id}/edit`)}>編集</Link><button type="button" className="cs-small-button cs-log-action danger" onClick={() => { setTargetId(log.id); openModal("cancel"); }}>取消</button></div> : undefined} />)}</ul> : card(<p className="cs-muted">履歴はありません。</p>)}
      {filteredLogs.length > pageSize && button("さらに表示", () => setPageSize((size) => size + 20), true)}
    </>;
  } else if (path.endsWith("/edit") && path.startsWith("/inventory/history/")) {
    content = <>{header("記録の編集", "/inventory/history")}{editLog ? <EditLogForm log={editLog} stock={stockFor(editLog.inventory_id)} name={solventFor(stockFor(editLog.inventory_id))?.name || ""} saving={saving} settings={data.settings} onCancelRecord={() => { setTargetId(editLog.id); openModal("cancel"); }} onSave={async ({ change, operator, occurredAt, changedByName, reason }) => {
      const stock = stockFor(editLog.inventory_id);
      if (!stock || stock.amount - editLog.change_amount + change < 0) { setMessage("変更後の残量が負になります。"); return; }
      if (!preview) {
        await executeLive("correct", editLog.id, { changeAmount: change, operatorName: operator, occurredAt, changedByName, reason }, () => go("/inventory/history/recalculated"), "訂正に失敗しました。");
        return;
      }
      const afterLog: StockLog = { ...editLog, change_amount: change, operator_name: operator, occurred_at: occurredAt };
      const afterAmount = Number((stock.amount - editLog.change_amount + change).toFixed(2));
      mutateDemo((current) => ({
        ...current,
        logs: current.logs.map((log) => log.id === editLog.id ? afterLog : log),
        stocks: current.stocks.map((item) => item.id === stock.id ? { ...item, amount: afterAmount } : item),
        audits: [demoLogAudit(current, editLog, afterLog, stock.amount, afterAmount, "correct", changedByName, reason), ...current.audits],
      }));
      go("/inventory/history/recalculated");
    }} /> : card("対象の記録が見つかりません。")}</>;
  } else if (path === "/inventory" || path === "/inventory/list" || /^\/inventory\/[^/]+$/.test(path)) {
    const legacyRoomId = path !== "/inventory/list" && path !== "/inventory" ? path.split("/")[2] : "";
    const displayRoom = legacyRoomId ? data.rooms.find((item) => item.id === legacyRoomId) : room;
    const permitted = !legacyRoomId || (displayRoom && (data.account.role === "global_admin" || data.account.room_id === legacyRoomId));
    const listingStocks = legacyRoomId ? data.stocks.filter((stock) => stock.room_id === legacyRoomId) : scopedStocks;
    const keyword = query.trim().toLowerCase();
    const casKeyword = keyword.replaceAll("-", "");
    const listed = listingStocks.filter((stock) => stock.is_active && (!keyword || namedStock(stock).toLowerCase().includes(keyword) || (casKeyword !== "" && (solventFor(stock)?.cas_number || "").replaceAll("-", "").includes(casKeyword))))
      .sort((a, b) => Number(isLowStock(b)) - Number(isLowStock(a)) || namedStock(a).localeCompare(namedStock(b), "ja"));
    const lowCount = listed.filter(isLowStock).length;
    content = <>{header("在庫一覧", legacyRoomId ? "/inventory" : undefined)}{permitted ? legacyRoomId ? <p className="cs-room-line">研究室：<strong>{displayRoom?.name}</strong></p> : roomPicker() : card("この研究室の在庫は表示できません。")}
      {permitted && <><form role="search" onSubmit={(event) => { event.preventDefault(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }}><label className="cs-field">絞り込み（溶媒名・CAS番号）<input type="search" enterKeyHint="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="例: メタノール、67-56-1" /></label></form>
        <div className="cs-filter-status" aria-live="polite">{keyword ? <><span>「{query.trim()}」で絞り込み中：{listed.length}件</span><button type="button" className="cs-small-button" onClick={() => setQuery("")}>解除</button></> : <span>{listed.length}件{lowCount ? `（下限以下 ${lowCount}件）` : ""}</span>}</div>
        {listed.length ? <ul className="cs-card cs-managed-list cs-stock-list" aria-label="在庫一覧">{listed.map((stock) => <li key={stock.id}><Link className="cs-stock-link" href={href(`/inventory/detail/${stock.id}`)}><span className="cs-row-body"><strong>{namedStock(stock)}</strong><small>CAS: {solventFor(stock)?.cas_number || "—"}</small>{isLowStock(stock) && <small className="cs-low-label"><AlertTriangle size={13} aria-hidden="true" />下限以下</small>}</span><strong className="cs-tabular cs-row-amount">{formatAmount(stock.amount)}</strong><ChevronRight size={17} aria-hidden="true" /></Link></li>)}</ul> : card(keyword ? "条件に合う在庫はありません。" : "表示できる在庫はありません。")}</>}
    </>;
  } else if (path.startsWith("/inventory/detail/")) {
    const solvent = solventFor(detail);
    const logs = data.logs.filter((log) => log.inventory_id === detail?.id).sort((a,b) => b.occurred_at.localeCompare(a.occurred_at));
    const low = detail ? isLowStock(detail) : false;
    const forecast = detail ? forecastFor(detail) : undefined;
    const startMovement = (type: "add" | "use") => {
      if (!detail) return;
      if (detail.room_id !== selectedRoomId) ctx.selectRoom(detail.room_id);
      setDraft({ ...emptyDraft, roomId: detail.room_id, solventId: detail.solvent_id, type });
      go("/inventory/action/add?from=detail");
    };
    content = <>{header("詳細情報", from === "home" ? "/protected" : "/inventory")}{detail && solvent ? <>{card(<><div className="cs-detail-head"><div><h2>{solvent.name}</h2><small>{data.rooms.find((item) => item.id === detail.room_id)?.name || "研究室不明"}</small></div><div className="cs-detail-amount"><small>現在量</small><strong className={`cs-big-amount ${low ? "cs-big-amount-low" : ""}`}>{formatAmount(detail.amount)}</strong></div></div>{low ? <p className="cs-detail-status cs-detail-low"><AlertTriangle size={16} aria-hidden="true" />下限（{formatAmount(detail.low_stock_threshold ?? 0)}）以下です</p> : forecast?.status === "forecast" && forecast.forecastAt ? <p className="cs-detail-status"><CalendarClock size={16} aria-hidden="true" />{forecastLabel(forecast.forecastAt)}</p> : null}<div className="cs-pair cs-detail-actions">{button("使用を記録", () => startMovement("use"))}{button("入庫を記録", () => startMovement("add"), true)}</div><div className="cs-threshold"><span>下限値：{detail.low_stock_threshold == null ? "未設定" : formatAmount(detail.low_stock_threshold)}</span><button className="cs-small-button" onClick={() => { setThreshold(String(detail.low_stock_threshold ?? "")); openModal("threshold"); }}>変更</button></div><Link className="cs-inline-link cs-detail-graph" href={href("/graph")} onClick={() => setGraphSolventId(detail.solvent_id)}>残量推移グラフを見る</Link><details className="cs-detail-props"><summary>CAS番号・分子式・分子量</summary><div className="cs-properties"><div><small>CAS番号</small><strong>{solvent.cas_number || "—"}</strong></div><div><small>分子式</small><strong>{solvent.formula || "—"}</strong></div><div><small>分子量</small><strong>{solvent.molecular_weight || "—"}</strong></div></div></details></>, "cs-detail-card")}<h3 className="cs-section-title">最近の入出庫</h3>{logs.length ? <><ul className="cs-card cs-log-list" aria-label="最近の入出庫">{logs.slice(0, 5).map((log) => <LogRow key={log.id} log={log} />)}</ul><button type="button" className="cs-inline-link cs-log-more" onClick={() => { if (detail.room_id !== selectedRoomId) ctx.selectRoom(detail.room_id); setPageSize(20); go(`/inventory/history?solvent=${encodeURIComponent(detail.solvent_id)}&from=detail&stock=${encodeURIComponent(detail.id)}`); }}>{logs.length > 5 ? `入出庫履歴ですべて見る（${logs.length}件）・取消・編集` : "入出庫履歴で取消・編集"}</button></> : card("履歴はありません。")}</> : card("在庫が見つかりません。")}</>;
  } else {
    content = <ExtraScreens path={path} data={data} selectedRoomId={selectedRoomId} scopedStocks={scopedStocks} scopedLogs={scopedLogs} roomName={room?.name || ""} preview={preview} period={period} setPeriod={setPeriod} graphSolventId={graphSolventId} setGraphSolventId={setGraphSolventId} newSolvent={newSolvent} setNewSolvent={setNewSolvent} targetId={targetId} setTargetId={setTargetId} setModal={openModal} mutateDemo={mutateDemo} go={go} header={header} card={card} button={button} linkRow={linkRow} canAdmin={canAdmin} unreadCount={unreadCount} />;
  }

  const cancellation = modal === "cancel" ? scopedLogs.find((log) => log.id === targetId) : undefined;
  const cancellationStock = cancellation ? stockFor(cancellation.inventory_id) : undefined;
  return <div className="cs-viewport"><div className="cs-screen"><main className="cs-content">{preview && <div className="cs-demo-bar"><span>画面確認用：実在庫に反映されません</span><select aria-label="確認する権限" value={data.account.role} onChange={(event) => ctx.setPreviewRole(event.target.value as Role)}><option value="lab">研究室</option><option value="solvent_room_admin">溶媒庫管理</option><option value="global_admin">全体管理者</option></select></div>}{ctx.error && <div className="cs-message" role="alert">最新情報を取得できませんでした：{ctx.error} {button("再読み込み", ctx.refresh, true)}</div>}{!preview && ctx.lastSyncedAt && <div className="cs-sync">最終更新 {new Date(ctx.lastSyncedAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })} <button onClick={ctx.refresh}>更新</button></div>}{content}{message && <div className="cs-message" role="alert">{message}</div>}</main>{tabbar(unreadCount)}</div>
    {modal && <div className="cs-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(""); }}><div className="cs-modal" ref={modalRef} role="dialog" aria-modal="true" aria-label={modal === "cancel" ? "取消確認" : modal === "threshold" ? "下限値変更" : "利用停止確認"}>{modal === "cancel" ? <><h2>この記録を取り消しますか？</h2>{cancellation && cancellationStock && <p className="cs-muted">{data.rooms.find((item) => item.id === cancellationStock.room_id)?.name} ／ {namedStock(cancellationStock)} ／ {new Date(cancellation.occurred_at).toLocaleString("ja-JP")} ／ {formatSignedAmount(cancellation.change_amount)}</p>}{cancellation && cancellationStock && <p className="cs-cancel-change">現在 {formatAmount(cancellationStock.amount)} → 取消後 <strong>{formatAmount(cancellationStock.amount - cancellation.change_amount)}</strong></p>}<label className="cs-field">実操作者名 <em>必須</em><input {...modalCheck.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{modalCheck.error("operator")}<label className="cs-field">取消理由 <em>必須</em><input {...modalCheck.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{modalCheck.error("reason")}</> : modal === "threshold" ? <><h2>在庫下限値を変更</h2><p className="cs-muted">空欄で保存すると下限値の設定を解除します。</p><ChangeList rows={[{ label: "下限値", before: detail?.low_stock_threshold == null ? "未設定" : formatAmount(detail.low_stock_threshold), after: !thresholdValid ? "—" : threshold.trim() === "" ? "未設定（解除）" : formatAmount(Number(threshold)) }]} /><label className="cs-field">下限値（L）<input {...modalCheck.field("threshold")} type="number" min="0" step="0.01" value={threshold} onChange={(event) => setThreshold(event.target.value)} /></label>{modalCheck.error("threshold")}<label className="cs-field">実操作者名 <em>必須</em><input {...modalCheck.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{modalCheck.error("operator")}<label className="cs-field">変更理由 <em>必須</em><input {...modalCheck.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{modalCheck.error("reason")}</> : <><h2>この溶媒を利用停止しますか？</h2><p className="cs-muted">残量がないときだけ停止できます。在庫と履歴は残ります。</p><label className="cs-field">実操作者名 <em>必須</em><input {...modalCheck.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{modalCheck.error("operator")}<label className="cs-field">停止理由 <em>必須</em><input {...modalCheck.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{modalCheck.error("reason")}</>}
      {modalMessage && <div className="cs-message" role="alert">{modalMessage}</div>}
      <div className="cs-pair">{button("閉じる", () => setModal(""), true, saving)}{button(modal === "cancel" ? "記録を取り消す" : modal === "threshold" ? "変更を保存" : "利用停止する", modal === "cancel" ? commitCancellation : modal === "threshold" ? commitThreshold : commitDeactivation, false, saving, modal !== "threshold")}</div></div></div>}
  </div>;
}

function EditLogForm({ log, stock, name, saving, settings, onCancelRecord, onSave }: { log: StockLog; stock?: Stock; name: string; saving: boolean; settings: AppSettings; onCancelRecord: () => void; onSave: (change: EditLogChange) => void }) {
  const [amount, setAmount] = useState(String(Math.abs(log.change_amount)));
  const [unit, setUnit] = useState("L");
  const [operator, setOperator] = useState(log.operator_name);
  const [reason, setReason] = useState("");
  const [actualOperator, setActualOperator] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => new Date(new Date(log.occurred_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  const [confirming, setConfirming] = useState(false);
  const dialogRef = useDialog(confirming, () => setConfirming(false));
  const form = useFieldErrors();
  const date = new Date(occurredAt);
  const litres = movementAmount(amount, unit, settings);
  const amountValid = litres !== null;
  const change = (litres ?? 0) * Math.sign(log.change_amount);
  const after = stock ? Number((stock.amount - log.change_amount + change).toFixed(2)) : 0;
  const check = form.bind({
    amount: !amountValid ? "0より大きい数量を入力してください。" : stock && after < 0 ? `変更後の残量が負になります（変更後 ${formatAmount(after)}）。` : undefined,
    occurredAt: !Number.isFinite(date.getTime()) || date.getTime() > Date.now() || date.getTime() < new Date(stock?.opened_at || 0).getTime() ? "入出庫日時は在庫の開始時刻から現在までで入力してください。" : undefined,
    operator: !operator.trim() ? "記録の実操作者を入力してください。" : undefined,
    actualOperator: !actualOperator.trim() ? "今回の実操作者名を入力してください。" : undefined,
    reason: !reason.trim() ? "変更理由を入力してください。" : undefined,
  });
  return <><div className="cs-card cs-edit-target"><small>対象の記録</small><strong>{name}　{log.change_amount > 0 ? "入庫" : "使用"} {formatSignedAmount(log.change_amount)}</strong><small>{localDateTime(log.occurred_at)}　実操作者 {log.operator_name}</small><p className="cs-edit-kind-hint">入庫と使用を取り違えた記録は、区分を変えられません。この記録を取り消して、正しい区分で記録し直してください。</p><button type="button" className="cs-inline-link" onClick={onCancelRecord}>この記録を取り消す</button></div><div className="cs-field"><AmountInput label={<>{log.change_amount > 0 ? "入庫量" : "使用量"} <em>必須</em></>} amount={amount} unit={unit} onChange={(next) => { if (next.amount !== undefined) setAmount(next.amount); if (next.unit !== undefined) setUnit(next.unit); }} settings={settings} field={check.field("amount")} error={check.error("amount")} /></div>{stock && amountValid && <p className="cs-cancel-change" aria-live="polite">残量 {formatAmount(stock.amount)} → 変更後 <strong>{formatAmount(after)}</strong></p>}<label className="cs-field">入出庫日時 <em>必須</em><input {...check.field("occurredAt")} type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} /></label>{check.error("occurredAt")}<label className="cs-field">記録の実操作者 <em>必須</em><span className="cs-field-hint">履歴に「実操作者」として表示される氏名</span><input {...check.field("operator")} value={operator} onChange={(event) => setOperator(event.target.value)} /></label>{check.error("operator")}<label className="cs-field">今回の実操作者名（編集する人） <em>必須</em><input {...check.field("actualOperator")} value={actualOperator} onChange={(event) => setActualOperator(event.target.value)} placeholder="氏名を入力" /></label>{check.error("actualOperator")}<label className="cs-field">変更理由 <em>必須</em><input {...check.field("reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{check.error("reason")}<div className="cs-actions"><button className="cs-button" disabled={saving || !stock} onClick={() => { if (!stock || !check.check()) return; setConfirming(true); }}>確認して保存</button></div>
    {confirming && stock && <div className="cs-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}><div className="cs-modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="cs-edit-confirm-title"><h2 id="cs-edit-confirm-title">この内容で記録を変更しますか？</h2><p className="cs-muted">{name} ／ {log.change_amount > 0 ? "入庫" : "使用"}の記録</p><ChangeList rows={[
      { label: log.change_amount > 0 ? "入庫量" : "使用量", before: formatSignedAmount(log.change_amount), after: formatSignedAmount(change) },
      { label: "入出庫日時", before: localDateTime(log.occurred_at), after: localDateTime(date) },
      { label: "記録の実操作者", before: log.operator_name, after: operator.trim() },
      { label: "現在の残量", before: formatAmount(stock.amount), after: formatAmount(after) },
    ]} /><ChangeList rows={[{ label: "編集する人", after: actualOperator.trim() }, { label: "変更理由", after: reason.trim() }]} /><div className="cs-pair"><button type="button" className="cs-button cs-secondary" disabled={saving} onClick={() => setConfirming(false)}>修正する</button><button type="button" className="cs-button" disabled={saving} onClick={() => { setConfirming(false); onSave({ change, operator: operator.trim(), occurredAt: date.toISOString(), changedByName: actualOperator.trim(), reason: reason.trim() }); }}>変更を保存</button></div></div></div>}</>;
}

type ExtraProps = { path: string; data: DataSet; selectedRoomId: string; scopedStocks: Stock[]; scopedLogs: StockLog[]; roomName: string; preview: boolean; period: string; setPeriod: (value: string) => void; graphSolventId: string; setGraphSolventId: (value: string) => void; newSolvent: { name: string; cas_number: string; formula: string; molecular_weight: string }; setNewSolvent: (value: { name: string; cas_number: string; formula: string; molecular_weight: string }) => void; targetId: string; setTargetId: (id: string) => void; setModal: (value: "" | "cancel" | "threshold" | "deactivate") => void; mutateDemo: (change: (data: DataSet) => DataSet) => void; go: (path: string) => void; header: (title: string, back?: string, action?: React.ReactNode) => React.ReactNode; card: (children: React.ReactNode, className?: string) => React.ReactNode; button: (label: string, onClick: () => void, secondary?: boolean, disabled?: boolean) => React.ReactNode; linkRow: (title: string, path: string, icon: React.ReactNode, sub?: string, badge?: number) => React.ReactNode; canAdmin: boolean; unreadCount: number };

const DQ_PATTERN = /^(?:\d+)(?:\.\d{1,2})?$/;

function ExtraScreens(props: ExtraProps) {
  const { path, data, selectedRoomId, scopedStocks, scopedLogs, roomName, preview, period, setPeriod, graphSolventId, setGraphSolventId, newSolvent, setNewSolvent, targetId, setTargetId, setModal, mutateDemo, go, header, card, button, linkRow, canAdmin, unreadCount } = props;
  const ctx = useChemstock();
  const [noticeFilter, setNoticeFilter] = useState<"unread" | "acknowledged" | "resolved">("unread");
  const [noticeEditId, setNoticeEditId] = useState("");
  const [noticeNextStatus, setNoticeNextStatus] = useState<"acknowledged" | "resolved">("acknowledged");
  const [noticeOperator, setNoticeOperator] = useState("");
  const [noticeReason, setNoticeReason] = useState("");
  const [noticeError, setNoticeError] = useState("");
  const [noticeSaving, setNoticeSaving] = useState(false);
  const [analysisDays, setAnalysisDays] = useState("90");
  const [masterEditId, setMasterEditId] = useState("");
  const [masterValue, setMasterValue] = useState("");
  const [masterOperator, setMasterOperator] = useState("");
  const [masterReason, setMasterReason] = useState("");
  const [masterError, setMasterError] = useState("");
  const [manageOperator, setManageOperator] = useState("");
  const [manageReason, setManageReason] = useState("");
  const [manageError, setManageError] = useState("");
  const [manageSaving, setManageSaving] = useState(false);
  const [newDesignatedQuantity, setNewDesignatedQuantity] = useState("");
  const [settingEdit, setSettingEdit] = useState<"warning_ratio" | "forecast_window_days" | "">("");
  const [settingValue, setSettingValue] = useState("");
  const [settingOperator, setSettingOperator] = useState("");
  const [settingReason, setSettingReason] = useState("");
  const [settingError, setSettingError] = useState("");
  const [settingSaving, setSettingSaving] = useState(false);
  const [manageAction, setManageAction] = useState<"activate" | "create">("activate");
  const [manageConfirm, setManageConfirm] = useState<"" | "activate" | "create">("");
  const manageForm = useFieldErrors();
  const noticeForm = useFieldErrors();
  const masterForm = useFieldErrors();
  const settingForm = useFieldErrors();
  const operatorError = (value: string) => !value.trim() ? "実操作者名を入力してください。" : undefined;
  const reasonError = (value: string, label = "理由") => !value.trim() ? `${label}を入力してください。` : undefined;
  const dqError = (value: string) => !DQ_PATTERN.test(value) || Number(value) <= 0 || Number(value) >= 100000000 ? "指定数量は0より大きく、小数第2位までの数値で入力してください。" : undefined;
  const manageErrors: Record<"activate" | "create", FieldErrors> = {
    activate: { target: !targetId ? "追加する溶媒を選択してください。" : undefined, operator: operatorError(manageOperator), reason: reasonError(manageReason) },
    create: { operator: operatorError(manageOperator), reason: reasonError(manageReason), name: !newSolvent.name.trim() ? "溶媒名を入力してください。" : undefined, cas_number: !newSolvent.cas_number.trim() ? "CAS番号を入力してください。" : undefined, dq: newDesignatedQuantity ? dqError(newDesignatedQuantity) : undefined },
  };
  const manageCheck = manageForm.bind(manageErrors[manageAction]);
  const noticeCheck = noticeForm.bind({ operator: operatorError(noticeOperator), reason: noticeNextStatus === "resolved" ? reasonError(noticeReason) : undefined });
  const masterCheck = masterForm.bind({ value: dqError(masterValue), operator: operatorError(masterOperator), reason: reasonError(masterReason, "変更理由") });
  const settingValid = settingEdit === "warning_ratio"
    ? /^(?:0\.\d+)$/.test(settingValue) && Number(settingValue) > 0 && Number(settingValue) < 1
    : /^\d{1,3}$/.test(settingValue) && Number(settingValue) >= 1 && Number(settingValue) <= 365;
  const settingCheck = settingForm.bind({ value: settingValid ? undefined : settingEdit === "warning_ratio" ? "0より大きく1未満の数値を入力してください。" : "1〜365の整数を入力してください。", operator: operatorError(settingOperator), reason: reasonError(settingReason, "変更理由") });
  const activeModal = path === "/manage/admin/notifications" && noticeEditId ? "notice"
    : path === "/manage/admin/master" && masterEditId ? "master"
      : path === "/manage/admin/settings" && settingEdit ? "setting"
        : path === "/manage/types/new" && manageConfirm ? "manage" : "";
  const extraModalRef = useDialog(!!activeModal, () => {
    if (activeModal === "notice") setNoticeEditId("");
    if (activeModal === "master") setMasterEditId("");
    if (activeModal === "setting") setSettingEdit("");
    if (activeModal === "manage") setManageConfirm("");
  });
  const beginNoticeChange = (id: string, status: "acknowledged" | "resolved") => {
    setNoticeEditId(id);
    setNoticeNextStatus(status);
    setNoticeOperator("");
    setNoticeReason("");
    setNoticeError("");
    noticeForm.reset();
  };
  const saveNoticeChange = async () => {
    if (!noticeCheck.check()) return;
    if (noticeSaving) return;
    if (preview) {
      mutateDemo((current) => {
        const before = current.notices.find((notice) => notice.id === noticeEditId);
        if (!before) return current;
        const after = { ...before, status: noticeNextStatus };
        return {
          ...current,
          notices: current.notices.map((notice) => notice.id === before.id ? after : notice),
          audits: [{
            id: crypto.randomUUID(), account_id: current.account.id,
            target_type: "notification", target_id: before.id, action: "status_change",
            operator_name: noticeOperator.trim(), reason: noticeReason.trim(),
            before_value: { notification: before }, after_value: { notification: after },
            created_at: new Date().toISOString(),
          }, ...current.audits],
        };
      });
      setNoticeEditId("");
      return;
    }
    setNoticeSaving(true);
    try {
      await ctx.runNotificationCommand(noticeEditId, {
        status: noticeNextStatus,
        operatorName: noticeOperator.trim(),
        reason: noticeReason.trim() || null,
      });
      setNoticeEditId("");
    } catch (cause) {
      setNoticeError(cause instanceof Error ? cause.message : "通知の変更に失敗しました。");
    } finally {
      setNoticeSaving(false);
    }
  };
  const solventName = (id: string) => data.solvents.find((s) => s.id === id)?.name || "不明";
  const activeStock = scopedStocks.filter((s) => s.is_active);
  if (path === "/graph" || path === "/graph/forecast") {
    const solventId = graphSolventId || activeStock[0]?.solvent_id || "";
    const stock = activeStock.find((item) => item.solvent_id === solventId);
    return <>
      {header("残量推移")}
      {roomName && <p className="cs-room-line">研究室：<strong>{roomName}</strong></p>}
      <div className="cs-two-selects">
        <label className="cs-field">溶媒<select value={solventId} onChange={(event) => setGraphSolventId(event.target.value)}>{activeStock.map((item) => <option key={item.id} value={item.solvent_id}>{solventName(item.solvent_id)}</option>)}</select></label>
        <label className="cs-field">実績期間<select value={period} onChange={(event) => setPeriod(event.target.value)}><option value="7">1週間</option><option value="30">1ヶ月</option><option value="90">3ヶ月</option><option value="365">1年</option></select></label>
      </div>
      {stock ? <StockTrend stock={stock} logs={scopedLogs} periodDays={Number(period)} name={solventName(stock.solvent_id)} roomName={roomName} forecast={preview ? previewForecast(stock, data.logs, data.settings) : data.forecasts.find((item) => item.inventoryId === stock.id)} /> : card("表示できる在庫がありません。")}
    </>;
  }
  const roleLabel: Record<Role, string> = { lab: "研究室", solvent_room_admin: "溶媒庫管理", global_admin: "全体管理者" };
  if (path === "/manage") {
    const ownRoom = data.rooms.find((item) => item.id === data.account.room_id)?.name;
    return <>{header("管理")}
      <section className="cs-card cs-account" aria-labelledby="cs-account-title"><h2 id="cs-account-title" className="cs-account-title">ログイン中のアカウント</h2><p className="cs-account-name">{data.account.login_id}</p><p className="cs-account-role">権限：{roleLabel[data.account.role]}{ownRoom ? `（${ownRoom}）` : ""}</p>{preview ? <p className="cs-muted">画面確認用のため、ログアウトはありません。</p> : <form action={signOutAction} onSubmit={() => sessionStorage.removeItem(DRAFT_KEY)}><button className="cs-button cs-secondary cs-logout"><LogOut size={18} aria-hidden="true" />ログアウト</button></form>}</section>
      {linkRow("研究室で使う溶媒", "/manage/types", <FlaskConical size={21} />, "溶媒の追加・利用停止")}{canAdmin && linkRow("管理者画面", "/manage/admin", <Shield size={21} />, undefined, unreadCount)}</>;
  }
  if (path === "/manage/types") {
    const inUse = scopedStocks.filter((stock) => stock.is_active);
    const stopped = scopedStocks.filter((stock) => !stock.is_active);
    const row = (stock: Stock) => { const solvent = data.solvents.find((s) => s.id === stock.solvent_id); return <li className="cs-managed" key={stock.id}><span className="cs-row-body"><strong>{solvent?.name || "不明な溶媒"}</strong><small>CAS {solvent?.cas_number || "—"}</small></span>{stock.is_active ? <><span className="cs-managed-amount">{formatAmount(stock.amount)}</span>{stock.amount === 0 && <button type="button" className="cs-small-button danger" onClick={() => { setTargetId(stock.id); setModal("deactivate"); }}>利用停止</button>}</> : <span className="cs-managed-amount">利用停止中</span>}</li>; };
    return <>{header("研究室で使う溶媒", "/manage")}{roomName && <p className="cs-room-line">研究室：<strong>{roomName}</strong></p>}<p className="cs-muted">在庫一覧や登録・使用に出る溶媒です。使わなくなった溶媒は、残量がなくなると「利用停止」を押せます。</p><div className="cs-actions">{button("＋ 溶媒を追加", () => go("/manage/types/new"))}</div>
      <h3 className="cs-section-title">利用中（{inUse.length}件）</h3>{inUse.length ? <ul className="cs-card cs-managed-list">{inUse.map(row)}</ul> : card("利用中の溶媒はありません。")}
      {stopped.length > 0 && <><h3 className="cs-section-title">利用停止中（{stopped.length}件）</h3><ul className="cs-card cs-managed-list">{stopped.map(row)}</ul><p className="cs-muted">再開するときは「溶媒を追加」で選びます。</p></>}</>;
  }
  if (path === "/manage/types/new") {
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
        if (preview) {
          if (action === "activate") mutateDemo((current) => ({ ...current, stocks: current.stocks.some((s) => s.room_id === selectedRoomId && s.solvent_id === targetId) ? current.stocks.map((s) => s.room_id === selectedRoomId && s.solvent_id === targetId ? { ...s, is_active: true } : s) : [...current.stocks, { id: crypto.randomUUID(), room_id: selectedRoomId, solvent_id: targetId, amount: 0, opening_amount: 0, opened_at: new Date().toISOString(), low_stock_threshold: null, is_active: true }] }));
          else mutateDemo((current) => ({ ...current, solvents: [...current.solvents, { id: crypto.randomUUID(), ...newSolvent, designated_quantity: newDesignatedQuantity ? Number(newDesignatedQuantity) : null }] }));
        } else if (action === "activate") await ctx.runActivateRoomSolvent(selectedRoomId, targetId, manageOperator.trim(), manageReason.trim());
        else await ctx.runAdminManagementCommand("create_solvent", null, { name: newSolvent.name.trim(), casNumber: newSolvent.cas_number.trim(), formula: newSolvent.formula.trim() || null, molecularWeight: newSolvent.molecular_weight.trim() || null, designatedQuantity: newDesignatedQuantity || null, operatorName: manageOperator.trim(), reason: manageReason.trim() });
        setManageOperator(""); setManageReason(""); setTargetId("");
        if (action === "create") { setNewSolvent({ name: "", cas_number: "", formula: "", molecular_weight: "" }); setNewDesignatedQuantity(""); }
        setManageConfirm("");
        go("/manage/types");
      } catch (cause) { setManageConfirm(""); setManageError(cause instanceof Error ? cause.message : "保存に失敗しました。"); }
      finally { setManageSaving(false); }
    };
    return <>{header("溶媒を追加", "/manage/types")}<p className="cs-muted">{roomName ? `${roomName}で` : ""}使う溶媒を追加します。利用停止中の溶媒を選ぶと、利用を再開します。</p><label className="cs-field">追加する溶媒<span className="cs-field-hint">ChemStock に登録済みの溶媒から選びます。</span><select {...manageCheck.field("target")} value={targetId} onChange={(event) => setTargetId(event.target.value)}><option value="">選択してください</option>{available.map((s) => <option key={s.id} value={s.id}>{s.name}（{s.cas_number || "CAS未設定"}）{scopedStocks.some((stock) => stock.solvent_id === s.id && !stock.is_active) ? "・利用停止中" : ""}</option>)}</select></label>{manageCheck.error("target")}<label className="cs-field">実操作者名 <em>必須</em><input {...manageCheck.field("operator")} value={manageOperator} onChange={(event) => setManageOperator(event.target.value)} maxLength={100} /></label>{manageCheck.error("operator")}<label className="cs-field">理由 <em>必須</em><input {...manageCheck.field("reason")} value={manageReason} onChange={(event) => setManageReason(event.target.value)} maxLength={200} /></label>{manageCheck.error("reason")}{manageError && <p className="cs-message" role="alert">{manageError}</p>}<div className="cs-actions">{button("この溶媒を追加", () => confirmManaged("activate"), false, !available.length || manageSaving)}</div>{canCreateMaster && <details className="cs-card"><summary>一覧にない溶媒を新しく登録</summary>{(["name", "cas_number", "formula", "molecular_weight"] as const).map((key) => <Fragment key={key}><label className="cs-field">{key === "name" ? "溶媒名" : key === "cas_number" ? "CAS番号" : key === "formula" ? "分子式" : "分子量"}{(key === "name" || key === "cas_number") && <em>必須</em>}<input {...manageCheck.field(key)} value={newSolvent[key]} onChange={(event) => setNewSolvent({ ...newSolvent, [key]: event.target.value })} /></label>{manageCheck.error(key)}</Fragment>)}<label className="cs-field">指定数量（L、任意）<input {...manageCheck.field("dq")} type="number" min="0.01" step="0.01" value={newDesignatedQuantity} onChange={(event) => setNewDesignatedQuantity(event.target.value)} /></label>{manageCheck.error("dq")}<p className="cs-muted">登録には上の実操作者名と理由を使用します。</p>{button("確認して登録", () => confirmManaged("create"), false, manageSaving)}</details>}{manageConfirm && (() => { const target = data.solvents.find((s) => s.id === targetId); const resumed = scopedStocks.some((stock) => stock.solvent_id === targetId && !stock.is_active); return <div className="cs-overlay"><div ref={extraModalRef} className="cs-modal" role="dialog" aria-modal="true" aria-labelledby="cs-manage-confirm-title">{manageConfirm === "activate" ? <><h2 id="cs-manage-confirm-title">{resumed ? "この溶媒の利用を再開しますか？" : "この溶媒を追加しますか？"}</h2><ChangeList rows={[{ label: "研究室", after: roomName || "—" }, { label: "溶媒", after: target ? `${target.name}（${target.cas_number || "CAS未設定"}）` : "—" }, { label: "状態", before: resumed ? "利用停止中" : "未追加", after: resumed ? "利用中" : `利用中（残量 ${formatAmount(0)}）` }]} /></> : <><h2 id="cs-manage-confirm-title">新しい溶媒を登録しますか？</h2><ChangeList rows={[{ label: "溶媒名", after: newSolvent.name.trim() }, { label: "CAS番号", after: newSolvent.cas_number.trim() }, { label: "分子式", after: newSolvent.formula.trim() || "—" }, { label: "分子量", after: newSolvent.molecular_weight.trim() || "—" }, { label: "指定数量", after: newDesignatedQuantity ? formatAmount(Number(newDesignatedQuantity)) : "未設定" }]} /></>}<ChangeList rows={[{ label: "実操作者", after: manageOperator.trim() }, { label: "理由", after: manageReason.trim() }]} />{manageError && <p className="cs-message" role="alert">{manageError}</p>}<div className="cs-pair">{button("修正する", () => setManageConfirm(""), true, manageSaving)}{button(manageConfirm === "activate" ? (resumed ? "再開する" : "追加する") : "登録する", () => { void saveManaged(manageConfirm); }, false, manageSaving)}</div></div></div>; })()}</>;
  }
  if (path.startsWith("/manage/admin") && !canAdmin) return <>{header("管理者画面", "/manage")}{card("この画面を表示する権限がありません。")}</>;
  if (path === "/manage/admin") return <>{header("管理者画面", "/manage")}{linkRow("通知一覧", "/manage/admin/notifications", <Bell size={21} />, undefined, unreadCount)}{linkRow("指定数量モニター", "/manage/admin/designated-quantity", <AlertTriangle size={21} />)}{linkRow("利用履歴分析", "/manage/admin/analysis", <BarChart3 size={21} />)}{linkRow("溶媒マスタ管理", "/manage/admin/master", <FlaskConical size={21} />)}{linkRow("各種設定", "/manage/admin/settings", <SlidersHorizontal size={21} />)}</>;
  if (path === "/manage/admin/notifications") {
    const notices = data.notices.filter((n) => n.status === noticeFilter);
    const warningRatio = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
    return <>{header("通知一覧", "/manage/admin")}
      <div className="cs-segment cs-notice-tabs">{(["unread", "acknowledged", "resolved"] as const).map((status) => <button type="button" key={status} aria-pressed={noticeFilter === status} className={noticeFilter === status ? "active" : ""} onClick={() => setNoticeFilter(status)}>{status === "unread" ? `未確認${unreadCount ? ` ${unreadCount}` : ""}` : status === "acknowledged" ? "確認済み" : "対応済み"}</button>)}</div>
      {notices.length ? notices.map((notice) => { const state = dqStateFor(Number(notice.ratio), warningRatio); return <div className={`cs-card cs-notice cs-notice-${state}`} key={notice.id}><p className="cs-notice-level"><DqIcon state={state} />{state === "normal" ? "通知" : dqLabel[state]}（{formatRatio(Number(notice.ratio))} 倍）</p><small className="cs-notice-meta">通知時点の溶媒庫の合算倍率 ／ <time dateTime={notice.notified_at}>{localDateTime(notice.notified_at)}</time></small><p><button className="cs-inline-link" onClick={() => go("/manage/admin/designated-quantity")}>現在の倍率を見る</button></p>{notice.status !== "resolved" && <div className="cs-pair">{notice.status === "unread" && button("確認済みにする", () => beginNoticeChange(notice.id, "acknowledged"), true)}{button("対応済みにする", () => beginNoticeChange(notice.id, "resolved"))}</div>}</div>; }) : card("この状態の通知はありません。")}
      {data.adminEmailStatus ? <details className="cs-card"><summary>共有アドレスへのメール通知</summary><div>
        <strong>共有アドレスへのメール通知</strong>
        <p>{data.adminEmailStatus.enabled ? "有効" : "無効（送信しません）"}</p>
        <small>差出人：{data.adminEmailStatus.senderEmail || "未設定"} ／ 宛先：{data.adminEmailStatus.recipientEmail || "未設定"}</small>
        <p><small>送信待ち {data.adminEmailStatus.pendingCount} 件 ／ 送信サービス受付済み {data.adminEmailStatus.acceptedCount} 件 ／ 要確認 {data.adminEmailStatus.failedCount} 件</small></p>
        {data.adminEmailStatus.recentFailures.map((failure) => { const notice = data.notices.find((item) => item.id === failure.notificationId); return <p key={failure.notificationId} className="cs-muted">要確認：{formatDate(failure.updatedAt)}　{notice ? `${localDateTime(notice.notified_at)}の通知（合算 ${formatRatio(Number(notice.ratio))} 倍）` : "通知"}／送信エラー {failure.errorCode}</p>; })}
      </div></details> : null}
      {noticeEditId && <div className="cs-overlay"><div ref={extraModalRef} className="cs-modal" role="dialog" aria-modal="true" aria-label="通知の状態変更"><h2>{noticeNextStatus === "acknowledged" ? "通知を確認済みにする" : "通知を対応済みにする"}</h2><label className="cs-field">実操作者名 <em>必須</em><input {...noticeCheck.field("operator")} value={noticeOperator} onChange={(event) => setNoticeOperator(event.target.value)} maxLength={100} /></label>{noticeCheck.error("operator")}<label className="cs-field">理由 {noticeNextStatus === "resolved" && <em>必須</em>}<input {...noticeCheck.field("reason")} value={noticeReason} onChange={(event) => setNoticeReason(event.target.value)} maxLength={200} /></label>{noticeCheck.error("reason")}{noticeError && <p className="cs-message" role="alert">{noticeError}</p>}<div className="cs-pair">{button("閉じる", () => setNoticeEditId(""), true, noticeSaving)}{button("保存", saveNoticeChange, false, noticeSaving)}</div></div></div>}
    </>;
  }
  if (path === "/manage/admin/analysis") {
    const cutoff = Date.now() - Number(analysisDays) * 86400000;
    const inRange = scopedLogs.filter((l) => l.status === "active" && new Date(l.occurred_at).getTime() >= cutoff);
    const uses = inRange.filter((l) => l.change_amount < 0);
    const adds = inRange.filter((l) => l.change_amount > 0);
    const used = uses.reduce((sum, l) => sum - l.change_amount, 0);
    const ranked = data.solvents.map((s) => ({ id: s.id, name: s.name, amount: uses.filter((l) => scopedStocks.find((stock) => stock.id === l.inventory_id)?.solvent_id === s.id).reduce((sum, l) => sum - l.change_amount, 0) })).filter((item) => item.amount > 0).sort((a, b) => b.amount - a.amount);
    const max = ranked[0]?.amount || 1;
    return <>{header("利用履歴分析", "/manage/admin")}{roomName && <p className="cs-room-line">研究室：<strong>{roomName}</strong></p>}<label className="cs-field">期間<select value={analysisDays} onChange={(event) => setAnalysisDays(event.target.value)}><option value="30">1ヶ月</option><option value="90">3ヶ月</option><option value="365">1年</option></select></label>{card(<dl className="cs-metrics"><div><dt>使用</dt><dd>{uses.length}件</dd></div><div><dt>入庫</dt><dd>{adds.length}件</dd></div><div><dt>累計使用量</dt><dd>{formatAmount(used)}</dd></div></dl>)}<h3 className="cs-section-title">使用量ランキング</h3>{ranked.length ? <div className="cs-card cs-rank"><table><caption className="sr-only">期間内の溶媒ごとの使用量（多い順）</caption><thead><tr><th scope="col">溶媒</th><th scope="col">使用量</th></tr></thead><tbody>{ranked.map((item) => <tr key={item.id}><th scope="row"><span className="cs-rank-name">{item.name}</span><span className="cs-rank-bar" aria-hidden="true"><span style={{ width: `${Math.max(2, (item.amount / max) * 100)}%` }} /></span></th><td>{formatAmount(item.amount)}</td></tr>)}</tbody></table></div> : card("この期間の使用記録はありません。")}</>;
  }
  if (path === "/manage/admin/master") {
    const saveMaster = async () => {
      if (!masterCheck.check()) return;
      setMasterError(""); setManageSaving(true);
      try {
        if (preview) mutateDemo((current) => ({ ...current, solvents: current.solvents.map((solvent) => solvent.id === masterEditId ? { ...solvent, designated_quantity: Number(masterValue) } : solvent) }));
        else await ctx.runAdminManagementCommand("update_designated", masterEditId, { designatedQuantity: masterValue, operatorName: masterOperator.trim(), reason: masterReason.trim() });
        setMasterEditId("");
      } catch (cause) { setMasterError(cause instanceof Error ? cause.message : "保存に失敗しました。"); }
      finally { setManageSaving(false); }
    };
    return <>{header("溶媒マスタ管理", "/manage/admin")}<ul className="cs-card cs-managed-list" aria-label="溶媒マスタ">{data.solvents.map((s) => <li className="cs-managed" key={s.id}><span className="cs-row-body"><strong>{s.name}</strong><small>CAS: {s.cas_number || "—"}</small></span><span className="cs-master-dq"><small>指定数量</small>{s.designated_quantity == null ? "未設定" : formatAmount(s.designated_quantity)}</span>{data.account.role === "global_admin" && <button className="cs-small-button" aria-label={`${s.name}の指定数量を編集`} onClick={() => { setMasterEditId(s.id); setMasterValue(String(s.designated_quantity ?? "")); setMasterOperator(""); setMasterReason(""); setMasterError(""); masterForm.reset(); }}>編集</button>}</li>)}</ul>{masterEditId && <div className="cs-overlay"><div ref={extraModalRef} className="cs-modal" role="dialog" aria-modal="true" aria-label="指定数量の編集"><h2>{solventName(masterEditId)}の指定数量</h2><p className="cs-muted">法令値を確認して入力してください。</p>{(() => { const current = data.solvents.find((s) => s.id === masterEditId)?.designated_quantity; return <ChangeList rows={[{ label: "指定数量", before: current == null ? "未設定" : formatAmount(current), after: DQ_PATTERN.test(masterValue) && Number(masterValue) > 0 ? formatAmount(Number(masterValue)) : "—" }]} />; })()}<label className="cs-field">指定数量（L）<input {...masterCheck.field("value")} type="number" min="0.01" step="0.01" value={masterValue} onChange={(event) => setMasterValue(event.target.value)} /></label>{masterCheck.error("value")}<label className="cs-field">実操作者名 <em>必須</em><input {...masterCheck.field("operator")} value={masterOperator} onChange={(event) => setMasterOperator(event.target.value)} maxLength={100} /></label>{masterCheck.error("operator")}<label className="cs-field">変更理由 <em>必須</em><input {...masterCheck.field("reason")} value={masterReason} onChange={(event) => setMasterReason(event.target.value)} maxLength={200} /></label>{masterCheck.error("reason")}{masterError && <p className="cs-message" role="alert">{masterError}</p>}<div className="cs-pair">{button("閉じる", () => setMasterEditId(""), true, manageSaving)}{button("変更を保存", () => { void saveMaster(); }, false, manageSaving)}</div></div></div>}</>;
  }
  if (path === "/manage/admin/settings") {
    const warning = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
    const saveSetting = async () => {
      if (!settingCheck.check()) return;
      setSettingSaving(true); setSettingError("");
      try {
        if (preview) mutateDemo((current) => ({ ...current,
          settings: settingEdit === "forecast_window_days" ? { ...current.settings, forecastWindowDays: Number(settingValue) } : current.settings,
          adminManagement: { solvents: current.solvents.map((solvent) => ({ id: solvent.id, designatedQuantity: solvent.designated_quantity ?? null })), warningRatio: settingEdit === "warning_ratio" ? Number(settingValue) : warning, forecastWindowDays: settingEdit === "forecast_window_days" ? Number(settingValue) : current.settings.forecastWindowDays },
        }));
        else await ctx.runAdminManagementCommand("update_setting", settingEdit, { value: settingValue, operatorName: settingOperator.trim(), reason: settingReason.trim() });
        setSettingEdit("");
      } catch (cause) { setSettingError(cause instanceof Error ? cause.message : "保存に失敗しました。"); }
      finally { setSettingSaving(false); }
    };
    const canEdit = data.account.role === "global_admin";
    const openSetting = (key: "warning_ratio" | "forecast_window_days") => { setSettingEdit(key); setSettingValue(String(key === "warning_ratio" ? warning : data.settings.forecastWindowDays)); setSettingOperator(""); setSettingReason(""); setSettingError(""); settingForm.reset(); };
    const settingRow = (label: string, value: string, note?: string, key?: "warning_ratio" | "forecast_window_days") => <div className="cs-setting-row"><div className="cs-row-body"><span>{label}</span>{note && <small>{note}</small>}</div><strong>{value}</strong>{key && canEdit && <button type="button" className="cs-small-button" aria-label={`${label}を変更`} onClick={() => openSetting(key)}>変更</button>}</div>;
    return <>{header("各種設定", "/manage/admin")}{card(<><h2>表示・予測設定</h2>{settingRow("早期警告倍率", `${warning} 倍`, "アプリ独自の表示基準", "warning_ratio")}{settingRow("予測参照期間", `${data.settings.forecastWindowDays} 日`, "下限到達の予測に使う期間", "forecast_window_days")}{settingRow("ガロン換算", `${data.settings.unitGalToL} L`)}{settingRow("斗缶換算", `${data.settings.unitTokanToL} L`)}</>)}{!canEdit && <p className="cs-muted">設定の変更は全体管理者だけができます。</p>}{settingEdit && <div className="cs-overlay"><div ref={extraModalRef} className="cs-modal" role="dialog" aria-modal="true" aria-label="設定の変更"><h2>{settingEdit === "warning_ratio" ? "早期警告倍率" : "予測参照期間"}を変更</h2>{(() => { const unit = settingEdit === "warning_ratio" ? " 倍" : " 日"; const current = settingEdit === "warning_ratio" ? warning : data.settings.forecastWindowDays; return <ChangeList rows={[{ label: settingEdit === "warning_ratio" ? "早期警告倍率" : "予測参照期間", before: `${current}${unit}`, after: settingValid ? `${Number(settingValue)}${unit}` : "—" }]} />; })()}<label className="cs-field">新しい値 {settingEdit === "warning_ratio" ? "（0より大きく1未満）" : "（1〜365日）"}<input {...settingCheck.field("value")} type="number" step={settingEdit === "warning_ratio" ? "0.01" : "1"} value={settingValue} onChange={(event) => setSettingValue(event.target.value)} /></label>{settingCheck.error("value")}<label className="cs-field">実操作者名 <em>必須</em><input {...settingCheck.field("operator")} value={settingOperator} onChange={(event) => setSettingOperator(event.target.value)} maxLength={100} /></label>{settingCheck.error("operator")}<label className="cs-field">変更理由 <em>必須</em><input {...settingCheck.field("reason")} value={settingReason} onChange={(event) => setSettingReason(event.target.value)} maxLength={200} /></label>{settingCheck.error("reason")}{settingError && <p className="cs-message" role="alert">{settingError}</p>}<div className="cs-pair">{button("閉じる", () => setSettingEdit(""), true, settingSaving)}{button("変更を保存", () => { void saveSetting(); }, false, settingSaving)}</div></div></div>}</>;
  }
  if (path === "/manage/admin/designated-quantity") {
    const overview = preview ? previewDesignatedQuantity(data) : data.adminOverview;
    const ratio = overview?.totalRatio;
    const warning = data.adminManagement?.warningRatio ?? data.adminOverview?.warningRatio ?? 0.8;
    const breakdown = [
      ...(overview?.breakdown ?? []),
      ...data.solvents.filter((solvent) => solvent.designated_quantity != null && !overview?.breakdown.some((item) => item.solventId === solvent.id))
        .map((solvent) => ({ solventId: solvent.id, solventName: solvent.name, amount: 0, designatedQuantity: solvent.designated_quantity!, ratio: 0 })),
    ].sort((a, b) => b.ratio - a.ratio || a.solventName.localeCompare(b.solventName, "ja"));
    return <>{header("指定数量モニター", "/manage/admin")}{ratio == null ? card("倍率を取得できませんでした。") : <>
      {card(<div className={`cs-dq ${ratio >= 1 ? "cs-dq-exceeded" : ratio >= warning ? "cs-dq-warning" : ""}`}><small>溶媒庫 合算倍率</small><strong>{formatRatio(Number(ratio))} 倍</strong><span><DqIcon state={dqStateFor(ratio, warning)} size={16} />{dqLabel[dqStateFor(ratio, warning)]}</span><small>接近の表示基準：{warning}倍（ChemStock独自の早期警告）</small></div>)}
      {linkRow(`未確認の通知 ${unreadCount}件`, "/manage/admin/notifications", <Bell size={20} />)}
      {preview && <p className="cs-muted">画面確認用データの現在量から集計しています。</p>}
      <h3 className="cs-section-title">溶媒別の内訳</h3>
      <p className="cs-muted">現在量は溶媒庫内の全研究室の利用中在庫を合算しています。倍数＝現在量 ÷ 指定数量。</p>
      {breakdown.length ? <div className="cs-card cs-dq-breakdown"><table>
        <caption className="sr-only">溶媒ごとの現在量、指定数量、倍数（倍数の大きい順）</caption>
        <thead><tr><th scope="col">溶媒</th><th scope="col">現在量</th><th scope="col">指定数量</th><th scope="col">倍数</th></tr></thead>
        <tbody>{breakdown.map((item) => <tr key={item.solventId}>
          <th scope="row">{item.solventName}</th><td>{formatAmount(Number(item.amount))}</td><td>{formatAmount(Number(item.designatedQuantity))}</td><td>{formatRatio(Number(item.ratio))}</td>
        </tr>)}</tbody>
      </table></div> : card("指定数量が設定された溶媒はありません。")}
      {!!overview?.unconfiguredSolvents.length && <details className="cs-card cs-dq-unconfigured">
        <summary>指定数量が未設定の溶媒（{overview.unconfiguredSolvents.length}件）</summary>
        <p className="cs-muted">以下の在庫は合算倍率に含まれていません。溶媒マスタの設定を確認してください。</p>
        {overview.unconfiguredSolvents.map((item) => <p key={item.solventId}>{item.solventName}：{formatAmount(Number(item.amount))}</p>)}
      </details>}
      <details className="cs-card cs-dq-help"><summary>指定数量と合算倍率について</summary>
        <p>指定数量は危険物の分類・性状に応じて決まります。製品のSDSと法令を確認した値を溶媒マスタに登録してください。</p>
        <p>同じ場所で複数の危険物を保管する場合は、溶媒ごとの倍数を合算して判定します。</p>
        <p><a className="cs-inline-link" href="https://laws.e-gov.go.jp/law/334CO0000000306" target="_blank" rel="noreferrer">危険物の規制に関する政令 別表第三</a></p>
        <p><Link className="cs-inline-link" href={ctx.href("/manage/admin/master")}>溶媒マスタの指定数量を確認</Link></p>
      </details>
    </>}</>;
  }
  return <>{header("画面が見つかりません", "/protected")}{card("指定された画面はありません。")}</>;
}
