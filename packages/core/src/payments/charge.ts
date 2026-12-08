import type {
  ChargeOptions,
  ChargeParams,
  ChargeResult,
  PaymentRequestParams,
  ReferenceMeta,
  ReferenceStore,
  ZeniChainConfig,
  ZeniConfig,
  ZeniPaymentReadiness,
  ZeniPaymentRequest,
  ZeniTokenInfo,
  ZeniTransactionRequest,
} from "../types";
import { ConfigNotFoundError } from "../config/errors";
import { getKnownUsdc } from "../config/chains";
import { formatAmount, parseAmount } from "./amount";
import {
  ChainMismatchError,
  IdempotencyError,
  InsufficientFundsError,
  InvalidReferenceError,
  InvalidTokenError,
  MissingTokenError,
  TransactionError,
  UnsupportedCurrencyError,
  mapWalletError,
} from "./errors";
import { isValidTokenAddress, buildEip681Uri, buildPaymentRequest } from "./request";
import { withBackoff } from "./retry";
import { sameReferenceMeta } from "./idempotency";

const HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const MAX_REFERENCE_LENGTH = 128;

export interface PreparedPayment {
  readonly chain: ZeniChainConfig;
  readonly token?: ZeniTokenInfo;
  readonly amountBaseUnits: bigint;
  readonly request: ZeniTransactionRequest;
  readonly meta: ReferenceMeta;
}

export interface ChargeContext {
  readonly config: ZeniConfig;
  /** Almacén por defecto del SDK; `options.store` lo reemplaza. */
  readonly store: ReferenceStore;
}

export function requireChain(
  config: ZeniConfig,
  network: ChargeParams["network"],
): ZeniChainConfig {
  const chain = config.chains[network];
  if (chain === undefined) {
    throw new ConfigNotFoundError(
      `La red "${network}" no está habilitada en el entorno "${config.environment}".`,
      { variable: `ZENIPAY_${network.toUpperCase()}_ENABLED` },
    );
  }
  return chain;
}

export function resolveToken(
  chain: ZeniChainConfig,
  currency: string,
  token: ZeniTokenInfo | undefined,
  fallbackToken?: ZeniTokenInfo,
): ZeniTokenInfo | undefined {
  const isNative = currency === chain.nativeCurrency;

  if (token !== undefined) {
    if (!isValidTokenAddress(token.address)) {
      throw new InvalidTokenError(`Dirección de token inválida: "${token.address}".`);
    }
    if (!Number.isInteger(token.decimals) || token.decimals < 0 || token.decimals > 36) {
      throw new InvalidTokenError(
        `Decimales inválidos para el token ${token.address}: ${token.decimals}. Debe ser un entero entre 0 y 36.`,
      );
    }
    if (isNative) {
      throw new InvalidTokenError(
        `"${currency}" es la moneda nativa de ${chain.name}; no se debe pasar información de token.`,
      );
    }
    return { address: token.address.toLowerCase() as `0x${string}`, decimals: token.decimals };
  }

  if (!isNative) {
    if (fallbackToken !== undefined) {
      return {
        address: fallbackToken.address.toLowerCase() as `0x${string}`,
        decimals: fallbackToken.decimals,
      };
    }
    throw new MissingTokenError(
      `La moneda "${currency}" requiere información del token ERC-20 (dirección y decimales).`,
    );
  }

  return undefined;
}

export function validateReferenceId(referenceId: string): void {
  const value = referenceId.trim();
  if (value.length === 0) {
    throw new InvalidReferenceError("El referenceId no puede estar vacío.");
  }
  if (value.length > MAX_REFERENCE_LENGTH) {
    throw new InvalidReferenceError(
      `El referenceId supera el máximo de ${MAX_REFERENCE_LENGTH} caracteres.`,
    );
  }
}

interface PreparedAmount {
  readonly chain: ZeniChainConfig;
  readonly token?: ZeniTokenInfo;
  readonly amountBaseUnits: bigint;
}

