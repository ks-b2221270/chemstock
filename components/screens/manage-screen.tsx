"use client";

import { FlaskConical, LogOut, Shield } from "lucide-react";
import { signOutAction } from "@/app/actions";
import { LinkRow, ScreenHeader } from "@/components/chemstock/screen-parts";
import { DRAFT_KEY } from "@/components/chemstock/session-state";
import { useScope } from "@/components/chemstock/use-scope";
import type { Role } from "@/lib/chemstock-ui";

const roleLabel: Record<Role, string> = { lab: "研究室", solvent_room_admin: "溶媒庫管理", global_admin: "全体管理者" };

/** 管理（/manage）。ログイン中のアカウントと、溶媒・管理者画面への入口 */
export function ManageScreen() {
  const { data, canAdmin, unreadCount } = useScope();
  const ownRoom = data.rooms.find((item) => item.id === data.account.room_id)?.name;
  return <><ScreenHeader title="管理" />
    <section className="cs-card cs-account" aria-labelledby="cs-account-title"><h2 id="cs-account-title" className="cs-account-title">ログイン中のアカウント</h2><p className="cs-account-name">{data.account.login_id}</p><p className="cs-account-role">権限：{roleLabel[data.account.role]}{ownRoom ? `（${ownRoom}）` : ""}</p><form action={signOutAction} onSubmit={() => sessionStorage.removeItem(DRAFT_KEY)}><button className="cs-button cs-secondary cs-logout"><LogOut size={18} aria-hidden="true" />ログアウト</button></form></section>
    <LinkRow title="研究室で使う溶媒" href="/manage/types" icon={<FlaskConical size={21} />} sub="溶媒の追加・利用停止" />{canAdmin && <LinkRow title="管理者画面" href="/manage/admin" icon={<Shield size={21} />} badge={unreadCount} />}</>;
}
