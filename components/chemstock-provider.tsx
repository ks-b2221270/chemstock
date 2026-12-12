"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { JsonPayload } from "@/lib/database";
import { readAllInventoryLogs } from "@/lib/supabase/inventory-logs";
import { GENERIC_SAVE_ERROR, knownErrorMessage, loadErrorMessage, UserFacingError } from "@/lib/error-messages";
import { AdminEmailStatus, AdminManagement, AdminOverview, AppSettings, DataSet, Forecast, fromRpcJson, toRole } from "@/lib/chemstock-ui";

type ChemstockContextValue = {
  data: DataSet | null;
  loading: boolean;
  error: string;
  lastSyncedAt: string | null;
  refresh: () => void;
  selectedRoomId: string;
  selectRoom: (id: string) => void;
  runCommand: (operation: "movement" | "cancel" | "correct" | "threshold" | "deactivate", targetId: string, payload: JsonPayload) => Promise<void>;
  runNotificationCommand: (notificationId: string, payload: { status: "acknowledged" | "resolved"; operatorName: string; reason: string | null }) => Promise<void>;
  runActivateRoomSolvent: (roomId: string, solventId: string, operatorName: string, reason: string) => Promise<void>;
  runAdminManagementCommand: (operation: "create_solvent" | "update_designated" | "update_setting", targetId: string | null, payload: JsonPayload) => Promise<void>;
};

const ChemstockContext = createContext<ChemstockContextValue | null>(null);
const PENDING_KEY = "chemstock-pending-commands-v1";

function pendingKeyFor(signature: string) {
  let stored: Record<string, string> = {};
  try { stored = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "{}"); } catch { /* ignore a broken draft */ }
  const key = stored[signature] || crypto.randomUUID();
  stored[signature] = key;
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(stored));
  return key;
}

function clearPendingKey(signature: string) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "{}") as Record<string, string>;
    delete stored[signature];
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(stored));
  } catch { sessionStorage.removeItem(PENDING_KEY); }
}

/** 保存の RPC のエラーを、画面に出す文のエラーにする。対応表にないものは汎用の文にし、詳細はコンソールに出す */
function commandError(error: { message?: string | null; code?: string | null }, messages: Record<string, string>, codes: Record<string, string> = {}) {
  const known = knownErrorMessage(error, messages, codes);
  if (!known) console.error("ChemStock: 保存に失敗しました", error);
  return new UserFacingError(known ?? GENERIC_SAVE_ERROR);
}

