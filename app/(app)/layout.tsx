import { AppShell } from "@/components/chemstock/app-shell";

// ログイン後の全画面に共通の外枠（下部タブ・同期の表示・読み込み中・読み込み失敗）。URL は変わらない（ルートグループ）
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