/**
 * Valida red, moneda, token y monto. Lo comparten los cobros con wallet y la
 * generación de pedidos QR, que no necesita `referenceId`.
 */
function prepareAmount(config: ZeniConfig, params: PaymentRequestParams): PreparedAmount {
  const chain = requireChain(config, params.network);

  if (!chain.currencies.includes(params.currency)) {
    throw new UnsupportedCurrencyError(params.currency, chain.name, chain.currencies);
  }

  const token = resolveToken(
    chain,
    params.currency,
    params.token,
    params.currency === "USDC" ? getKnownUsdc(chain.key, config.isTestnet) : undefined,
  );
  const decimals = token?.decimals ?? 18;
  const amountBaseUnits = parseAmount(params.amount, decimals);

  return {
    chain,
    ...(token !== undefined ? { token } : {}),
    amountBaseUnits,
  };
}

/**
 * Valida red, moneda, token, monto y referenceId antes de tocar la wallet.
 * Es la misma preparación que usan `checkPaymentReadiness()` y `charge()`.
 */
export function preparePayment(config: ZeniConfig, params: ChargeParams): PreparedPayment {
  const { chain, token, amountBaseUnits } = prepareAmount(config, params);
  const decimals = token?.decimals ?? 18;
  validateReferenceId(params.referenceId);

  const meta: ReferenceMeta = {
    amount: formatAmount(amountBaseUnits, decimals),
    currency: params.currency,
    chainId: chain.chainId,
    network: params.network,
    ...(token !== undefined ? { token: token.address } : {}),
  };

  return {
    chain,
    ...(token !== undefined ? { token } : {}),
    amountBaseUnits,
    request: buildPaymentRequest({
      chain,
      amountBaseUnits,
      ...(token !== undefined ? { token } : {}),
    }),
    meta,
  };
}

/**
 * Genera el pedido de pago para QR o copia manual. No toca la wallet, no usa
 * idempotencia y no verifica el pago: solo valida y serializa.
 */
export function generatePaymentRequest(
  config: ZeniConfig,
  params: PaymentRequestParams,
): ZeniPaymentRequest {
  const { chain, token, amountBaseUnits } = prepareAmount(config, params);
  const decimals = token?.decimals ?? 18;

  return {
    uri: buildEip681Uri({
      chain,
      amountBaseUnits,
      ...(token !== undefined ? { token } : {}),
    }),
    network: params.network,
    chainId: chain.chainId,
    currency: params.currency,
    amount: formatAmount(amountBaseUnits, decimals),
    amountBaseUnits,
    recipient: chain.wallet,
    ...(token !== undefined ? { token: token.address } : {}),
  };
}

function readChainId(wallet: ChargeOptions["wallet"], retry: ChargeOptions["retry"]): Promise<number> {
  return withBackoff(async () => {
    try {
      return await wallet.getChainId();
    } catch (error) {
      throw mapWalletError(error);
    }
  }, retry);
}

async function readBalance(
  prepared: PreparedPayment,
  wallet: ChargeOptions["wallet"],
  retry: ChargeOptions["retry"],
): Promise<bigint | undefined> {
  const token = prepared.token;
  const reader =
    token !== undefined
      ? wallet.getTokenBalance?.bind(wallet, token.address)
      : wallet.getBalance?.bind(wallet);

  if (reader === undefined) {
    return undefined;
  }

  return withBackoff(async () => {
    try {
      return await reader();
    } catch (error) {
      throw mapWalletError(error);
    }
  }, retry);
}

/**
 * Comprueba red y saldo antes de firmar. No modifica el registro de
 * idempotencia y no envía ninguna transacción.
 */
