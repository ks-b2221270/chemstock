import { LogEditScreen } from "@/components/screens/log-edit-screen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LogEditScreen id={decodeURIComponent(id)} />;
}
