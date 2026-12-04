import type {
  ZeniChargeStatus,
  ZeniVerificationReason,
  ZeniVerificationStatus,
} from "zenipay";

export type PlaygroundPhase = "idle" | "checking" | "signing" | "success" | "error";

const PHASE_BY_STATUS: Readonly<Record<ZeniChargeStatus, PlaygroundPhase>> = {
  IDLE: "idle",
  LOADING: "checking",
  READY: "checking",
  PENDING_SIGNATURE: "signing",
  SUCCESS: "success",
  FAILED: "error",
};

export function toPlaygroundPhase(status: ZeniChargeStatus): PlaygroundPhase {
  return PHASE_BY_STATUS[status];
}

const STATUS_LABEL: Readonly<Record<ZeniVerificationStatus, string>> = {
  VALID: "Pago válido",
  PENDING: "Pago pendiente",
  FAILED: "Pago fallido",
  INVALID: "Pago inválido",
  DUPLICATE_REF: "Pago duplicado",
};

const REASON_LABEL: Readonly<Record<ZeniVerificationReason, string>> = {
  CONFIRMED: "confirmado en la cadena",
  PENDING_NOT_FOUND: "la transacción todavía no aparece",
  PENDING_NOT_MINED: "la transacción no tiene recibo",
  PENDING_CONFIRMATIONS: "faltan confirmaciones",
  REVERTED: "la transacción revirtió",
  INVALID_NETWORK: "la red no coincide",
  INVALID_AMOUNT: "el monto no coincide",
  INVALID_RECIPIENT: "el destinatario no coincide",
  INVALID_SENDER: "el remitente no coincide",
  INVALID_TOKEN: "el token o el calldata no coinciden",
  STALE_TRANSACTION: "la transacción es demasiado antigua",
  REFERENCE_REUSED: "el referenceId ya se usó con otros datos",
  TRANSACTION_REUSED: "el hash ya se usó con otro pedido",
};

export function describeVerification(
  status: ZeniVerificationStatus,
  reason: ZeniVerificationReason,
): string {
  return `${STATUS_LABEL[status]} · ${REASON_LABEL[reason]}`;
}
