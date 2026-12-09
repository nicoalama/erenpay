import { useCallback, useMemo } from "react";
import { ConfigError, ErenError } from "@erenpay/core";
import type { PaymentRequestParams, ErenPay, ErenPaymentRequest } from "@erenpay/core";

export type ErenPaymentRequestStatus = "INITIALIZING" | "READY" | "ERROR";

export interface UseErenPaymentRequestResult {
  readonly status: ErenPaymentRequestStatus;
  readonly request?: ErenPaymentRequest;
  readonly error?: ErenError;
  /** false si el SDK no está inicializado; el hook se puede montar igual. */
  readonly configured: boolean;
  /** Copia la URI al portapapeles. Devuelve false si no hay pedido o el navegador lo bloquea. */
  copy: () => Promise<boolean>;
}

/**
 * Construye el pedido de pago para un QR o copia manual. No necesita wallet:
 * el host puede mostrar el código y el pagador lo resuelve desde su billetera.
 */
export function useErenPaymentRequest(
  eren: ErenPay | null,
  params: PaymentRequestParams,
): UseErenPaymentRequestResult {
  const { amount, currency, network } = params;
  const tokenAddress = params.token?.address;
  const tokenDecimals = params.token?.decimals;

  const computed = useMemo((): Pick<UseErenPaymentRequestResult, "status" | "request" | "error"> => {
    if (eren === null) {
      return { status: "INITIALIZING" };
    }

    try {
      const request = eren.generatePaymentRequest({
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
        caught instanceof ErenError
          ? caught
          : new ConfigError(
              caught instanceof Error
                ? caught.message
                : "No se pudo generar el pedido de pago.",
            );
      return { status: "ERROR", error };
    }
  }, [eren, amount, currency, network, tokenAddress, tokenDecimals]);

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
    configured: eren !== null,
    copy,
  };
}
