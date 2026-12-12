"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, Plus, Search, Settings } from "lucide-react";
import { useChemstock } from "@/components/chemstock-provider";
import { ActionButton, BACK_LABELS, Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { ADMIN_ROLES } from "@/lib/chemstock-ui";
import "@/app/chemstock.css";

// 下部タブは 5 項目で固定（CLAUDE.md の UI/UX ルール）
const NAV = [
  { path: "/home", title: "ホーム", icon: Home },
  { path: "/inventory/adjust", title: "登録・使用", icon: Plus },
  { path: "/inventory", title: "在庫", icon: Search },
  { path: "/graph", title: "グラフ", icon: BarChart3 },
  { path: "/manage", title: "管理", icon: Settings },
];

/** 読み込み中に出す見出し。読み込み後の画面の見出しと同じにする（#49） */
const PENDING_TITLES: Record<string, string> = { "/manage/admin/notifications": "通知一覧", "/manage/admin/designated-quantity": "指定数量モニター", "/manage/admin/analysis": "利用履歴分析", "/manage/admin/settings": "各種設定", "/manage/admin/master": "溶媒マスタ管理", "/manage/types/new": "溶媒を追加", "/inventory/action/add": "数量入力" };

/** 下部タブで選択中にする項目。登録・使用の流れと履歴は「登録・使用」に含める */
function activeTab(path: string) {
  if (path === "/inventory/adjust" || path.startsWith("/inventory/action") || path.startsWith("/inventory/history") || path === "/inventory/complete") return "/inventory/adjust";
  if (path.startsWith("/inventory")) return "/inventory";
  if (path.startsWith("/graph")) return "/graph";
  if (path.startsWith("/manage")) return "/manage";
  return "/home";
}

function TabBar({ path, badge = 0 }: { path: string; badge?: number }) {
  const active = activeTab(path);
  return <nav className="cs-tabbar" aria-label="メインメニュー">{NAV.map(({ path: target, title, icon: Icon }) => <Link key={target} href={target} className={active === target ? "active" : ""} aria-current={active === target ? "page" : undefined}><Icon size={21} strokeWidth={active === target ? 2.5 : 1.8} /><span>{title}</span>{target === "/manage" && badge > 0 && <span className="cs-badge cs-nav-badge" aria-label={`未確認${badge}件`}>{badge}</span>}</Link>)}</nav>;
}

/**
 * ログイン後の全画面に共通の外枠（#76）。下部タブ・同期の表示・取得エラーの帯と、
 * 最初の読み込み中・読み込み失敗の画面を出す。下部タブはこれらの状態でも出す（#49）。
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const ctx = useChemstock();
  const { data } = ctx;
  const frame = (content: React.ReactNode, badge = 0) => <div className="cs-viewport"><div className="cs-screen"><main className="cs-content">{content}</main><TabBar path={path} badge={badge} /></div></div>;
  const pendingTitle = path.startsWith("/inventory/detail/") ? "詳細情報" : PENDING_TITLES[path] || BACK_LABELS[path] || NAV.find((item) => item.path === activeTab(path))?.title || "ChemStock";

  if (ctx.loading) return frame(<><ScreenHeader title={pendingTitle} /><Card><p className="cs-loading-text" role="status">読み込み中…</p></Card></>);
  if (!data) return frame(<><ScreenHeader title={pendingTitle} /><Card><p role="alert">{ctx.error || "データを読み込めませんでした。"}</p><ActionButton label="再読み込み" onClick={ctx.refresh} /></Card></>);

  const unreadCount = ADMIN_ROLES.includes(data.account.role) ? data.adminOverview?.unreadNotificationCount || 0 : 0;
  return frame(<>
    {ctx.error && <div className="cs-message" role="alert">最新情報を取得できませんでした：{ctx.error} <ActionButton label="再読み込み" onClick={ctx.refresh} secondary /></div>}
    {ctx.lastSyncedAt && <div className="cs-sync">最終更新 {new Date(ctx.lastSyncedAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })} <button onClick={ctx.refresh}>更新</button></div>}
    {children}
  </>, unreadCount);
}
