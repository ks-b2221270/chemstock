import { redirect } from "next/navigation";

// 予測は /graph の要点（下限到達の見込み）に表示するため、このパスは /graph にまとめた（#21）。
export default function Page() {
  redirect("/graph");
}
