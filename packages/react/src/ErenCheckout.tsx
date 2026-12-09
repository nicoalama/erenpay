import { useState } from "react";
import type { CSSProperties } from "react";
import type {
  ChargeResult,
  ReferenceStore,
  ErenChainKey,
  ErenError,
  ErenPay,
  ErenRetryOptions,
  ErenTokenInfo,
  ErenWallet,
} from "@erenpay/core";
import { useErenCharge } from "./useErenCharge";
import { ErenEnvironmentBadge } from "./ErenEnvironmentBadge";

export type ErenCheckoutState =
  | "INITIALIZING"
  | "CONNECT_WALLET"
  | "READY"
  | "CHARGE_PENDING"
  | "SUCCESS"
  | "ERROR";

export interface ErenCheckoutLabels {
  readonly title: string;
  readonly initializing: string;
  readonly connectWallet: string;
  readonly pay: string;
  readonly checking: string;
  readonly signing: string;
  readonly success: string;
  readonly error: string;
  readonly retry: string;
}

export interface ErenCheckoutProps {
  /** Instancia devuelta por `createErenPay()`. Puede ser `null` mientras carga. */
  readonly eren: ErenPay | null;
  readonly referenceId: string;
  /** Monto en unidades humanas, como string. */
  readonly amount: string;
  readonly currency: string;
  readonly network: ErenChainKey;
  /** Requerido para ERC-20; omitido para la moneda nativa. */
  readonly token?: ErenTokenInfo;
  readonly wallet?: ErenWallet;
  readonly store?: ReferenceStore;
  readonly retry?: ErenRetryOptions;
  readonly onSuccess?: (result: ChargeResult) => void;
  readonly onError?: (error: ErenError) => void;
  readonly labels?: Partial<ErenCheckoutLabels>;
  readonly className?: string;
  readonly style?: CSSProperties;
}

const DEFAULT_LABELS: ErenCheckoutLabels = {
  title: "Pago con cripto",
  initializing: "Inicializando ErenPay…",
  connectWallet: "Conectá tu wallet para pagar.",
  pay: "Pagar",
  checking: "Verificando red y saldo…",
  signing: "Revisá tu billetera para firmar la transacción…",
  success: "Pago exitoso",
  error: "No se pudo completar el pago",
  retry: "Reintentar",
};

/**
 * Checkout mínimo y sin estilos obligatorios. Consume `useErenCharge`, bloquea
 * el cobro sin wallet y refleja red, estados y errores tipados. El host puede
 * pasar `wallet`, `store` y `retry`, o inyectarlos por props.
 */
export function ErenCheckout(props: ErenCheckoutProps) {
  const labels = { ...DEFAULT_LABELS, ...props.labels };
  const [attempted, setAttempted] = useState(false);
  const { status, result, error, environment, isTestnet, charge } = useErenCharge(
    props.eren,
    props.referenceId,
    {
      ...(props.wallet !== undefined ? { wallet: props.wallet } : {}),
      ...(props.store !== undefined ? { store: props.store } : {}),
      ...(props.retry !== undefined ? { retry: props.retry } : {}),
    },
  );

  const uiState: ErenCheckoutState =
    props.eren === null
      ? "INITIALIZING"
      : props.wallet === undefined
        ? "CONNECT_WALLET"
        : status === "SUCCESS"
          ? "SUCCESS"
          : status === "FAILED" && attempted
            ? "ERROR"
            : status === "LOADING" || status === "READY" || status === "PENDING_SIGNATURE"
              ? "CHARGE_PENDING"
              : "READY";

  async function handlePay(): Promise<void> {
    setAttempted(true);
    try {
      const payment = await charge({
        amount: props.amount,
        currency: props.currency,
        network: props.network,
        ...(props.token !== undefined ? { token: props.token } : {}),
      });
      props.onSuccess?.(payment);
    } catch (caught) {
      if (caught instanceof Error) {
        props.onError?.(caught as ErenError);
      }
    }
  }

  return (
    <section
      className={props.className}
      style={props.style}
      data-eren-state={uiState}
      aria-live="polite"
    >
      {environment !== null && (
        <ErenEnvironmentBadge environment={environment} isTestnet={isTestnet} />
      )}
      <h2>{labels.title}</h2>
      <p>
        {props.amount} {props.currency} · {props.network}
      </p>

      {uiState === "INITIALIZING" && <p>{labels.initializing}</p>}

      {uiState === "CONNECT_WALLET" && (
        <>
          <p>{labels.connectWallet}</p>
          <button type="button" disabled>
            {labels.pay}
          </button>
        </>
      )}

      {uiState === "READY" && (
        <button type="button" onClick={() => void handlePay()}>
          {labels.pay} {props.amount} {props.currency}
        </button>
      )}

      {uiState === "CHARGE_PENDING" && (
        <p>{status === "PENDING_SIGNATURE" ? labels.signing : labels.checking}</p>
      )}

      {uiState === "SUCCESS" && result !== undefined && (
        <div>
          <p>{labels.success}</p>
          <code>{result.hash}</code>
        </div>
      )}

      {uiState === "ERROR" && (
        <div role="alert">
          <p>{labels.error}</p>
          {error !== undefined && (
            <p>
              <code>{error.code}</code> {error.message}
            </p>
          )}
          <button type="button" onClick={() => void handlePay()}>
            {labels.retry}
          </button>
        </div>
      )}
    </section>
  );
}
