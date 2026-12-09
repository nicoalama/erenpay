import type {
  VerificationMeta,
  VerificationStore,
  VerifyPaymentOptions,
  VerifyPaymentParams,
  ErenConfig,
  ErenRpcClient,
  ErenVerificationReason,
  ErenVerificationResult,
  ErenVerificationStatus,
} from "../types";
import { formatAmount, parseAmount } from "./amount";
import {
  InvalidTransactionHashError,
  InvalidVerificationParamsError,
  NetworkError,
  UnsupportedCurrencyError,
} from "./errors";
import { requireChain, resolveToken, validateReferenceId } from "./charge";
import { getChainVariant, getKnownUsdc } from "../config/chains";
import { withBackoff } from "./retry";
import { createJsonRpcClient } from "./rpc";
import { InMemoryVerificationStore } from "./verificationStore";

const HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const HEX_QUANTITY_PATTERN = /^0x[0-9a-fA-F]+$/;
const TRANSFER_SELECTOR = "a9059cbb";

const DEFAULT_VERIFICATION_STORE = new InMemoryVerificationStore();

interface RpcTransaction {
  readonly from?: unknown;
  readonly to?: unknown;
  readonly value?: unknown;
  readonly input?: unknown;
  readonly data?: unknown;
  readonly blockNumber?: unknown;
}

interface RpcReceipt {
  readonly status?: unknown;
  readonly blockNumber?: unknown;
}

interface RpcBlock {
  readonly timestamp?: unknown;
}

interface DecodedTransfer {
  readonly recipient: `0x${string}`;
  readonly amount: bigint;
}

function asAddress(value: unknown): `0x${string}` | undefined {
  return typeof value === "string" && ADDRESS_PATTERN.test(value)
    ? (value.toLowerCase() as `0x${string}`)
    : undefined;
}

function asHexNumber(value: unknown): number | undefined {
  if (typeof value !== "string" || !HEX_QUANTITY_PATTERN.test(value)) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 16);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function asBigInt(value: unknown): bigint | undefined {
  if (typeof value === "bigint") {
    return value;
  }
  if (typeof value === "string" && HEX_QUANTITY_PATTERN.test(value)) {
    return BigInt(value);
  }
  return undefined;
}

function toQuantity(value: number): string {
  return `0x${value.toString(16)}`;
}

function decodeTransferInput(input: unknown): DecodedTransfer | undefined {
  if (typeof input !== "string" || !input.toLowerCase().startsWith(`0x${TRANSFER_SELECTOR}`)) {
    return undefined;
  }
  const data = input.slice(10);
  if (data.length < 128) {
    return undefined;
  }
  const recipientWord = data.slice(0, 64);
  const amountWord = data.slice(64, 128);
  const recipient = `0x${recipientWord.slice(24).toLowerCase()}`;
  if (!ADDRESS_PATTERN.test(recipient)) {
    return undefined;
  }
  return {
    recipient: recipient as `0x${string}`,
    amount: BigInt(`0x${amountWord}`),
  };
}

function rpcRequest<T>(
  rpc: ErenRpcClient,
  method: string,
  params: readonly unknown[],
  retry: VerifyPaymentOptions["retry"],
): Promise<T> {
  return withBackoff(async () => {
    try {
      return (await rpc.request(method, params)) as T;
    } catch (error) {
      throw error instanceof NetworkError
        ? error
        : new NetworkError(`No se pudo consultar ${method} en el RPC.`, error);
    }
  }, retry);
}

async function readChainId(
  rpc: ErenRpcClient,
  retry: VerifyPaymentOptions["retry"],
): Promise<number> {
  const value = await rpcRequest<unknown>(rpc, "eth_chainId", [], retry);
  const chainId = asHexNumber(value);
  if (chainId === undefined) {
    throw new NetworkError("El RPC devolvió un chainId inválido.");
  }
  return chainId;
}

