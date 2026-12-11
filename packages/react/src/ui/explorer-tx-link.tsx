import { ArrowUpRight } from "lucide-react";
import {
  webExplorerTxUrl,
  webNonEvmExplorerTxUrl,
  type WebEnvironment,
  type WebNetworkKey,
  type WebNonEvmKey,
} from './networks';

export type ExplorerNetworkKey = WebNetworkKey | WebNonEvmKey;

export interface ExplorerTxLinkProps {
  /** Transaction hash / signature. When missing, renders nothing by default. */
  hash?: string;
  /** Network the transaction belongs to. */
  network: ExplorerNetworkKey;
  environment: WebEnvironment;
  /** Link text. Defaults to the truncated hash. */
  label?: string;
  /** Truncate the displayed hash. Defaults to true. */
  truncate?: boolean;
  /** Render a disabled placeholder instead of nothing when hash is missing. */
  showPlaceholderWhenEmpty?: boolean;
  /** Text for the empty placeholder. */
  emptyLabel?: string;
  /** Optional accent color for the link (any CSS color). */
  color?: string;
  className?: string;
}

function isNonEvm(network: ExplorerNetworkKey): network is WebNonEvmKey {
  return network === "solana" || network === "tron" || network === "bitcoin" || network === "lightning";
}

export function explorerTxUrl(network: ExplorerNetworkKey, environment: WebEnvironment, hash: string): string {
  return isNonEvm(network)
    ? webNonEvmExplorerTxUrl(network, environment, hash)
    : webExplorerTxUrl(network, environment, hash);
}

export function truncateHash(hash: string, chars = 6): string {
  if (hash.length <= chars * 2 + 2) return hash;
  return `${hash.slice(0, chars + 2)}…${hash.slice(-chars)}`;
}

export function ExplorerTxLink({
  hash,
  network,
  environment,
  label,
  truncate = true,
  showPlaceholderWhenEmpty = false,
  emptyLabel = "No transaction yet",
  color,
  className,
}: ExplorerTxLinkProps) {
  if (!hash) {
    if (!showPlaceholderWhenEmpty) return null;
    return <span className={`font-body text-body-sm text-on-surface-variant/60 ${className ?? ""}`}>{emptyLabel}</span>;
  }

  const href = explorerTxUrl(network, environment, hash);
  const text = label ?? (truncate ? truncateHash(hash) : hash);

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1 font-code text-code-sm transition-colors hover:underline ${color ? "" : "text-primary"} ${className ?? ""}`}
      style={color ? { color } : undefined}
      title={hash}
    >
      <span>{text}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}
