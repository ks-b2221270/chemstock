import { AdminOnly } from "@/components/chemstock/admin-only";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminOnly>{children}</AdminOnly>;
}
