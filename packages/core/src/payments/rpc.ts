import type { ZeniRpcClient } from "../types";
import { NetworkError } from "./errors";

export interface JsonRpcClientOptions {
  readonly url: string;
  /** Fetch inyectable; por defecto, el global del runtime. */
  readonly fetch?: typeof fetch;
  readonly headers?: Readonly<Record<string, string>>;
}

interface JsonRpcResponse {
  readonly result?: unknown;
  readonly error?: { readonly code?: number; readonly message?: string };
}

/**
 * Cliente JSON-RPC mínimo sobre `fetch`. No agrega dependencias y sirve tanto
 * en Node 18+ como en el navegador. El host puede inyectar su propio
 * `ZeniRpcClient` si ya tiene viem, ethers o un proveedor interno.
 */
export function createJsonRpcClient(options: JsonRpcClientOptions): ZeniRpcClient {
  return {
    async request(method: string, params: readonly unknown[]): Promise<unknown> {
      const fetcher = options.fetch ?? globalThis.fetch;
      if (typeof fetcher !== "function") {
        throw new NetworkError("No hay fetch disponible para consultar el RPC.");
      }

      let response: Response;
      try {
        response = await fetcher(options.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...options.headers,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        });
      } catch (error) {
        throw new NetworkError(`No se pudo conectar al RPC ${options.url}.`, error);
      }

      if (!response.ok) {
        throw new NetworkError(
          `El RPC ${options.url} respondió HTTP ${response.status} al llamar ${method}.`,
        );
      }

      let payload: JsonRpcResponse;
      try {
        payload = (await response.json()) as JsonRpcResponse;
      } catch (error) {
        throw new NetworkError(`El RPC ${options.url} devolvió una respuesta inválida.`, error);
      }

      if (payload.error !== undefined) {
        throw new NetworkError(
          `El RPC rechazó ${method}: ${payload.error.message ?? "error desconocido"}.`,
        );
      }
      return payload.result;
    },
  };
}
