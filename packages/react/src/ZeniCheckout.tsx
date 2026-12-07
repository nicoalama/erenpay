import { useState } from "react";
import type { CSSProperties } from "react";
import type {
  ChargeResult,
  ReferenceStore,
  ZeniChainKey,
  ZeniError,
  ZeniPay,
  ZeniRetryOptions,
  ZeniTokenInfo,
  ZeniWallet,
} from "@zenipay/core";
import { useZeniCharge } from "./useZeniCharge";
import { ZeniEnvironmentBadge } from "./ZeniEnvironmentBadge";

export type ZeniCheckoutState =
  | "INITIALIZING"
  | "CONNECT_WALLET"
  | "READY"
  | "CHARGE_PENDING"
  | "SUCCESS"
  | "ERROR";

export interface ZeniCheckoutLabels {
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

export interface ZeniCheckoutProps {
  /** Instancia devuelta por `createZeniPay()`. Puede ser `null` mientras carga. */
  readonly zeni: ZeniPay | null;
  readonly referenceId: string;
  /** Monto en unidades humanas, como string. */
  readonly amount: string;
  readonly currency: string;
  readonly network: ZeniChainKey;
  /** Requerido para ERC-20; omitido para la moneda nativa. */
  readonly token?: ZeniTokenInfo;
  readonly wallet?: ZeniWallet;
  readonly store?: ReferenceStore;
  readonly retry?: ZeniRetryOptions;
  readonly onSuccess?: (result: ChargeResult) => void;
  readonly onError?: (error: ZeniError) => void;
  readonly labels?: Partial<ZeniCheckoutLabels>;
  readonly className?: string;
  readonly style?: CSSProperties;
}

const DEFAULT_LABELS: ZeniCheckoutLabels = {
  title: "Pago con cripto",
  initializing: "Inicializando ZeniPay…",
  connectWallet: "Conectá tu wallet para pagar.",
  pay: "Pagar",
  checking: "Verificando red y saldo…",
  signing: "Revisá tu billetera para firmar la transacción…",
  success: "Pago exitoso",
  error: "No se pudo completar el pago",
  retry: "Reintentar",
};

/**
 * Checkout mínimo y sin estilos obligatorios. Consume `useZeniCharge`, bloquea
 * el cobro sin wallet y refleja red, estados y errores tipados. El host puede
 * pasar `wallet`, `store` y `retry`, o inyectarlos por props.
 */
export function ZeniCheckout(props: ZeniCheckoutProps) {
  const labels = { ...DEFAULT_LABELS, ...props.labels };
  const [attempted, setAttempted] = useState(false);
  const { status, result, error, environment, isTestnet, charge } = useZeniCharge(
    props.zeni,
    props.referenceId,
    {
      ...(props.wallet !== undefined ? { wallet: props.wallet } : {}),
      ...(props.store !== undefined ? { store: props.store } : {}),
      ...(props.retry !== undefined ? { retry: props.retry } : {}),
    },
  );

  const uiState: ZeniCheckoutState =
    props.zeni === null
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
        props.onError?.(caught as ZeniError);
      }
    }
  }

  return (
    <section
      className={props.className}
      style={props.style}
      data-zeni-state={uiState}
      aria-live="polite"
    >
      {environment !== null && (
        <ZeniEnvironmentBadge environment={environment} isTestnet={isTestnet} />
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
