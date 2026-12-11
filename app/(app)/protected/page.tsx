import { redirect } from "next/navigation";

// 旧ホームの URL（テンプレートの名前）。ホームは /home に一本化した（#76）
export default function Page() {
  redirect("/home");
}
