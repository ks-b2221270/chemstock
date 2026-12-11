"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronRight, Home } from "lucide-react";

// 戻るリンクに書く行き先の画面名
export const BACK_LABELS: Record<string, string> = { "/protected": "ホーム", "/inventory": "在庫一覧", "/inventory/list": "在庫一覧", "/inventory/adjust": "登録・使用", "/inventory/history": "入出庫履歴", "/inventory/action/add": "数量入力", "/graph": "残量推移", "/manage": "管理", "/manage/admin": "管理者画面", "/manage/types": "研究室で使う溶媒" };

const backLabel = (target: string) => target.startsWith("/inventory/detail/") ? "詳細情報" : BACK_LABELS[target.split("?")[0]] || "前の画面";

/** 画面見出し。ホーム以外ではホームへのリンク、back を渡すと「〇〇に戻る」を出す */
export function ScreenHeader({ title, back, action }: { title: string; back?: string; action?: React.ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/protected" || pathname === "/home";
  return <>
    <header className="cs-header"><div className="cs-header-row"><h1>{title}</h1><div className="cs-header-actions">{action}{!isHome && <Link href={"/protected"} aria-label="ホームへ"><Home size={21} /></Link>}</div></div></header>
    {back && <Link className="cs-back" href={back}><ArrowLeft size={16} />{backLabel(back)}に戻る</Link>}
  </>;
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`cs-card ${className}`}>{children}</div>;
}

export function ActionButton({ label, onClick, secondary = false, disabled = false, danger = false }: { label: string; onClick: () => void; secondary?: boolean; disabled?: boolean; danger?: boolean }) {
  return <button type="button" className={`cs-button ${secondary ? "cs-secondary" : ""} ${danger ? "cs-danger" : ""}`} onClick={onClick} disabled={disabled}>{label}</button>;
}

/** 別の画面へ移る行。badge は未確認の件数 */
export function LinkRow({ title, href, icon, sub, badge }: { title: string; href: string; icon: React.ReactNode; sub?: string; badge?: number }) {
  return <Link className="cs-link-row" href={href}><span className="cs-row-icon">{icon}</span><span className="cs-row-body"><strong>{title}</strong>{sub && <small>{sub}</small>}</span>{badge ? <span className="cs-badge" aria-label={`未確認${badge}件`}>{badge}</span> : null}<ChevronRight size={18} /></Link>;
}
