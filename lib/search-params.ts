/** ページの searchParams から 1 つの値を取り出す（同じ名前が複数あれば最初の値） */
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const firstParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
