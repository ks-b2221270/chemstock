"use client";

import { useState } from "react";

/**
 * 画面を開いた時刻（ミリ秒）。描画のたびに Date.now() を呼ぶと結果が毎回変わるため、最初の描画の時刻を使う。
 * 「30日以内」「直近の期間」のような日単位の判定に使う（画面を開き直すと更新される）。
 */
export function useNow() {
  const [now] = useState(() => Date.now());
  return now;
}
