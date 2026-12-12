import { AppShell } from "@/components/chemstock/app-shell";
import { DraftProvider } from "@/components/chemstock/draft-context";

// ログイン後の全画面に共通の外枠（下部タブ・同期の表示・読み込み中・読み込み失敗）。URL は変わらない（ルートグループ）
// 登録・使用の下書きは DraftProvider が画面をまたいで持つ（#78）
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell><DraftProvider>{children}</DraftProvider></AppShell>;
}
