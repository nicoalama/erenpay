import { describe, expect, it } from "vitest";
import type { ZeniChargeStatus, ZeniVerificationReason, ZeniVerificationStatus } from "zenipay";
import { describeVerification, toPlaygroundPhase } from "../playgroundState";

const CHARGE_STATUSES: readonly ZeniChargeStatus[] = [
  "IDLE",
  "LOADING",
  "READY",
  "PENDING_SIGNATURE",
  "SUCCESS",
  "FAILED",
];

const VERIFICATION_STATUSES: readonly ZeniVerificationStatus[] = [
  "VALID",
  "PENDING",
  "FAILED",
  "INVALID",
  "DUPLICATE_REF",
];

const VERIFICATION_REASONS: readonly ZeniVerificationReason[] = [
  "CONFIRMED",
  "PENDING_NOT_FOUND",
  "PENDING_NOT_MINED",
  "PENDING_CONFIRMATIONS",
  "REVERTED",
  "INVALID_NETWORK",
  "INVALID_AMOUNT",
  "INVALID_RECIPIENT",
  "INVALID_SENDER",
  "INVALID_TOKEN",
  "STALE_TRANSACTION",
  "REFERENCE_REUSED",
  "TRANSACTION_REUSED",
];

describe("playgroundState", () => {
  it("mapea todos los estados de cobro del SDK", () => {
    expect(toPlaygroundPhase("IDLE")).toBe("idle");
    expect(toPlaygroundPhase("LOADING")).toBe("checking");
    expect(toPlaygroundPhase("READY")).toBe("checking");
    expect(toPlaygroundPhase("PENDING_SIGNATURE")).toBe("signing");
    expect(toPlaygroundPhase("SUCCESS")).toBe("success");
    expect(toPlaygroundPhase("FAILED")).toBe("error");

    for (const status of CHARGE_STATUSES) {
      expect(toPlaygroundPhase(status)).toBeTruthy();
    }
  });

  it("describe todos los estados y razones de verificación", () => {
    for (const status of VERIFICATION_STATUSES) {
      for (const reason of VERIFICATION_REASONS) {
        const text = describeVerification(status, reason);
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toContain("undefined");
      }
    }
  });
});
