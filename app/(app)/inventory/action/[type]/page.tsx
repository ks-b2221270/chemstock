import { MovementInputScreen } from "@/components/screens/movement-input-screen";
import { firstParam, type SearchParams } from "@/lib/search-params";

export default async function Page({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: SearchParams }) {
  const [{ type }, query] = await Promise.all([params, searchParams]);
  return <MovementInputScreen type={type} from={firstParam(query.from)} />;
}
