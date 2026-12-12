"use client";

import { AlertTriangle, BarChart3, Bell, FlaskConical, SlidersHorizontal } from "lucide-react";
import { LinkRow, ScreenHeader } from "@/components/chemstock/screen-parts";
import { useScope } from "@/components/chemstock/use-scope";

/** 管理者画面（/manage/admin）。管理者向けの各画面への入口 */
export function AdminMenuScreen() {
  const { unreadCount } = useScope();
  return <><ScreenHeader title="管理者画面" back="/manage" /><LinkRow title="通知一覧" href="/manage/admin/notifications" icon={<Bell size={21} />} badge={unreadCount} /><LinkRow title="指定数量モニター" href="/manage/admin/designated-quantity" icon={<AlertTriangle size={21} />} /><LinkRow title="利用履歴分析" href="/manage/admin/analysis" icon={<BarChart3 size={21} />} /><LinkRow title="溶媒マスタ管理" href="/manage/admin/master" icon={<FlaskConical size={21} />} /><LinkRow title="各種設定" href="/manage/admin/settings" icon={<SlidersHorizontal size={21} />} /></>;
}
