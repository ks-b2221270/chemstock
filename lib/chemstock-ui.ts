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
export type DataSet = { account: Account; rooms: Room[]; solvents: Solvent[]; stocks: Stock[]; notices: Notice[]; settings: AppSettings; forecasts: Forecast[]; adminOverview?: AdminOverview | null; adminEmailStatus?: AdminEmailStatus | null; adminManagement?: AdminManagement | null };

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

// 画面で共通に使う判定と書式
export type DqState = "normal" | "warning" | "exceeded";
export const dqStateFor = (ratio: number, warning: number): DqState => ratio >= 1 ? "exceeded" : ratio >= warning ? "warning" : "normal";
export const dqLabel: Record<DqState, string> = { normal: "基準内", warning: "接近", exceeded: "基準超過" };
export const ADMIN_ROLES: Role[] = ["solvent_room_admin", "global_admin"];
export const isLowStock = (stock: Stock) => stock.low_stock_threshold != null && stock.amount <= stock.low_stock_threshold;
export const forecastLabel = (value: string) => `${new Date(value).toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" })}頃に下限到達の見込み`;
export const localDateTime = (value: string | Date) => new Date(value).toLocaleString("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
/** 履歴の日時。今年なら年を省く */
export const logTime = (value: string) => { const date = new Date(value); return date.toLocaleString("ja-JP", { ...(date.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}), month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); };

/** 入出庫日時の入力が範囲外のときのエラー文 */
export const OCCURRED_AT_ERROR = "入出庫日時は在庫の開始時刻から現在までで入力してください。";

/** 入出庫日時（ミリ秒）が、在庫の開始時刻から現在までに入っているか。登録と記録の編集で使う */
export function isOccurredAtInRange(time: number, openedAt?: string | null) {
  return Number.isFinite(time) && time <= Date.now() && time >= new Date(openedAt || 0).getTime();
}

/**
 * 訂正・取消で、途中の残量が負になる期間ができる（または今より深くなる）か（#101）。
 * minBefore / minAfter は、変更の前後での途中の残量の最小値（log_change_check RPC）。
 */
export function makesMidwayNegative(check: { minBefore: number; minAfter: number }) {
  return check.minAfter < 0 && check.minAfter < check.minBefore - 0.005;
}
