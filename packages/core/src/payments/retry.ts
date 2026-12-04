import type { ZeniRetryOptions } from "../types";
import { ZeniError } from "./errors";

export const DEFAULT_RETRIES = 2;
export const DEFAULT_BASE_DELAY_MS = 300;
export const DEFAULT_MAX_DELAY_MS = 5_000;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Reintenta con backoff exponencial. Solo reintenta errores marcados como
 * `retryable`; por defecto no reintenta envíos de transacciones ni rechazos del
 * usuario. Usalo para lecturas (chain id, saldo, RPC), no para `sendTransaction`.
 */
export async function withBackoff<T>(
  operation: () => Promise<T>,
  options: ZeniRetryOptions = {},
): Promise<T> {
  const retries = options.retries ?? DEFAULT_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const sleep = options.sleep ?? defaultSleep;
  const shouldRetry = options.shouldRetry ?? ((error: unknown) => error instanceof ZeniError && error.retryable);

  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= retries || !shouldRetry(error)) {
        throw error;
      }
      const delay = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs);
      await sleep(delay);
    }
  }
}
