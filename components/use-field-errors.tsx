"use client";

import { useCallback, useId, useState, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";

/** 欄のキー → エラー文。問題のない欄は undefined。キーの順番は画面上の並び順にする（最初の誤りにフォーカスするため）。 */
export type FieldErrors = Record<string, string | undefined>;

/**
 * 入力欄ごとのエラー表示。
 * - 送信を一度試すまではエラーを出さない
 * - 送信を試した後は、毎回の描画で検証し直した結果を出すので、欄を正しく直すとその欄のエラーが消える
 * - 送信時に誤りがあれば、最初の誤りの欄にフォーカスを移す（閉じた details の中なら開く）
 * フックは早期 return より前で呼び、検証結果は描画のたびに bind で渡す。
 */
export function useFieldErrors() {
  const [attempted, setAttempted] = useState(false);
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const reset = useCallback(() => setAttempted(false), []);
  const bind = (current: FieldErrors) => {
    const id = (key: string) => `cs-${base}-${key}`;
    const message = (key: string) => (attempted ? current[key] : undefined);
    return {
      /** 誤りがなければ true。誤りがあればエラーを表示し、最初の誤りの欄にフォーカスして false。 */
      check: () => {
        const first = Object.keys(current).find((key) => current[key]);
        if (!first) return true;
        setAttempted(true);
        requestAnimationFrame(() => {
          const element = document.getElementById(id(first));
          element?.closest("details")?.setAttribute("open", "");
          element?.focus();
        });
        return false;
      },
      has: (key: string) => Boolean(message(key)),
      /** 入力欄に付ける id / aria-invalid / aria-describedby */
      field: (key: string) => ({
        id: id(key),
        "aria-invalid": message(key) ? (true as const) : undefined,
        "aria-describedby": message(key) ? `${id(key)}-error` : undefined,
      }),
      /** 欄のすぐ下に置くエラー文 */
      error: (key: string): ReactNode => {
        const text = message(key);
        return text ? <span className="cs-field-error" id={`${id(key)}-error`}><AlertCircle size={14} aria-hidden="true" />{text}</span> : null;
      },
    };
  };
  return { reset, bind };
}