export function ChemstockProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const outsideDashboard = pathname === "/" || pathname.startsWith("/auth");
  const [data, setData] = useState<DataSet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const dataRef = useRef<DataSet | null>(null);

  useEffect(() => { dataRef.current = data; }, [data]);
  useEffect(() => {
    if (outsideDashboard) return;
    const onFocus = () => setReloadVersion((version) => version + 1);
    const onVisibility = () => { if (document.visibilityState === "visible") onFocus(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [outsideDashboard]);

  const refresh = useCallback(() => setReloadVersion((version) => version + 1), []);

  useEffect(() => {
    if (outsideDashboard) return;
    let cancelled = false;
    async function fetchData() {
      if (!dataRef.current) setLoading(true);
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
        setError("Supabase の接続設定がありません。");
        setData(null);
        setLoading(false);
        return;
      }
      try {
        const client = createClient();
        const auth = await client.auth.getUser();
        if (!auth.data.user) {
          router.replace("/auth/login");
          return;
        }
        const accountResult = await client.from("accounts").select("id, room_id, role, login_id").eq("id", auth.data.user.id).single();
        if (accountResult.error || !accountResult.data) throw new UserFacingError("アカウント情報を取得できません。基礎DBとアカウントを確認してください。");
        const [rooms, solvents, stocks, logs, settingsResult, forecastsResult] = await Promise.all([
          client.from("rooms").select("id, name").order("name"),
          client.from("solvents").select("id, name, cas_number, formula, molecular_weight").order("name"),
          client.from("inventory").select("id, room_id, solvent_id, amount, opening_amount, opened_at, low_stock_threshold, is_active, last_updated"),
          readAllInventoryLogs(client),
          client.rpc("app_settings"),
          client.rpc("inventory_forecasts"),
        ]);
        const problem = [rooms, solvents, stocks, settingsResult, forecastsResult].find((result) => result.error)?.error;
        if (problem) throw problem;
        const settings = fromRpcJson<AppSettings | null>(settingsResult.data);
        if (!settings || !Number.isFinite(Number(settings.unitGalToL)) || !Number.isFinite(Number(settings.unitTokanToL)) || !Number.isInteger(Number(settings.forecastWindowDays))) {
          throw new UserFacingError("換算・予測設定を取得できません。もう一度読み込んでください。");
        }
        let adminOverview: AdminOverview | null = null;
        let adminEmailStatus: AdminEmailStatus | null = null;
        let adminManagement: AdminManagement | null = null;
        if (accountResult.data.role === "solvent_room_admin" || accountResult.data.role === "global_admin") {
          const [overview, emailStatus, management] = await Promise.all([
            client.rpc("admin_overview"), client.rpc("admin_email_status"), client.rpc("admin_management"),
          ]);
          if (overview.error) throw overview.error;
          if (management.error) throw management.error;
          adminOverview = fromRpcJson<AdminOverview>(overview.data);
          adminManagement = fromRpcJson<AdminManagement>(management.data);
          // The email migration is optional until the institution enables it.
          if (!emailStatus.error) adminEmailStatus = fromRpcJson<AdminEmailStatus>(emailStatus.data);
        }
        if (cancelled) return;
        const next: DataSet = {
          account: { ...accountResult.data, role: toRole(accountResult.data.role) },
          rooms: rooms.data || [],
          solvents: (solvents.data || []).map((solvent) => ({ ...solvent, designated_quantity: adminManagement?.solvents.find((item) => item.id === solvent.id)?.designatedQuantity ?? null })),
          stocks: (stocks.data || []).map((stock) => ({ ...stock, amount: Number(stock.amount), opening_amount: Number(stock.opening_amount), low_stock_threshold: stock.low_stock_threshold == null ? null : Number(stock.low_stock_threshold) })),
          logs,
          notices: adminOverview?.notifications || [],
          settings: { unitGalToL: Number(settings.unitGalToL), unitTokanToL: Number(settings.unitTokanToL), forecastWindowDays: Number(settings.forecastWindowDays) },
          forecasts: fromRpcJson<Forecast[] | null>(forecastsResult.data) || [],
          adminOverview,
          adminEmailStatus,
          adminManagement,
        };
        setData(next);
        setSelectedRoomId((current) => next.account.role === "global_admin" && next.rooms.some((room) => room.id === current)
          ? current : next.account.room_id || next.rooms[0]?.id || "");
        setError("");
        setLastSyncedAt(new Date().toISOString());
      } catch (cause) {
        if (!cancelled) { if (!dataRef.current) setData(null); if (!(cause instanceof UserFacingError)) console.error("ChemStock: データの取得に失敗しました", cause); setError(loadErrorMessage(cause)); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchData();
    return () => { cancelled = true; };
  // 画面を移っただけでは取り直さない（共通レイアウトに置いているのでデータは残る）。
  // 取り直すのは、ダッシュボードに入ったとき・保存の後・フォーカスが戻ったとき・再読み込みのとき（#89）
  }, [router, outsideDashboard, reloadVersion]);

  const runCommand = useCallback(async (operation: "movement" | "cancel" | "correct" | "threshold" | "deactivate", targetId: string, payload: JsonPayload) => {
    const signature = JSON.stringify([dataRef.current?.account.id, operation, targetId, payload]);
    const key = pendingKeyFor(signature);
    const client = createClient();
    const { error } = await client.rpc("inventory_command", {
      p_operation: operation,
      p_target_id: targetId,
      p_payload: payload,
      p_idempotency_key: key,
    });
    if (error) {
      const messages: Record<string, string> = {
        TARGET_NOT_FOUND: "対象が見つからないか、操作する権限がありません。",
        INSUFFICIENT_STOCK: "更新後の在庫が不足します。",
        INVALID_LOG_STATE: "この履歴は変更できません。",
        INACTIVE_INVENTORY: "利用停止中の在庫は変更できません。",
        INVALID_INVENTORY_STATE: "残量が0 Lの利用中在庫のみ停止できます。",
        VERSION_CONFLICT: "ほかの更新が反映されています。画面を読み込み直してください。",
        IDEMPOTENCY_KEY_REUSED: "再送キーが別の操作に使われました。",
      };
      throw commandError(error, messages);
    }
    clearPendingKey(signature);
    setReloadVersion((version) => version + 1);
  }, []);

  const runNotificationCommand = useCallback(async (notificationId: string, payload: { status: "acknowledged" | "resolved"; operatorName: string; reason: string | null }) => {
    const signature = JSON.stringify([dataRef.current?.account.id, "notification_status", notificationId, payload]);
    const key = pendingKeyFor(signature);
    const client = createClient();
    const { error } = await client.rpc("notification_command", {
      p_notification_id: notificationId,
      p_payload: payload,
      p_idempotency_key: key,
    });
    if (error) {
      const messages: Record<string, string> = {
        UNAUTHORIZED: "通知を変更する権限がありません。",
        TARGET_NOT_FOUND: "通知が見つかりません。",
        INVALID_NOTIFICATION_STATE: "通知の状態が変わっています。画面を読み込み直してください。",
      };
      throw commandError(error, messages);
    }
    clearPendingKey(signature);
    setReloadVersion((version) => version + 1);
  }, []);

  const runActivateRoomSolvent = useCallback(async (roomId: string, solventId: string, operatorName: string, reason: string) => {
    const signature = JSON.stringify([dataRef.current?.account.id, "activate_room_solvent", roomId, solventId, operatorName, reason]);
    const key = pendingKeyFor(signature);
    const { error } = await createClient().rpc("activate_room_solvent", { p_room_id: roomId, p_solvent_id: solventId, p_operator_name: operatorName, p_reason: reason, p_idempotency_key: key });
    if (error) {
      const messages: Record<string, string> = {
        ALREADY_ACTIVE: "すでに管理対象です。画面を更新してください。",
        TARGET_NOT_FOUND: "対象が見つからないか、操作する権限がありません。",
        INVALID_COMMAND: "入力内容を確認してください。",
        IDEMPOTENCY_KEY_REUSED: "再送キーが別の操作に使われました。",
      };
      throw commandError(error, messages);
    }
    clearPendingKey(signature);
    setReloadVersion((version) => version + 1);
  }, []);

  const runAdminManagementCommand = useCallback(async (operation: "create_solvent" | "update_designated" | "update_setting", targetId: string | null, payload: JsonPayload) => {
    const signature = JSON.stringify([dataRef.current?.account.id, operation, targetId, payload]);
    const key = pendingKeyFor(signature);
    const { error } = await createClient().rpc("admin_management_command", { p_operation: operation, p_target_id: targetId, p_payload: payload, p_idempotency_key: key });
    if (error) {
      const messages: Record<string, string> = {
        UNAUTHORIZED: "この設定を変更する権限がありません。",
        TARGET_NOT_FOUND: "対象が見つかりません。画面を更新してください。",
        INVALID_COMMAND: "入力内容を確認してください。",
        INVALID_OPERATOR_OR_REASON: "実操作者名と理由を確認してください。",
        INVALID_SOLVENT: "溶媒名とCAS番号を確認してください。",
        INVALID_DESIGNATED_QUANTITY: "指定数量を確認してください。",
        INVALID_SETTING: "設定値を確認してください。",
        IDEMPOTENCY_KEY_REUSED: "再送キーが別の操作に使われました。",
      };
      throw commandError(error, messages, operation === "create_solvent" ? { "23505": "このCAS番号はすでに登録されています。" } : {});
    }
    clearPendingKey(signature);
    setReloadVersion((version) => version + 1);
  }, []);

  const selectRoom = useCallback((id: string) => {
    setSelectedRoomId(id);
    sessionStorage.removeItem("chemstock-adjust-draft");
  }, []);

  const value = useMemo(() => ({ data, loading, error, lastSyncedAt, refresh, selectedRoomId, selectRoom, runCommand, runNotificationCommand, runActivateRoomSolvent, runAdminManagementCommand }), [data, loading, error, lastSyncedAt, refresh, selectedRoomId, selectRoom, runCommand, runNotificationCommand, runActivateRoomSolvent, runAdminManagementCommand]);
  return <ChemstockContext.Provider value={value}>{children}</ChemstockContext.Provider>;
}

export function useChemstock() {
  const value = useContext(ChemstockContext);
  if (!value) throw new Error("ChemstockProvider is missing");
  return value;
}
