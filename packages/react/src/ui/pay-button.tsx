"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";

export type PayButtonStatus = "idle" | "loading" | "pending_signature" | "success" | "failed";

export interface PayResult {
  hash?: string;
  referenceId?: string;
}

export interface PayButtonProps {
  amount: string;
  currency: string;
  /** Network key/label (display + passed to onPay). */
  network: string;
  /** Unique id for this payment attempt (idempotency key). */
  referenceId: string;
  /** Runs the actual charge. Host should call `eren.charge()` (or an adapter) here. */
  onPay: (ctx: {
    referenceId: string;
    signal: AbortSignal;
    onStatus: (status: PayButtonStatus) => void;
  }) => Promise<PayResult | void>;
  onSuccess?: (result: PayResult | void) => void;
  onError?: (error: Error) => void;
  disabled?: boolean;
  /** Button label when idle. Defaults to "Pay <amount> <currency>". */
  label?: string;
  labels?: Partial<Record<PayButtonStatus, string>>;
  /** Show a small status line under the button. */
  showStatus?: boolean;
  accentColor?: string;
  accentTextColor?: string;
  className?: string;
}

const DEFAULT_LABELS: Record<PayButtonStatus, string> = {
  idle: "Pay",
  loading: "Preparing…",
  pending_signature: "Confirm in your wallet…",
  success: "Payment sent",
  failed: "Try again",
};

export function PayButton({
  amount,
  currency,
  network,
  referenceId,
  onPay,
  onSuccess,
  onError,
  disabled = false,
  label,
  labels,
  showStatus = true,
  accentColor = "#4FDBC8",
  accentTextColor = "#003731",
  className,
}: PayButtonProps) {
  const [status, setStatus] = useState<PayButtonStatus>("idle");
  const inFlightRef = useRef(false);
  const lastRefRef = useRef<string | null>(null);

  const busy = status === "loading" || status === "pending_signature";
  const labelText =
    status === "idle"
      ? (label ?? `Pay ${amount} ${currency}`)
      : (labels?.[status] ?? DEFAULT_LABELS[status]);

  async function handleClick() {
    // Prevent double click / double charge for the same in-flight attempt.
    if (inFlightRef.current || disabled) return;
    // If this referenceId already completed successfully, don't re-fire.
    if (lastRefRef.current === referenceId && status === "success") return;

    inFlightRef.current = true;
    const controller = new AbortController();
    setStatus("loading");
    try {
      const result = await onPay({
        referenceId,
        signal: controller.signal,
        onStatus: (s) => setStatus(s),
      });
      lastRefRef.current = referenceId;
      setStatus("success");
      onSuccess?.(result);
    } catch (e) {
      const err = e instanceof Error ? e : new Error("Payment failed");
      setStatus("failed");
      onError?.(err);
    } finally {
      inFlightRef.current = false;
    }
  }

  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={disabled || busy}
        aria-busy={busy}
        style={{ backgroundColor: accentColor, color: accentTextColor }}
        className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-label text-label-lg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        <span>{labelText}</span>
      </button>
      {showStatus ? (
        <p className="min-h-[1.25rem] font-body text-body-sm text-on-surface-variant" aria-live="polite">
          {status === "idle"
            ? `${amount} ${currency} on ${network}`
            : status === "failed"
              ? "The payment did not complete. You can try again."
              : status === "success"
                ? "Payment submitted. Reference: " + referenceId
                : labels?.[status] ?? DEFAULT_LABELS[status]}
        </p>
      ) : null}
    </div>
  );
}
