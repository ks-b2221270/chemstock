import type { Database, Json } from "./database";

// テーブルの行の型は、マイグレーションから生成した lib/database.types.ts（lib/database.ts 経由）から作る（#55）。
// DB で check 制約にしている文字列（role・status）は、生成型では string なので、下の toRole などで絞り込む。
type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export const ROLES = ["lab", "solvent_room_admin", "global_admin"] as const;
export type Role = (typeof ROLES)[number];
export type Room = Pick<Row<"rooms">, "id" | "name">;
export type Solvent = Pick<Row<"solvents">, "id" | "name" | "cas_number" | "formula" | "molecular_weight"> & { designated_quantity?: number | null };
export type Stock = Pick<Row<"inventory">, "id" | "room_id" | "solvent_id" | "amount" | "opening_amount" | "opened_at" | "low_stock_threshold" | "is_active"> & { last_updated?: string };
export type StockLog = Pick<Row<"inventory_logs">, "id" | "inventory_id" | "change_amount" | "operator_name" | "purpose" | "occurred_at"> & { status: "active" | "cancelled" };
export type DemoAudit = { id: string; account_id: string; target_type: "log" | "inventory" | "notification"; target_id: string; action: "cancel" | "correct" | "threshold" | "deactivate" | "status_change"; operator_name: string; reason: string; before_value: Record<string, unknown>; after_value: Record<string, unknown>; created_at: string };
export type Notice = { id: string; message: string; ratio: number; status: "unread" | "acknowledged" | "resolved"; notified_at: string };
export type AdminOverview = { totalRatio: number; warningRatio: number; state: "normal" | "warning" | "exceeded"; breakdown: { solventId: string; solventName: string; amount: number; baseUnit: "L"; designatedQuantity: number; ratio: number }[]; unconfiguredSolvents: { solventId: string; solventName: string; amount: number }[]; unreadNotificationCount: number; notifications: Notice[] };
export type AdminEmailStatus = { enabled: boolean; recipientEmail: string | null; senderEmail: string | null; pendingCount: number; acceptedCount: number; failedCount: number; recentFailures: { notificationId: string; errorCode: string; updatedAt: string }[] };
export type AdminManagement = { solvents: { id: string; designatedQuantity: number | null }[]; warningRatio: number; forecastWindowDays: number };
export type Account = Pick<Row<"accounts">, "id" | "room_id" | "login_id"> & { role: Role };

/** accounts.role（check 制約付きの text）を Role に絞り込む。想定外の値は読み込みエラーにする */
export function toRole(value: string): Role {
  const role = ROLES.find((item) => item === value);
  if (!role) throw new Error("アカウントの権限を読み取れません。");
  return role;
}
/** inventory_logs.status（check 制約付きの text）を絞り込む */
export function toLogStatus(value: string): StockLog["status"] {
  if (value === "active" || value === "cancelled") return value;
  throw new Error("入出庫履歴の状態を読み取れません。");
}
/**
 * jsonb を返す RPC（app_settings・admin_overview など）の結果を画面の型として受け取る。
 * 生成型では戻り値が Json になり列の形を表せないため、ここだけで型を付ける。
 * 形はマイグレーションの関数が決め、scripts/verify_inventory_commands.py などの検証で確かめている。
 */
export const fromRpcJson = <T>(value: Json): T => value as T;
export type AppSettings = { unitGalToL: number; unitTokanToL: number; forecastWindowDays: number };
export type Forecast = { inventoryId: string; status: "forecast" | "no_outbound_history" | "threshold_not_set" | "already_below_threshold" | "inactive" | "beyond_horizon"; dailyUse: number; daysUntilLow: number | null; forecastAt: string | null };
export type DataSet = { account: Account; rooms: Room[]; solvents: Solvent[]; stocks: Stock[]; logs: StockLog[]; audits: DemoAudit[]; notices: Notice[]; settings: AppSettings; forecasts: Forecast[]; adminOverview?: AdminOverview | null; adminEmailStatus?: AdminEmailStatus | null; adminManagement?: AdminManagement | null };

const now = new Date();
const ago = (days: number) => new Date(now.getTime() - days * 86400000).toISOString();

