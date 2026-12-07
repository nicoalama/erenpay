import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConfigError,
  ZeniError,
  mapWalletError,
} from "@zenipay/core";
import type {
  ChargeOptions,
  ChargeParams,
  ChargeResult,
  ReferenceStore,
  ZeniChargeStatus,
  ZeniEnvironment,
  ZeniPay,
  ZeniRetryOptions,
  ZeniWallet,
} from "@zenipay/core";

export interface UseZeniChargeOptions {
  readonly wallet?: ZeniWallet;
  readonly store?: ReferenceStore;
  readonly retry?: ZeniRetryOptions;
}

export type ZeniChargeInput = Omit<ChargeParams, "referenceId">;

export interface ZeniChargeState {
  readonly status: ZeniChargeStatus;
  readonly result?: ChargeResult;
  readonly error?: ZeniError;
}

export interface UseZeniChargeResult extends ZeniChargeState {
  /** false si el SDK no está inicializado; el hook se puede montar igual. */
  readonly configured: boolean;
  /** Entorno validado por el SDK; `null` si todavía no está inicializado. */
  readonly environment: ZeniEnvironment | null;
  /** true en dev/testnet. El badge de ambiente lo usa antes de firmar. */
  readonly isTestnet: boolean;
  /** Ejecuta el cobro con el `referenceId` del hook. */
  charge: (input: ZeniChargeInput, overrides?: Partial<ChargeOptions>) => Promise<ChargeResult>;
  /** Vuelve a IDLE y limpia resultado y error. */
  reset: () => void;
}

const IDLE_STATE: ZeniChargeState = { status: "IDLE" };

/**
 * Estado reactivo de un cobro. `zeni` puede ser `null` sin romper el render:
 * el hook monta en `IDLE` y `charge()` devuelve un `ConfigError` tipado.
 */
export function useZeniCharge(
  zeni: ZeniPay | null,
  referenceId: string,
  options: UseZeniChargeOptions = {},
): UseZeniChargeResult {
  const [state, setState] = useState<ZeniChargeState>(IDLE_STATE);
  const mounted = useRef(true);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reset = useCallback(() => {
    setState(IDLE_STATE);
  }, []);

  const charge = useCallback(
    async (input: ZeniChargeInput, overrides: Partial<ChargeOptions> = {}): Promise<ChargeResult> => {
      if (zeni === null) {
        const error = new ConfigError(
          "ZeniPay no está inicializado. Llamá a createZeniPay() con las Env Vars configuradas.",
        );
        setState({ status: "FAILED", error });
        throw error;
      }

      const current = latest.current;
      const wallet = overrides.wallet ?? current.wallet;
      if (wallet === undefined) {
        const error = new ConfigError(
          "Falta la wallet. Pasala en useZeniCharge({ wallet }) o en charge(input, { wallet }).",
        );
        setState({ status: "FAILED", error });
        throw error;
      }

      const store = overrides.store ?? current.store;
      const retry = overrides.retry ?? current.retry;
      const chargeOptions: ChargeOptions = {
        wallet,
        ...(store !== undefined ? { store } : {}),
        ...(retry !== undefined ? { retry } : {}),
        onStatus: (status) => {
          overrides.onStatus?.(status);
          if (mounted.current) {
            setState((previous) => ({ ...previous, status }));
          }
        },
      };

      setState({ status: "LOADING" });
      try {
        const result = await zeni.charge({ ...input, referenceId }, chargeOptions);
        if (mounted.current) {
          setState({ status: "SUCCESS", result });
        }
        return result;
      } catch (caught) {
        const error = caught instanceof ZeniError ? caught : mapWalletError(caught);
        if (mounted.current) {
          setState({ status: "FAILED", error });
        }
        throw error;
      }
    },
    [zeni, referenceId],
  );

  return {
    ...state,
    configured: zeni !== null,
    environment: zeni?.environment ?? null,
    isTestnet: zeni?.isTestnet ?? false,
    charge,
    reset,
  };
}
