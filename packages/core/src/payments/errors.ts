export type ZeniErrorType =
  | "CONFIG"
  | "VALIDATION"
  | "CHAIN"
  | "BALANCE"
  | "WALLET"
  | "USER_REJECTION"
  | "NETWORK"
  | "GAS"
  | "IDEMPOTENCY"
  | "UNKNOWN";

export type ZeniErrorCode =
  | "ZENI-001_RETRY_REQUIRED"
  | "ZENI-002_USER_REJECTED"
  | "ZENI-003_INSUFFICIENT_FUNDS"
  | "ZENI-004_CHAIN_MISMATCH"
  | "ZENI-005_INVALID_CONFIG"
  | "ZENI-006_DUPLICATE_REF"
  | "ZENI-007_INVALID_AMOUNT"
  | "ZENI-008_MISSING_TOKEN"
  | "ZENI-009_TX_FAILED"
  | "ZENI-010_UNKNOWN"
  | "ZENI-011_UNSUPPORTED_CURRENCY"
  | "ZENI-012_INVALID_REFERENCE"
  | "ZENI-013_INVALID_TOKEN"
  | "ZENI-014_INVALID_HASH"
  | "ZENI-015_INVALID_VERIFICATION";

export class ZeniError extends Error {
  readonly code: ZeniErrorCode;
  readonly type: ZeniErrorType;
  /** true si el error es transitorio y puede reintentarse sin riesgo. */
  readonly retryable: boolean;

  constructor(
    code: ZeniErrorCode,
    type: ZeniErrorType,
    message: string,
    options: { retryable?: boolean; cause?: unknown } = {},
  ) {
    super(message);
    this.name = "ZeniError";
    this.code = code;
    this.type = type;
    this.retryable = options.retryable ?? false;
    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

export class NetworkError extends ZeniError {
  constructor(message = "La red o el RPC no respondió. Reintentá en unos segundos.", cause?: unknown) {
    super("ZENI-001_RETRY_REQUIRED", "NETWORK", message, { retryable: true, ...(cause !== undefined ? { cause } : {}) });
    this.name = "NetworkError";
  }
}

export class UserRejectionError extends ZeniError {
  constructor(message = "El usuario rechazó la transacción en su wallet.") {
    super("ZENI-002_USER_REJECTED", "USER_REJECTION", message);
    this.name = "UserRejectionError";
  }
}

export class InsufficientFundsError extends ZeniError {
  constructor(message = "Saldo insuficiente para cubrir el monto del cobro.") {
    super("ZENI-003_INSUFFICIENT_FUNDS", "BALANCE", message);
    this.name = "InsufficientFundsError";
  }
}

export class ChainMismatchError extends ZeniError {
  readonly expectedChainId: number;
  readonly actualChainId: number;

  constructor(expectedChainId: number, actualChainId: number) {
    super(
      "ZENI-004_CHAIN_MISMATCH",
      "CHAIN",
      `La wallet está en la red ${actualChainId}, pero el cobro requiere la red ${expectedChainId}.`,
    );
    this.name = "ChainMismatchError";
    this.expectedChainId = expectedChainId;
    this.actualChainId = actualChainId;
  }
}

export class ConfigError extends ZeniError {
  constructor(message: string) {
    super("ZENI-005_INVALID_CONFIG", "CONFIG", message);
    this.name = "ConfigError";
  }
}

export class IdempotencyError extends ZeniError {
  constructor(message: string) {
    super("ZENI-006_DUPLICATE_REF", "IDEMPOTENCY", message);
    this.name = "IdempotencyError";
  }
}

export class InvalidAmountError extends ZeniError {
  constructor(message: string) {
    super("ZENI-007_INVALID_AMOUNT", "VALIDATION", message);
    this.name = "InvalidAmountError";
  }
}

export class MissingTokenError extends ZeniError {
  constructor(message: string) {
    super("ZENI-008_MISSING_TOKEN", "VALIDATION", message);
    this.name = "MissingTokenError";
  }
}

export class UnsupportedCurrencyError extends ZeniError {
  readonly currency: string;

  constructor(currency: string, network: string, supported: readonly string[]) {
    super(
      "ZENI-011_UNSUPPORTED_CURRENCY",
      "VALIDATION",
      `La moneda "${currency}" no está habilitada en ${network}. Monedas disponibles: ${supported.join(", ")}.`,
    );
    this.name = "UnsupportedCurrencyError";
    this.currency = currency;
  }
}

export class InvalidReferenceError extends ZeniError {
  constructor(message: string) {
    super("ZENI-012_INVALID_REFERENCE", "VALIDATION", message);
    this.name = "InvalidReferenceError";
  }
}

export class InvalidTokenError extends ZeniError {
  constructor(message: string) {
    super("ZENI-013_INVALID_TOKEN", "VALIDATION", message);
    this.name = "InvalidTokenError";
  }
}

export class InvalidTransactionHashError extends ZeniError {
  constructor(message = "El hash de transacción no tiene el formato 0x + 64 hex.") {
    super("ZENI-014_INVALID_HASH", "VALIDATION", message);
    this.name = "InvalidTransactionHashError";
  }
}

export class InvalidVerificationParamsError extends ZeniError {
  constructor(message: string) {
    super("ZENI-015_INVALID_VERIFICATION", "VALIDATION", message);
    this.name = "InvalidVerificationParamsError";
  }
}

export class TransactionError extends ZeniError {
  constructor(message = "La transacción no pudo enviarse.", cause?: unknown) {
    super("ZENI-009_TX_FAILED", "WALLET", message, cause !== undefined ? { cause } : {});
    this.name = "TransactionError";
  }
}

export class UnknownWalletError extends ZeniError {
  constructor(message = "La wallet devolvió un error desconocido.", cause?: unknown) {
    super("ZENI-010_UNKNOWN", "UNKNOWN", message, cause !== undefined ? { cause } : {});
    this.name = "UnknownWalletError";
  }
}

/**
 * Traduce errores de wallets (EIP-1193), viem/wagmi o del RPC a la jerarquía
 * tipada del SDK. El host puede reaccionar al `code` sin parsear mensajes.
 */
export function mapWalletError(error: unknown): ZeniError {
  if (error instanceof ZeniError) {
    return error;
  }

  const candidate = error as { code?: unknown; message?: unknown; shortMessage?: unknown; details?: unknown } | null;
  const numericCode = typeof candidate?.code === "number" ? candidate.code : undefined;
  const raw = [candidate?.shortMessage, candidate?.message, candidate?.details]
    .filter((part): part is string => typeof part === "string")
    .join(" ")
    .toLowerCase();

  if (numericCode === 4001 || raw.includes("user rejected") || raw.includes("user denied") || raw.includes("rejected the request")) {
    return new UserRejectionError();
  }
  if (raw.includes("insufficient funds") || raw.includes("insufficient balance") || raw.includes("exceeds balance")) {
    return new InsufficientFundsError();
  }
  if (numericCode === -32005 || raw.includes("rate limit") || raw.includes("timeout") || raw.includes("timed out") || raw.includes("network error") || raw.includes("fetch failed")) {
    return new NetworkError("El RPC o la wallet no respondieron a tiempo.", error);
  }
  if (raw.includes("gas")) {
    return new ZeniError("ZENI-001_RETRY_REQUIRED", "GAS", "No se pudo estimar el gas de la transacción.", {
      retryable: true,
      cause: error,
    });
  }
  return new UnknownWalletError(
    typeof candidate?.message === "string" ? candidate.message : undefined,
    error,
  );
}
