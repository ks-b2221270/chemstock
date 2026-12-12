import { InventoryDetailScreen } from "@/components/screens/inventory-detail-screen";
import { firstParam, type SearchParams } from "@/lib/search-params";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <InventoryDetailScreen id={decodeURIComponent(id)} from={firstParam(query.from)} />;
}
