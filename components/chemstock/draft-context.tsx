"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useChemstock } from "@/components/chemstock-provider";
import { DRAFT_KEY, emptyDraft, type Draft } from "@/components/chemstock/session-state";
import { movementAmount, type AppSettings, type Stock } from "@/lib/chemstock-ui";

/** 直前に記録した入出庫（完了画面に出す） */
export type MovementResult = { roomName: string; solventName: string; type: "add" | "use"; change: number; after: number };
const RESULT_KEY = "chemstock-last-movement";

type DraftContextValue = {
  draft: Draft;
  /** 入力中の内容の一部を書き換える */
  updateDraft: (part: Partial<Draft>) => void;
  /** 溶媒（と区分）を選んだ状態で、新しく入力を始める */
  startDraft: (part: Partial<Draft>) => void;
  /** 入力中の内容を消す（研究室を変えたとき） */
  clearDraft: () => void;
  /** 記録できたら、研究室だけ残して入力中の内容を消し、結果を完了画面に渡す */
  finishDraft: (result: MovementResult) => void;
  lastResult: MovementResult | null;
};

const DraftContext = createContext<DraftContextValue | null>(null);

const readSession = <T,>(key: string, fallback: T): T => {
  if (typeof window === "undefined") return fallback;
  try { return JSON.parse(sessionStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; }
};

/**
 * 登録・使用の下書きと直前の結果の置き場所（#78）。app/(app)/layout.tsx で全画面を包む。
 * 再読み込みしても消えないように sessionStorage にも書く。
 */
export function DraftProvider({ children }: { children: React.ReactNode }) {
  const { data } = useChemstock();
  const [draft, setDraft] = useState<Draft>(() => ({ ...emptyDraft, ...readSession<Partial<Draft>>(DRAFT_KEY, {}) }));
  const [lastResult, setLastResult] = useState<MovementResult | null>(() => readSession<MovementResult | null>(RESULT_KEY, null));
  const previousIdentity = useRef<string | null>(null);

  useEffect(() => { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }, [draft]);
  useEffect(() => { if (lastResult) sessionStorage.setItem(RESULT_KEY, JSON.stringify(lastResult)); }, [lastResult]);
  // 共有アカウントのため、別のアカウントに切り替わったら実操作者名を引き継がない
  useEffect(() => {
    if (!data) return;
    const identity = `${data.account.id}:${data.account.role}`;
    if (previousIdentity.current && previousIdentity.current !== identity) setDraft((current) => ({ ...current, operator: "" }));
    previousIdentity.current = identity;
  }, [data]);

  const updateDraft = useCallback((part: Partial<Draft>) => setDraft((current) => ({ ...current, ...part })), []);
  const startDraft = useCallback((part: Partial<Draft>) => setDraft({ ...emptyDraft, ...part }), []);
  const clearDraft = useCallback(() => setDraft(emptyDraft), []);
  const finishDraft = useCallback((result: MovementResult) => { setDraft((current) => ({ ...emptyDraft, roomId: current.roomId })); setLastResult(result); }, []);
  const value = useMemo<DraftContextValue>(() => ({ draft, updateDraft, startDraft, clearDraft, finishDraft, lastResult }), [draft, updateDraft, startDraft, clearDraft, finishDraft, lastResult]);
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft() {
  const value = useContext(DraftContext);
  if (!value) throw new Error("DraftProvider is missing");
  return value;
}

export const typeLabel = (type: Draft["type"]) => type === "add" ? "入庫" : type === "use" ? "使用" : "未選択";

/** 下書きの対象の在庫と、記録する量（入庫は正、使用は負） */
export function draftTarget(draft: Draft, scopedStocks: Stock[], settings: AppSettings) {
  const currentStock = scopedStocks.find((stock) => stock.solvent_id === draft.solventId);
  const positiveAmount = movementAmount(draft.amount, draft.unit, settings);
  const signedAmount = (positiveAmount || 0) * (draft.type === "add" ? 1 : draft.type === "use" ? -1 : 0);
  return { currentStock, positiveAmount, signedAmount };
}
