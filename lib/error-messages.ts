// 画面に出すエラー文。DB（PostgREST・PostgreSQL）の内部の文言は画面に出さない（#88）

/** 画面にそのまま出してよい文を持つエラー（アプリが自分で書いた文） */
export class UserFacingError extends Error {}

export const GENERIC_SAVE_ERROR = "保存に失敗しました。時間をおいてもう一度お試しください。";
export const GENERIC_LOAD_ERROR = "データを読み込めませんでした。時間をおいてもう一度お試しください。";

type DbError = { message?: string | null; code?: string | null } | null | undefined;

/**
 * RPC のエラーを、画面に出す文にする。RPC が返すエラーコード（error.message）か
 * PostgreSQL のエラーコード（error.code）が対応表にあればその文、なければ null（呼び出し側で汎用の文にする）。
 */
export function knownErrorMessage(error: DbError, messages: Record<string, string>, codes: Record<string, string> = {}): string | null {
  const key = error?.message ?? "";
  if (Object.hasOwn(messages, key)) return messages[key];
  const code = error?.code ?? "";
  if (Object.hasOwn(codes, code)) return codes[code];
  return null;
}

/** データの取得の失敗を、画面に出す文にする。アプリが書いた文（UserFacingError）以外は汎用の文 */
export function loadErrorMessage(cause: unknown): string {
  return cause instanceof UserFacingError ? cause.message : GENERIC_LOAD_ERROR;
}
