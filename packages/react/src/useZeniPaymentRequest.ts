import { useCallback, useMemo } from "react";
import { ConfigError, ZeniError } from "@zenipay/core";
import type { PaymentRequestParams, ZeniPay, ZeniPaymentRequest } from "@zenipay/core";

export type ZeniPaymentRequestStatus = "INITIALIZING" | "READY" | "ERROR";

export interface UseZeniPaymentRequestResult {
  readonly status: ZeniPaymentRequestStatus;
  readonly request?: ZeniPaymentRequest;
  readonly error?: ZeniError;
  /** false si el SDK no está inicializado; el hook se puede montar igual. */
  readonly configured: boolean;
  /** Copia la URI al portapapeles. Devuelve false si no hay pedido o el navegador lo bloquea. */
  copy: () => Promise<boolean>;
}

/**
 * Construye el pedido de pago para un QR o copia manual. No necesita wallet:
 * el host puede mostrar el código y el pagador lo resuelve desde su billetera.
 */
export function useZeniPaymentRequest(
  zeni: ZeniPay | null,
  params: PaymentRequestParams,
): UseZeniPaymentRequestResult {
  const { amount, currency, network } = params;
  const tokenAddress = params.token?.address;
  const tokenDecimals = params.token?.decimals;

  const computed = useMemo((): Pick<UseZeniPaymentRequestResult, "status" | "request" | "error"> => {
    if (zeni === null) {
      return { status: "INITIALIZING" };
    }

    try {
      const request = zeni.generatePaymentRequest({
        amount,
        currency,
        network,
        ...(tokenAddress !== undefined && tokenDecimals !== undefined
          ? { token: { address: tokenAddress, decimals: tokenDecimals } }
          : {}),
      });
      return { status: "READY", request };
    } catch (caught) {
      const error =
        caught instanceof ZeniError
          ? caught
          : new ConfigError(
              caught instanceof Error
                ? caught.message
                : "No se pudo generar el pedido de pago.",
            );
      return { status: "ERROR", error };
    }
  }, [zeni, amount, currency, network, tokenAddress, tokenDecimals]);

  const copy = useCallback(async (): Promise<boolean> => {
    const uri = computed.request?.uri;
    if (uri === undefined) {
      return false;
    }
    if (typeof navigator === "undefined" || navigator.clipboard === undefined) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(uri);
      return true;
    } catch {
      return false;
    }
  }, [computed.request]);

  return {
    ...computed,
    configured: zeni !== null,
    copy,
  };
}
