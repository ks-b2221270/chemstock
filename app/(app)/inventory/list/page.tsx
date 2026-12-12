import { redirect } from "next/navigation";

// 在庫一覧は /inventory に一本化した（#76）
export default function Page() {
  redirect("/inventory");
}
