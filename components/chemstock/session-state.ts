// 画面をまたいで引き継ぐ値（sessionStorage）。画面ごとのファイルに分けた後も、同じキーで受け渡す（#77）
// 登録・使用の下書きは components/chemstock/draft-context.tsx（DraftProvider）が持ち、このキーで sessionStorage にも書く（#78）

export type Draft = { roomId: string; solventId: string; amount: string; unit: string; type: "" | "add" | "use"; operator: string; purpose: string; occurredAt: string };
export const emptyDraft: Draft = { roomId: "", solventId: "", amount: "", unit: "L", type: "", operator: "", purpose: "", occurredAt: "" };

/** 登録・使用の入力中の内容 */
export const DRAFT_KEY = "chemstock-adjust-draft";
/** 残量推移グラフで選んでいる溶媒 */
export const GRAPH_SOLVENT_KEY = "chemstock-graph-solvent";
/** 在庫一覧の絞り込みの文字列 */
export const SEARCH_QUERY_KEY = "chemstock-search-query";

