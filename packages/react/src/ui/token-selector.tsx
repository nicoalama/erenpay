"use client";

export interface TokenOption {
  /** Token symbol shown to the user, e.g. "USDC". */
  symbol: string;
  /** Decimals for human<->base unit conversion. */
  decimals: number;
  /** Token contract/mint address when applicable. */
  address?: string;
  /** Optional human label; defaults to symbol. */
  label?: string;
}

export interface TokenSelectorProps {
  options: readonly TokenOption[];
  value: string;
  onChange: (symbol: string) => void;
  /** Current network label (display only, for context). */
  networkLabel?: string;
  /** Accent color for the selected option (any CSS color). */
  accentColor?: string;
  /** Text color used on top of the accent color. */
  accentTextColor?: string;
  /** Show decimals under the symbol. */
  showDecimals?: boolean;
  className?: string;
}

export function TokenSelector({
  options,
  value,
  onChange,
  networkLabel,
  accentColor = "#4FDBC8",
  accentTextColor = "#003731",
  showDecimals = true,
  className,
}: TokenSelectorProps) {
  if (options.length === 0) {
    return (
      <p className="font-body text-body-sm text-on-surface-variant">
        No tokens available{networkLabel ? ` for ${networkLabel}` : ""}.
      </p>
    );
  }

  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`} role="radiogroup" aria-label="Token">
      {options.map((token) => {
        const active = token.symbol === value;
        return (
          <button
            key={token.symbol}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(token.symbol)}
            style={active ? { backgroundColor: accentColor, borderColor: accentColor, color: accentTextColor } : undefined}
            className={`flex items-center justify-between gap-4 rounded-full border px-4 py-2 text-left font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
              active
                ? ""
                : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:brightness-110"
            }`}
          >
            <span className="flex items-center gap-2">
              <span className="font-label text-label-lg">{token.label ?? token.symbol}</span>
              {showDecimals ? (
                <span style={active ? { color: accentTextColor, opacity: 0.8 } : undefined} className={active ? "" : "text-on-surface-variant/70"}>
                  {token.decimals} decimals
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