// 本番ビルドでは画面確認用データへの導線を出さない。開発環境と Vercel のプレビューデプロイでだけ表示する。
export const previewLinkEnabled = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";

export const demoData: DataSet = {
  account: { id: "demo-account", room_id: "room-yamada", role: "solvent_room_admin", login_id: "山田研" },
  rooms: [{ id: "room-yamada", name: "山田研" }, { id: "room-suzuki", name: "鈴木研" }],
  solvents: [
    { id: "methanol", name: "メタノール", cas_number: "67-56-1", formula: "CH₄O", molecular_weight: "32.04", designated_quantity: 400 },
    { id: "ethanol", name: "エタノール", cas_number: "64-17-5", formula: "C₂H₆O", molecular_weight: "46.07", designated_quantity: 400 },
    { id: "acetone", name: "アセトン", cas_number: "67-64-1", formula: "C₃H₆O", molecular_weight: "58.08", designated_quantity: 400 },
    { id: "toluene", name: "トルエン", cas_number: "108-88-3", formula: "C₇H₈", molecular_weight: "92.14", designated_quantity: 200 },
    { id: "hexane", name: "ヘキサン", cas_number: "110-54-3", formula: "C₆H₁₄", molecular_weight: "86.18", designated_quantity: 200 },
  ],
  stocks: [
    { id: "stock-methanol", room_id: "room-yamada", solvent_id: "methanol", amount: 32.5, opening_amount: 29.5, opened_at: ago(30), low_stock_threshold: 5, is_active: true },
    { id: "stock-ethanol", room_id: "room-yamada", solvent_id: "ethanol", amount: 18, opening_amount: 20, opened_at: ago(30), low_stock_threshold: 5, is_active: true },
    { id: "stock-acetone", room_id: "room-yamada", solvent_id: "acetone", amount: 2, opening_amount: 3, opened_at: ago(30), low_stock_threshold: 5, is_active: true },
    { id: "stock-toluene", room_id: "room-yamada", solvent_id: "toluene", amount: 1.5, opening_amount: 1.5, opened_at: ago(30), low_stock_threshold: 3, is_active: true },
    { id: "stock-other", room_id: "room-suzuki", solvent_id: "methanol", amount: 21, opening_amount: 21, opened_at: ago(30), low_stock_threshold: 4, is_active: true },
    { id: "stock-suzuki-hexane", room_id: "room-suzuki", solvent_id: "hexane", amount: 180, opening_amount: 180, opened_at: ago(30), low_stock_threshold: 20, is_active: true },
  ],
  logs: [
    { id: "log-1", inventory_id: "stock-methanol", change_amount: 3, operator_name: "学生A", purpose: null, status: "active", occurred_at: ago(2) },
    { id: "log-2", inventory_id: "stock-acetone", change_amount: -1, operator_name: "学生B", purpose: "実験", status: "active", occurred_at: ago(4) },
    { id: "log-3", inventory_id: "stock-ethanol", change_amount: -2, operator_name: "学生A", purpose: "洗浄", status: "active", occurred_at: ago(7) },
  ],
  audits: [],
  notices: [{ id: "notice-1", message: "指定数量の倍数が 1.09 になり、1.0以上となりました", ratio: 1.0913, status: "unread", notified_at: ago(1) }],
  settings: { unitGalToL: 3.8, unitTokanToL: 18, forecastWindowDays: 30 },
  forecasts: [],
  adminEmailStatus: { enabled: false, recipientEmail: null, senderEmail: null, pendingCount: 0, acceptedCount: 0, failedCount: 0, recentFailures: [] },
};

/**
 * 量の表示（#47）。数量は小数第2位まで保存するので、どの画面でも小数第2位まで出す（例: 2.00 L、1,234.50 L）。
 * 負の値は「−」（U+2212）で表す。換算係数とグラフの目盛りには使わない。
 */
