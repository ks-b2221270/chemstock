"use client";

import { Card, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";

/** 管理者画面（/manage/admin 以下）は管理者だけに出す。研究室ユーザーには権限がないことを伝える */
export function AdminOnly({ children }: { children: React.ReactNode }) {
  const { canAdmin } = useScope();
  if (!canAdmin) return <><ScreenHeader title="管理者画面" back="/manage" /><Card>この画面を表示する権限がありません。</Card></>;
  return <>{children}</>;
}
