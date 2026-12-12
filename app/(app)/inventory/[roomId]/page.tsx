import { redirect } from "next/navigation";

// 旧仕様の研究室別の在庫一覧。本線からのリンクはなく、在庫一覧（全体管理者は研究室を選べる）にまとめた（#76）
export default function Page() {
  redirect("/inventory");
}
