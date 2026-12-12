"use client";

import { useRef, useState } from "react";
import { useChemstock } from "@/components/chemstock-provider";
import type { JsonPayload } from "@/lib/database";

export type InventoryOperation = "movement" | "cancel" | "correct" | "threshold" | "deactivate";

/**
 * 在庫の Command RPC を実行する。保存中は saving が true になり、二重送信を防ぐ。
 * 成功したら onSuccess、失敗したら onError にエラー文を渡す。
 */
export function useCommand() {
  const ctx = useChemstock();
  const sending = useRef(false);
  const [saving, setSaving] = useState(false);
  const execute = async (operation: InventoryOperation, targetId: string, payload: JsonPayload, onSuccess: () => void, failureMessage: string, onError: (text: string) => void) => {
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
  return { saving, execute };
}
