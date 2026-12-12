import { InventoryHistoryScreen } from "@/components/screens/inventory-history-screen";
import { firstParam, type SearchParams } from "@/lib/search-params";

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  return <InventoryHistoryScreen solvent={firstParam(query.solvent)} from={firstParam(query.from)} stock={firstParam(query.stock)} />;
}