/**
 * Verifica de forma autoritativa una transacción contra la blockchain. No
 * confía en el monto, la dirección ni el estado reportados por el cliente:
 * lee la transacción, el recibo y el bloque, aplica las confirmaciones y
 * registra el `referenceId` para que un mismo pago no se cuente dos veces.
 *
 * Devuelve estados en vez de lanzar por un pago inválido; los errores de
 * configuración o de validación de parámetros sí se lanzan como `ErenError`.
 */
export async function verifyPayment(
  config: ErenConfig,
  params: VerifyPaymentParams,
  options: VerifyPaymentOptions = {},
): Promise<ErenVerificationResult> {
  const chain = requireChain(config, params.network);
  const currency = params.currency ?? chain.nativeCurrency;

  if (!chain.currencies.includes(currency)) {
    throw new UnsupportedCurrencyError(currency, chain.name, chain.currencies);
  }

  const token = resolveToken(
    chain,
    currency,
    params.token,
    currency === "USDC" ? getKnownUsdc(chain.key, config.isTestnet) : undefined,
  );
  const decimals = token?.decimals ?? 18;
  const amountBaseUnits = parseAmount(params.expectedAmount, decimals);
  const referenceId = params.referenceId.trim();
  validateReferenceId(referenceId);

  if (!HASH_PATTERN.test(params.transactionHash)) {
    throw new InvalidTransactionHashError();
  }

  const minConfirmations =
    params.minConfirmations ??
    getChainVariant(chain.key, config.isTestnet).defaultConfirmations;
  if (!Number.isInteger(minConfirmations) || minConfirmations < 0) {
    throw new InvalidVerificationParamsError(
      "minConfirmations debe ser un entero mayor o igual a 0.",
    );
  }
  if (
    params.maxAgeSeconds !== undefined &&
    (!Number.isFinite(params.maxAgeSeconds) || params.maxAgeSeconds < 0)
  ) {
    throw new InvalidVerificationParamsError(
      "maxAgeSeconds debe ser un número mayor o igual a 0.",
    );
  }

  const now = options.now ?? Date.now;
  const transactionHash = params.transactionHash.toLowerCase() as `0x${string}`;
  const amount = formatAmount(amountBaseUnits, decimals);
  const rpc = options.rpc ?? createJsonRpcClient({ url: chain.rpcUrl });
  const retry = options.retry;
  const store: VerificationStore = options.store ?? DEFAULT_VERIFICATION_STORE;

  const base = {
    referenceId,
    transactionHash,
    network: params.network,
    chainId: chain.chainId,
    currency,
    amount,
    amountBaseUnits,
    requiredConfirmations: minConfirmations,
    confirmations: 0,
  };

  const finish = (
    status: ErenVerificationStatus,
    reason: ErenVerificationReason,
    extra: Partial<Omit<ErenVerificationResult, "status" | "reason">> = {},
  ): ErenVerificationResult => {
    const result: ErenVerificationResult = { ...base, ...extra, status, reason };
    if (options.onAudit !== undefined) {
      try {
        options.onAudit({
          type: "EREN_PAYMENT_VERIFICATION",
          referenceId,
          transactionHash,
          network: params.network,
          chainId: chain.chainId,
          status,
          reason,
          confirmations: result.confirmations,
          at: now(),
        });
      } catch {
        // La auditoría no debe romper la verificación.
      }
    }
    return result;
  };

  const actualChainId = await readChainId(rpc, retry);
  if (actualChainId !== chain.chainId) {
    return finish("INVALID", "INVALID_NETWORK");
  }

  const transaction = await rpcRequest<RpcTransaction | null>(
    rpc,
    "eth_getTransactionByHash",
    [transactionHash],
    retry,
  );
  if (transaction === null || typeof transaction !== "object") {
    return finish("PENDING", "PENDING_NOT_FOUND");
  }

  const from = asAddress(transaction.from);
  const to = asAddress(transaction.to);
  const chainFields = {
    ...(from !== undefined ? { from } : {}),
    ...(to !== undefined ? { to } : {}),
    ...(token !== undefined ? { token: token.address } : {}),
  };

  const receipt = await rpcRequest<RpcReceipt | null>(
    rpc,
    "eth_getTransactionReceipt",
    [transactionHash],
    retry,
  );
  if (receipt === null || typeof receipt !== "object") {
    return finish("PENDING", "PENDING_NOT_MINED", chainFields);
  }

  if (receipt.status === "0x0") {
    return finish("FAILED", "REVERTED", chainFields);
  }

  const blockNumber = asHexNumber(receipt.blockNumber);
  if (blockNumber === undefined) {
    return finish("PENDING", "PENDING_NOT_MINED", chainFields);
  }

  let blockTimestamp: number | undefined;
  if (params.maxAgeSeconds !== undefined) {
    const block = await rpcRequest<RpcBlock | null>(
      rpc,
      "eth_getBlockByNumber",
      [toQuantity(blockNumber), false],
      retry,
    );
    blockTimestamp = asHexNumber(block?.timestamp);
    if (blockTimestamp === undefined) {
      return finish("PENDING", "PENDING_NOT_MINED", chainFields);
    }
    if (now() / 1_000 - blockTimestamp > params.maxAgeSeconds) {
      return finish("INVALID", "STALE_TRANSACTION", {
        ...chainFields,
        blockNumber,
        blockTimestamp,
      });
    }
  }

  const currentBlock = asHexNumber(
    await rpcRequest<unknown>(rpc, "eth_blockNumber", [], retry),
  );
  if (currentBlock === undefined) {
    throw new NetworkError("El RPC devolvió un número de bloque inválido.");
  }

  const confirmations = Math.max(0, currentBlock - blockNumber + 1);
  const confirmedFields = {
    ...chainFields,
    confirmations,
    blockNumber,
    ...(blockTimestamp !== undefined ? { blockTimestamp } : {}),
  };

  if (confirmations < minConfirmations) {
    return finish("PENDING", "PENDING_CONFIRMATIONS", confirmedFields);
  }

  if (
    params.expectedFrom !== undefined &&
    from !== params.expectedFrom.toLowerCase()
  ) {
    return finish("INVALID", "INVALID_SENDER", confirmedFields);
  }

  if (token !== undefined) {
    if (to !== token.address.toLowerCase()) {
      return finish("INVALID", "INVALID_TOKEN", confirmedFields);
    }
    const transfer = decodeTransferInput(transaction.input ?? transaction.data);
    if (transfer === undefined) {
      return finish("INVALID", "INVALID_TOKEN", confirmedFields);
    }
    if (transfer.recipient !== chain.wallet.toLowerCase()) {
      return finish("INVALID", "INVALID_RECIPIENT", confirmedFields);
    }
    if (transfer.amount !== amountBaseUnits) {
      return finish("INVALID", "INVALID_AMOUNT", confirmedFields);
    }
  } else {
    if (to !== chain.wallet.toLowerCase()) {
      return finish("INVALID", "INVALID_RECIPIENT", confirmedFields);
    }
    if ((asBigInt(transaction.value) ?? 0n) !== amountBaseUnits) {
      return finish("INVALID", "INVALID_AMOUNT", confirmedFields);
    }
  }

  const meta: VerificationMeta = {
    transactionHash,
    chainId: chain.chainId,
    network: params.network,
    currency,
    amount,
    ...(token !== undefined ? { token: token.address } : {}),
  };
  const claim = await store.claim(referenceId, meta);

  if (claim.status === "ALREADY_CLAIMED") {
    return finish("VALID", "CONFIRMED", confirmedFields);
  }
  if (claim.status !== "CLAIMED") {
    return finish(
      "DUPLICATE_REF",
      claim.status === "TRANSACTION_USED" ? "TRANSACTION_REUSED" : "REFERENCE_REUSED",
      confirmedFields,
    );
  }

  return finish("VALID", "CONFIRMED", confirmedFields);
}
