import { AlertTriangle, CircleCheck, OctagonAlert } from "lucide-react";
import type { DqState } from "@/lib/chemstock-ui";

/** 指定数量の状態のアイコン。色だけで伝えないよう、状態ごとに形を変える */
export const DqIcon = ({ state, size = 18 }: { state: DqState; size?: number }) => state === "exceeded" ? <OctagonAlert size={size} aria-hidden="true" /> : state === "warning" ? <AlertTriangle size={size} aria-hidden="true" /> : <CircleCheck size={size} aria-hidden="true" />;
