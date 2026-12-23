import { CircleCheck, CircleMinus, CircleX, LoaderCircle } from "lucide-react";
import type { RunStatus } from "../../domain/hosting";

const icons = {
  success: [CircleCheck, "text-ok", "Correcto"],
  failure: [CircleX, "text-bad", "Con errores"],
  running: [LoaderCircle, "text-warn animate-spin", "En curso"],
  neutral: [CircleMinus, "text-muted", "Cancelado u omitido"],
} as const;

export function StatusIcon({ status }: { status: RunStatus }) {
  const [Icon, color, label] = icons[status];
  return <Icon size={14} className={`shrink-0 ${color}`} role="img" aria-label={label} />;
}
