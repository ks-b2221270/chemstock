// 管理系の入力欄で共通に使う入力チェック（エラー文を返す。問題なければ undefined）

/** 指定数量（L）。小数第2位まで */
export const DQ_PATTERN = /^(?:\d+)(?:\.\d{1,2})?$/;

export const operatorError = (value: string) => !value.trim() ? "実操作者名を入力してください。" : undefined;
export const reasonError = (value: string, label = "理由") => !value.trim() ? `${label}を入力してください。` : undefined;
export const dqError = (value: string) => !DQ_PATTERN.test(value) || Number(value) <= 0 || Number(value) >= 100000000 ? "指定数量は0より大きく、小数第2位までの数値で入力してください。" : undefined;
