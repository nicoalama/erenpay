import type { ZeniPay } from "zenipay";
import { createZeniPay } from "zenipay";

let cached: ZeniPay | null = null;
let cachedError: string | null = null;

export interface PlaygroundSdk {
  readonly zeni: ZeniPay | null;
  readonly error: string | null;
}

/**
 * Inicializa el SDK una sola vez por proceso del navegador. Si la configuración
 * es inválida, devuelve el error en vez de romper el render.
 */
export function getPlaygroundZeni(): PlaygroundSdk {
  if (cached !== null || cachedError !== null) {
    return { zeni: cached, error: cachedError };
  }

  try {
    cached = createZeniPay({ logger: { warn: () => undefined } });
  } catch (error) {
    cachedError = error instanceof Error ? error.message : "Configuración inválida";
  }

  return { zeni: cached, error: cachedError };
}

/** Solo para tests: olvida la instancia y el error cacheados. */
export function resetPlaygroundZeni(): void {
  cached = null;
  cachedError = null;
}
