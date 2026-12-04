import type {
  VerificationMeta,
  ZeniChainKey,
  ZeniCurrency,
  ZeniVerificationReason,
  ZeniVerificationResult,
  ZeniVerificationStatus,
} from "zenipay";
import {
  InMemoryVerificationStore,
  formatAmount,
  getConfig,
  parseAmount,
} from "zenipay";

export type MockVerificationScenario =
  | "valid"
  | "pending"
  | "failed"
  | "invalid-amount"
  | "duplicate-reference";

export interface MockVerifyParams {
  readonly transactionHash: `0x${string}`;
  readonly expectedAmount: string;
  readonly referenceId: string;
  readonly network: ZeniChainKey;
  readonly currency?: ZeniCurrency;
  /** Decimales del activo; 18 para la moneda nativa. */
  readonly decimals?: number;
  readonly scenario?: MockVerificationScenario;
}

const HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const MOCK_BLOCK = 1_000_000;

function confirmedFields() {
  return {
    confirmations: 1,
    blockNumber: MOCK_BLOCK,
    blockTimestamp: Math.floor(Date.now() / 1_000) - 30,
  };
}

interface ResultBase {
  readonly referenceId: string;
  readonly transactionHash: `0x${string}`;
  readonly network: ZeniChainKey;
  readonly chainId: number;
  readonly currency: ZeniCurrency;
  readonly amount: string;
  readonly amountBaseUnits: bigint;
  readonly confirmations: number;
  readonly requiredConfirmations: number;
}

function makeResult(
  base: ResultBase,
  status: ZeniVerificationStatus,
  reason: ZeniVerificationReason,
  extra: Partial<Omit<ZeniVerificationResult, "status" | "reason">> = {},
): ZeniVerificationResult {
  return { ...base, ...extra, status, reason };
}

/**
 * Verificador mock para el playground. No consulta la cadena: simula estados
 * con el hash y el escenario elegidos, pero mantiene idempotencia real por
 * `referenceId` y por hash usando el store del SDK.
 */
export function createMockVerifier() {
  const store = new InMemoryVerificationStore();

  return async function mockVerifyZeniPayment(
    params: MockVerifyParams,
  ): Promise<ZeniVerificationResult> {
    if (!HASH_PATTERN.test(params.transactionHash)) {
      throw new Error("El hash debe tener el formato 0x + 64 caracteres hexadecimales.");
    }

    const referenceId = params.referenceId.trim();
    if (referenceId.length === 0) {
      throw new Error("referenceId es obligatorio.");
    }

    const config = getConfig();
    const chain = config.chains[params.network];
    if (chain === undefined) {
      throw new Error(`La red ${params.network} no está habilitada en ZENIPAY_*`);
    }

    const decimals = params.decimals ?? 18;
    const amountBaseUnits = parseAmount(params.expectedAmount, decimals);
    const amount = formatAmount(amountBaseUnits, decimals);
    const currency = params.currency ?? chain.nativeCurrency;
    const transactionHash = params.transactionHash.toLowerCase() as `0x${string}`;

    const base: ResultBase = {
      referenceId,
      transactionHash,
      network: params.network,
      chainId: chain.chainId,
      currency,
      amount,
      amountBaseUnits,
      confirmations: 0,
      requiredConfirmations: 1,
    };

    const scenario = params.scenario ?? "valid";

    if (scenario === "pending") {
      return makeResult(base, "PENDING", "PENDING_NOT_FOUND");
    }
    if (scenario === "failed") {
      return makeResult(base, "FAILED", "REVERTED", confirmedFields());
    }
    if (scenario === "invalid-amount") {
      return makeResult(base, "INVALID", "INVALID_AMOUNT", confirmedFields());
    }
    if (scenario === "duplicate-reference") {
      return makeResult(base, "DUPLICATE_REF", "REFERENCE_REUSED", confirmedFields());
    }

    const meta: VerificationMeta = {
      transactionHash,
      chainId: chain.chainId,
      network: params.network,
      currency,
      amount,
    };
    const claim = await store.claim(referenceId, meta);

    if (claim.status === "ALREADY_CLAIMED") {
      return makeResult(base, "VALID", "CONFIRMED", confirmedFields());
    }
    if (claim.status !== "CLAIMED") {
      return makeResult(
        base,
        "DUPLICATE_REF",
        claim.status === "TRANSACTION_USED" ? "TRANSACTION_REUSED" : "REFERENCE_REUSED",
        confirmedFields(),
      );
    }

    return makeResult(base, "VALID", "CONFIRMED", confirmedFields());
  };
}

/** Instancia compartida por la API del playground. */
export const mockVerifyZeniPayment = createMockVerifier();
