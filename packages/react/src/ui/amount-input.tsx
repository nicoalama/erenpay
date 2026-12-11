"use client";

import { useId } from "react";

export interface AmountInputProps {
  /** Human-readable decimal string (e.g. "10.50"). Never a float. */
  value: string;
  onChange: (value: string) => void;
  /** Max fraction digits allowed (e.g. 6 for USDC). */
  decimals?: number;
  /** Minimum accepted value (human units). Defaults to 0 (zero not allowed when > 0 required; see allowZero). */
  min?: string;
  /** Allow exactly zero. Defaults to false. */
  allowZero?: boolean;
  /** Currency/token label shown as suffix (e.g. "USDC"). */
  currency?: string;
  /** Visible label. */
  label?: string;
  /** Placeholder. */
  placeholder?: string;
  disabled?: boolean;
  /** Read-only for fixed totals. */
  readOnly?: boolean;
  /** Optional external error message (overrides internal validation message when set). */
  error?: string;
  /** Accent color for focus/border (any CSS color). */
  accentColor?: string;
  className?: string;
  id?: string;
  name?: string;
}

export function normalizeAmountInput(raw: string): string {
  // Keep only digits and a single decimal separator (dot). No floats.
  let out = "";
  let hasDot = false;
  for (const ch of raw.replace(/,/g, ".")) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if (ch === "." && !hasDot) {
      hasDot = true;
      out += out.length === 0 ? "0." : ".";
    }
  }
  return out;
}

export function validateAmount(
  value: string,
  decimals: number,
  min: string,
  allowZero: boolean,
): string | null {
  const v = value.trim();
  if (v === "" || v === ".") return "Amount is required.";
  if (!/^\d+(\.\d+)?$/.test(v)) return "Enter a valid amount.";
  const [intPartRaw, fracPart = ""] = v.split(".");
  const intPart = intPartRaw ?? "0";
  if (fracPart.length > decimals) return `Use at most ${decimals} decimal${decimals === 1 ? "" : "s"}.`;
  // Compare as decimal strings (no float) to avoid precision loss.
  const isZero = /^0+$/.test(intPart) && /^0*$/.test(fracPart);
  if (isZero && !allowZero) return "Amount must be greater than zero.";
  // min comparison (simple decimal compare)
  const minNorm = min.trim() === "" ? "0" : min.trim();
  if (compareDecimal(v, minNorm) < 0) return `Amount must be at least ${minNorm}.`;
  // reject negative (shouldn't happen after normalize, but safe)
  if (v.startsWith("-")) return "Amount cannot be negative.";
  return null;
}

function compareDecimal(a: string, b: string): number {
  const [aiRaw, af = ""] = a.split(".");
  const [biRaw, bf = ""] = b.split(".");
  const ai = aiRaw ?? "0";
  const bi = biRaw ?? "0";
  const aiN = ai.replace(/^0+(?=\d)/, "") || "0";
  const biN = bi.replace(/^0+(?=\d)/, "") || "0";
  if (aiN.length !== biN.length) return aiN.length > biN.length ? 1 : -1;
  if (aiN !== biN) return aiN > biN ? 1 : -1;
  const len = Math.max(af.length, bf.length);
  const afP = af.padEnd(len, "0");
  const bfP = bf.padEnd(len, "0");
  if (afP === bfP) return 0;
  return afP > bfP ? 1 : -1;
}

export function AmountInput({
  value,
  onChange,
  decimals = 6,
  min = "0",
  allowZero = false,
  currency,
  label = "Amount",
  placeholder,
  disabled = false,
  readOnly = false,
  error,
  accentColor = "#4FDBC8",
  className,
  id,
  name,
}: AmountInputProps) {
  const autoId = useId();
  const inputId = id ?? `amount-${autoId}`;
  const errorId = `${inputId}-error`;
  const internalError = validateAmount(value, decimals, min, allowZero);
  // show internal error only when there's some input or external error is passed
  const showError = error ?? (value.trim() !== "" ? internalError : null);
  const describedBy = showError ? errorId : undefined;

  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={inputId} className="font-label text-label-sm text-on-surface-variant">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          name={name}
          inputMode="decimal"
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder ?? (decimals > 0 ? `0.${"0".repeat(Math.min(decimals, 2))}` : "0")}
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={showError ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(normalizeAmountInput(e.target.value))}
          style={{ ["--amount-accent" as string]: accentColor }}
          className={`w-full rounded-md border bg-surface-container-lowest px-3 py-2.5 font-body text-body-md text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/40 disabled:cursor-not-allowed disabled:opacity-60 read-only:cursor-default read-only:bg-surface-container-low ${
            showError ? "border-error" : "border-outline-variant focus:border-[var(--amount-accent)]"
          } ${currency ? "pr-16" : ""}`}
        />
        {currency ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-label text-label-md text-on-surface-variant">
            {currency}
          </span>
        ) : null}
      </div>
      <div className="min-h-[1.25rem]" aria-live="polite">
        {showError ? (
          <p id={errorId} role="alert" className="font-body text-body-sm text-error">
            {showError}
          </p>
        ) : value.trim() !== "" && !internalError ? (
          <p className="font-body text-body-sm text-on-surface-variant/70">Valid amount.</p>
        ) : (
          <p className="font-body text-body-sm text-on-surface-variant/60">Up to {decimals} decimals.</p>
        )}
      </div>
    </div>
  );
}