export const formatAmount = (amount: number) => {
  const rounded = Math.round(amount * 100) / 100;
  return `${rounded < 0 ? "−" : ""}${Math.abs(rounded).toLocaleString("ja-JP", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
};
/**
 * 指定数量の倍率の表示（#49）。全画面で小数第3位までにし、端数は切り捨てる。
 * 切り上げると 0.9996 倍が「1.000 倍」と出て、基準に届いていないのに超過と読めるため。
 */
export const formatRatio = (ratio: number) => (Math.floor(ratio * 1000 + 1e-6) / 1000).toFixed(3);
/** 入出庫の量。増減がわかるよう符号を付ける（例: +2.00 L、−1.50 L） */
export const formatSignedAmount = (value: number) => `${Math.round(value * 100) > 0 ? "+" : ""}${formatAmount(value)}`;
export const formatDate = (value: string) => new Date(value).toLocaleDateString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit" });
export const toLitres = (amount: number, unit: string, settings: AppSettings) => amount * (unit === "gal" ? settings.unitGalToL : unit === "斗缶" ? settings.unitTokanToL : 1);

export function previewDesignatedQuantity(data: Pick<DataSet, "solvents" | "stocks">): Pick<AdminOverview, "totalRatio" | "breakdown" | "unconfiguredSolvents"> {
  const amounts = new Map<string, number>();
  for (const stock of data.stocks) {
    if (stock.is_active && stock.amount > 0) {
      amounts.set(stock.solvent_id, (amounts.get(stock.solvent_id) ?? 0) + stock.amount);
    }
  }
  const breakdown: AdminOverview["breakdown"] = [];
  const unconfiguredSolvents: AdminOverview["unconfiguredSolvents"] = [];
  for (const solvent of data.solvents) {
    const amount = amounts.get(solvent.id);
    if (amount == null) continue;
    if (solvent.designated_quantity == null) {
      unconfiguredSolvents.push({ solventId: solvent.id, solventName: solvent.name, amount });
    } else {
      breakdown.push({ solventId: solvent.id, solventName: solvent.name, amount, baseUnit: "L", designatedQuantity: solvent.designated_quantity, ratio: amount / solvent.designated_quantity });
    }
  }
  return { totalRatio: breakdown.reduce((total, item) => total + item.ratio, 0), breakdown, unconfiguredSolvents };
}

/** 下限値の入力。空欄（解除）か、0以上・小数第2位までの数値なら正しい */
export const isThresholdInput = (value: string) => value.trim() === "" || /^\d+(\.\d{1,2})?$/.test(value.trim());
export function movementAmount(value: string, unit: string, settings: AppSettings): number | null {
  if (!/^(?:\d+)(?:\.\d{1,4})?$/.test(value)) return null;
  const amount = Number(value);
  const litres = toLitres(amount, unit, settings);
  if (!Number.isFinite(litres) || litres <= 0 || litres >= 100000000) return null;
  const rounded = Math.round((litres + Number.EPSILON) * 100) / 100;
  return rounded > 0 && rounded < 100000000 ? rounded : null;
}

export function previewForecast(stock: Stock, logs: StockLog[], settings: AppSettings, now = new Date()): Forecast {
  const base: Forecast = { inventoryId: stock.id, status: "no_outbound_history", dailyUse: 0, daysUntilLow: null, forecastAt: null };
  if (!stock.is_active) return { ...base, status: "inactive" };
  if (stock.low_stock_threshold == null) return { ...base, status: "threshold_not_set" };
  if (stock.amount <= stock.low_stock_threshold) return { ...base, status: "already_below_threshold" };
  const start = now.getTime() - settings.forecastWindowDays * 86400000;
  const used = logs.filter((log) => log.inventory_id === stock.id && log.status === "active" && log.change_amount < 0 && new Date(log.occurred_at).getTime() >= start && new Date(log.occurred_at).getTime() <= now.getTime()).reduce((total, log) => total - log.change_amount, 0);
  if (used <= 0) return base;
  const dailyUse = used / settings.forecastWindowDays;
  const daysUntilLow = (stock.amount - stock.low_stock_threshold) / dailyUse;
  if (daysUntilLow > 365) return { ...base, status: "beyond_horizon", dailyUse };
  return { inventoryId: stock.id, status: "forecast", dailyUse, daysUntilLow, forecastAt: new Date(now.getTime() + daysUntilLow * 86400000).toISOString() };
}
