"use client";

import { getWebVariant, type EnabledWebNetwork, type WebEnvironment, type WebNetworkKey } from './networks';

export interface NetworkSelectorProps {
  networks: readonly EnabledWebNetwork[];
  value: WebNetworkKey;
  onChange: (key: WebNetworkKey) => void;
  environment: WebEnvironment;
  /** Show the chain id next to the network name. */
  showChainId?: boolean;
  /** Accent color for the selected option (any CSS color). */
  accentColor?: string;
  /** Text color used on top of the accent color. */
  accentTextColor?: string;
  className?: string;
}

export function NetworkSelector({
  networks,
  value,
  onChange,
  environment,
  showChainId = true,
  accentColor = "#4FDBC8",
  accentTextColor = "#003731",
  className,
}: NetworkSelectorProps) {
  if (networks.length === 0) {
    return <p className="font-body text-body-sm text-on-surface-variant">No networks enabled.</p>;
  }
  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`} role="radiogroup" aria-label="Network">
      {networks.map((n) => {
        const v = getWebVariant(n.key, environment);
        const active = n.key === value;
        return (
          <button
            key={n.key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(n.key)}
            style={active ? { backgroundColor: accentColor, borderColor: accentColor, color: accentTextColor } : undefined}
            className={`rounded-full border px-4 py-2 text-left font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
              active
                ? ""
                : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:brightness-110"
            }`}
          >
            {v.name}
            {showChainId ? (
              <span style={active ? { color: accentTextColor, opacity: 0.8 } : undefined} className={active ? "" : "text-on-surface-variant/70"}>
                {" "}· {v.chainId}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
