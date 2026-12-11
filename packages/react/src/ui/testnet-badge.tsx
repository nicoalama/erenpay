import { FlaskConical } from "lucide-react";
import type { CSSProperties } from "react";

export interface TestnetBadgeProps {
  /** ErenPay environment. The badge renders only on testnet. */
  environment: "testnet" | "prod";
  /** Badge label. Defaults to "Testnet". */
  label?: string;
  /** Optional accent color for text/border (any CSS color). Keeps neutral style by default. */
  color?: string;
  className?: string;
  style?: CSSProperties;
}

/** Neutral testnet indicator. Renders nothing on prod. */
export function TestnetBadge({ environment, label = "Testnet", color, className, style }: TestnetBadgeProps) {
  if (environment === "prod") return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 font-label text-label-sm ${color ? "" : "border-outline-variant bg-transparent text-on-surface-variant"} ${className ?? ""}`}
      style={{ ...(color ? { color, borderColor: color } : {}), ...style }}
      aria-label={label}
      role="status"
    >
      <FlaskConical className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}