export async function checkPaymentReadiness(
  config: ZeniConfig,
  params: ChargeParams,
  options: ChargeOptions,
): Promise<ZeniPaymentReadiness> {
  const prepared = preparePayment(config, params);
  const actualChainId = await readChainId(options.wallet, options.retry);
  const base = {
    network: params.network,
    chainId: actualChainId,
    expectedChainId: prepared.chain.chainId,
    currency: params.currency,
    required: prepared.amountBaseUnits,
  };

  if (actualChainId !== prepared.chain.chainId) {
    return { ...base, status: "CHAIN_MISMATCH" };
  }

  const balance = await readBalance(prepared, options.wallet, options.retry);
  if (balance !== undefined && balance < prepared.amountBaseUnits) {
    return { ...base, status: "INSUFFICIENT_FUNDS", balance };
  }

  return { ...base, status: "READY", ...(balance !== undefined ? { balance } : {}) };
}

function buildExistingResult(
  referenceId: string,
  record: { hash?: `0x${string}`; amount: string; currency: string; chainId: number },
): ChargeResult {
  if (record.hash === undefined) {
    throw new IdempotencyError(
      `El referenceId "${referenceId}" figura como completado pero no tiene hash de transacción.`,
    );
  }
  return {
    status: "SUCCESS",
    referenceId,
    hash: record.hash,
    chainId: record.chainId,
    currency: record.currency,
    amount: record.amount,
  };
}

/**
 * Orquesta el cobro completo: preflight de red/saldo, claim idempotente,
 * envío de la transacción y registro del resultado. `sendTransaction` no se
 * reintenta para no arriesgar un doble envío; solo las lecturas usan backoff.
 */
export async function executeCharge(
  context: ChargeContext,
  params: ChargeParams,
  options: ChargeOptions,
): Promise<ChargeResult> {
  options.onStatus?.("LOADING");
  const prepared = preparePayment(context.config, params);
  const store = options.store ?? context.store;
  const referenceId = params.referenceId.trim();

  const readiness = await checkPaymentReadiness(context.config, params, options);
  if (readiness.status === "CHAIN_MISMATCH") {
    throw new ChainMismatchError(readiness.expectedChainId, readiness.chainId);
  }
  if (readiness.status === "INSUFFICIENT_FUNDS") {
    throw new InsufficientFundsError(
      `Saldo insuficiente: se requieren ${prepared.amountBaseUnits.toString()} unidades base de ${params.currency}.`,
    );
  }
  options.onStatus?.("READY");

  const claim = await store.claim(referenceId, prepared.meta);
  if (!claim.claimed) {
    if (!sameReferenceMeta(claim.record, prepared.meta)) {
      throw new IdempotencyError(
        `El referenceId "${referenceId}" ya fue usado con otro monto, red o token.`,
      );
    }
    if (claim.record.status === "COMPLETED") {
      return buildExistingResult(referenceId, claim.record);
    }
    if (claim.record.status === "PROCESSING") {
      throw new IdempotencyError(
        `El referenceId "${referenceId}" ya está en proceso; esperá el resultado en lugar de reintentar.`,
      );
    }
    throw new IdempotencyError(
      `El referenceId "${referenceId}" falló previamente${claim.record.failure !== undefined ? `: ${claim.record.failure}` : ""}. Usá un referenceId nuevo para un nuevo cobro.`,
    );
  }

  let hash: `0x${string}`;
  try {
    options.onStatus?.("PENDING_SIGNATURE");
    hash = await options.wallet.sendTransaction(prepared.request);
  } catch (error) {
    const mapped = mapWalletError(error);
    await store.fail(referenceId, mapped.message);
    throw mapped;
  }

  if (!HASH_PATTERN.test(hash)) {
    const failure = new TransactionError(`La wallet devolvió un hash inválido: "${hash}".`);
    await store.fail(referenceId, failure.message);
    throw failure;
  }

  await store.complete(referenceId, hash);
  options.onStatus?.("SUCCESS");

  return {
    status: "SUCCESS",
    referenceId,
    hash,
    chainId: prepared.chain.chainId,
    currency: params.currency,
    amount: prepared.meta.amount,
  };
}
