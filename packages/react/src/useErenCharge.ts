import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConfigError,
  ErenError,
  mapWalletError,
} from "@erenpay/core";
import type {
  ChargeOptions,
  ChargeParams,
  ChargeResult,
  ReferenceStore,
  ErenChargeStatus,
  ErenEnvironment,
  ErenPay,
  ErenRetryOptions,
  ErenWallet,
} from "@erenpay/core";

export interface UseErenChargeOptions {
  readonly wallet?: ErenWallet;
  readonly store?: ReferenceStore;
  readonly retry?: ErenRetryOptions;
}

export type ErenChargeInput = Omit<ChargeParams, "referenceId">;

export interface ErenChargeState {
  readonly status: ErenChargeStatus;
  readonly result?: ChargeResult;
  readonly error?: ErenError;
}

export interface UseErenChargeResult extends ErenChargeState {
  /** false si el SDK no está inicializado; el hook se puede montar igual. */
  readonly configured: boolean;
  /** Entorno validado por el SDK; `null` si todavía no está inicializado. */
  readonly environment: ErenEnvironment | null;
  /** true en dev/testnet. El badge de ambiente lo usa antes de firmar. */
  readonly isTestnet: boolean;
  /** Ejecuta el cobro con el `referenceId` del hook. */
  charge: (input: ErenChargeInput, overrides?: Partial<ChargeOptions>) => Promise<ChargeResult>;
  /** Vuelve a IDLE y limpia resultado y error. */
  reset: () => void;
}

const IDLE_STATE: ErenChargeState = { status: "IDLE" };

/**
 * Estado reactivo de un cobro. `eren` puede ser `null` sin romper el render:
 * el hook monta en `IDLE` y `charge()` devuelve un `ConfigError` tipado.
 */
export function useErenCharge(
  eren: ErenPay | null,
  referenceId: string,
  options: UseErenChargeOptions = {},
): UseErenChargeResult {
  const [state, setState] = useState<ErenChargeState>(IDLE_STATE);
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
    async (input: ErenChargeInput, overrides: Partial<ChargeOptions> = {}): Promise<ChargeResult> => {
      if (eren === null) {
        const error = new ConfigError(
          "ErenPay no está inicializado. Llamá a createErenPay() con las Env Vars configuradas.",
        );
        setState({ status: "FAILED", error });
        throw error;
      }

      const current = latest.current;
      const wallet = overrides.wallet ?? current.wallet;
      if (wallet === undefined) {
        const error = new ConfigError(
          "Falta la wallet. Pasala en useErenCharge({ wallet }) o en charge(input, { wallet }).",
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
        const result = await eren.charge({ ...input, referenceId }, chargeOptions);
        if (mounted.current) {
          setState({ status: "SUCCESS", result });
        }
        return result;
      } catch (caught) {
        const error = caught instanceof ErenError ? caught : mapWalletError(caught);
        if (mounted.current) {
          setState({ status: "FAILED", error });
        }
        throw error;
      }
    },
    [eren, referenceId],
  );

  return {
    ...state,
    configured: eren !== null,
    environment: eren?.environment ?? null,
    isTestnet: eren?.isTestnet ?? false,
    charge,
    reset,
  };
}
