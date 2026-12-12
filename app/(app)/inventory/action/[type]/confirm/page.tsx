import { MovementConfirmScreen } from "@/components/screens/movement-confirm-screen";
import { firstParam, type SearchParams } from "@/lib/search-params";

export default async function Page({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: SearchParams }) {
  const [{ type }, query] = await Promise.all([params, searchParams]);
  return <MovementConfirmScreen type={type} from={firstParam(query.from)} />;
}
