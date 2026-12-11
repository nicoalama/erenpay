"use client";

import { CheckCircle2, Circle, CircleDashed, Loader2, XCircle } from "lucide-react";

export type PaymentStatusValue =
  | "idle"
  | "loading"
  | "ready"
  | "pending_signature"
  | "success"
  | "validating"
  | "confirmed"
  | "failed";

export type PaymentStatusVariant = "pill" | "inline" | "steps";

export interface PaymentStatusLabels {
  idle?: string;
  loading?: string;
  ready?: string;
  pending_signature?: string;
  success?: string;
  validating?: string;
  confirmed?: string;
  failed?: string;
}

export interface PaymentStatusProps {
  status: PaymentStatusValue;
  variant?: PaymentStatusVariant;
  /** Override the default user-facing label per status. */
  labels?: PaymentStatusLabels;
  /** Show the short helper text under/next to the label. */
  showDescription?: boolean;
  /** Accent color for active/success states (any CSS color). */
  accentColor?: string;
  /** Color for the failed state (any CSS color). */
  errorColor?: string;
  className?: string;
}

interface StatusMeta {
  label: string;
  description: string;
  tone: "neutral" | "active" | "success" | "error";
}

const DEFAULT_META: Record<PaymentStatusValue, StatusMeta> = {
  idle: { label: "Idle", description: "Ready when you are.", tone: "neutral" },
  loading: { label: "Loading", description: "Setting things up…", tone: "active" },
  ready: { label: "Ready", description: "You can continue with the payment.", tone: "neutral" },
  pending_signature: { label: "Waiting for confirmation", description: "Confirm the payment in your wallet.", tone: "active" },
  success: { label: "Submitted", description: "Payment sent. Waiting for the network to confirm it.", tone: "success" },
  validating: { label: "Confirming on network", description: "Your payment was sent. We’re waiting for the network to confirm it.", tone: "active" },
  confirmed: { label: "Payment confirmed", description: "The payment was confirmed on the network.", tone: "success" },
  failed: { label: "Payment failed", description: "Something went wrong. You can try again.", tone: "error" },
};

const STEP_ORDER: PaymentStatusValue[] = [
  "idle",
  "loading",
  "ready",
  "pending_signature",
  "validating",
  "confirmed",
];

function isActive(status: PaymentStatusValue): boolean {
  return status === "loading" || status === "pending_signature" || status === "validating";
}

function isSuccess(status: PaymentStatusValue): boolean {
  return status === "success" || status === "confirmed";
}

function Icon({ status, color }: { status: PaymentStatusValue; color: string }) {
  if (status === "failed") return <XCircle className="h-4 w-4" style={{ color }} aria-hidden="true" />;
  if (isSuccess(status)) return <CheckCircle2 className="h-4 w-4" style={{ color }} aria-hidden="true" />;
  if (isActive(status)) return <Loader2 className="h-4 w-4 animate-spin" style={{ color }} aria-hidden="true" />;
  return <Circle className="h-4 w-4 text-on-surface-variant/60" aria-hidden="true" />;
}

export function PaymentStatus({
  status,
  variant = "pill",
  labels,
  showDescription = true,
  accentColor = "#4FDBC8",
  errorColor = "#FFB4AB",
  className,
}: PaymentStatusProps) {
  const meta = DEFAULT_META[status];
  const label = labels?.[status] ?? meta.label;
  const description = meta.description;
  const color = meta.tone === "error" ? errorColor : meta.tone === "neutral" ? undefined : accentColor;
  const iconColor = color ?? "currentColor";

  if (variant === "steps") {
    // Map success to the validating/confirmed area for the stepper visualization.
    const effective = status === "success" ? "validating" : status;
    const currentIndex = STEP_ORDER.indexOf(effective);
    return (
      <div className={className} aria-live="polite" aria-atomic="true">
        <ol className="flex flex-col gap-2">
          {STEP_ORDER.map((step, index) => {
            const stepMeta = DEFAULT_META[step];
            const stepLabel = labels?.[step] ?? stepMeta.label;
            const done = status === "failed" ? index < currentIndex : currentIndex > index || status === "confirmed";
            const current = effective === step && status !== "failed";
            const failedHere = status === "failed" && index === Math.max(currentIndex, 0);
            const stepColor = failedHere ? errorColor : done || current ? accentColor : undefined;
            return (
              <li key={step} className="flex items-start gap-3">
                <span className="mt-0.5">
                  {failedHere ? (
                    <XCircle className="h-4 w-4" style={{ color: errorColor }} aria-hidden="true" />
                  ) : done ? (
                    <CheckCircle2 className="h-4 w-4" style={{ color: accentColor }} aria-hidden="true" />
                  ) : current && isActive(step) ? (
                    <Loader2 className="h-4 w-4 animate-spin" style={{ color: accentColor }} aria-hidden="true" />
                  ) : current ? (
                    <Circle className="h-4 w-4" style={{ color: accentColor }} aria-hidden="true" />
                  ) : (
                    <CircleDashed className="h-4 w-4 text-on-surface-variant/40" aria-hidden="true" />
                  )}
                </span>
                <span>
                  <span className={`block font-label text-label-md ${current || done || failedHere ? "text-on-surface" : "text-on-surface-variant/60"}`}>
                    {stepLabel}
                  </span>
                  {current && showDescription ? (
                    <span className="block font-body text-body-sm text-on-surface-variant">{stepMeta.description}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
          {status === "failed" ? (
            <li className="flex items-start gap-3">
              <span className="mt-0.5"><XCircle className="h-4 w-4" style={{ color: errorColor }} aria-hidden="true" /></span>
              <span>
                <span className="block font-label text-label-md text-on-surface">{labels?.failed ?? DEFAULT_META.failed.label}</span>
                {showDescription ? <span className="block font-body text-body-sm text-on-surface-variant">{DEFAULT_META.failed.description}</span> : null}
              </span>
            </li>
          ) : null}
        </ol>
      </div>
    );
  }

  if (variant === "inline") {
    return (
      <div className={`flex items-start gap-3 ${className ?? ""}`} role="status" aria-live="polite" aria-atomic="true">
        <span className="mt-0.5"><Icon status={status} color={iconColor} /></span>
        <div>
          <p className="font-label text-label-lg text-on-surface">{label}</p>
          {showDescription ? <p className="font-body text-body-sm text-on-surface-variant">{description}</p> : null}
        </div>
      </div>
    );
  }

  // pill
  return (
    <div className={`inline-flex flex-col gap-1 ${className ?? ""}`} aria-live="polite" aria-atomic="true">
      <span
        className="inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 font-label text-label-md"
        style={{
          borderColor: color ? `${color}66` : "var(--tw-border-opacity, 1)",
          color: color ?? undefined,
          backgroundColor: color ? `${color}14` : undefined,
        }}
        role="status"
      >
        <Icon status={status} color={iconColor} />
        <span className={color ? "" : "text-on-surface-variant"}>{label}</span>
      </span>
      {showDescription ? <p className="font-body text-body-sm text-on-surface-variant">{description}</p> : null}
    </div>
  );
}

export const PAYMENT_STATUS_VALUES: PaymentStatusValue[] = [
  "idle",
  "loading",
  "ready",
  "pending_signature",
  "success",
  "validating",
  "confirmed",
  "failed",
];
