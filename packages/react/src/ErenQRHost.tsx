import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { ErenChainKey, ErenPay, ErenTokenInfo } from "@erenpay/core";
import { useErenPaymentRequest } from "./useErenPaymentRequest";
import { ErenEnvironmentBadge } from "./ErenEnvironmentBadge";

export type ErenQRHostState = "INITIALIZING" | "READY" | "ERROR";

export interface ErenQRHostLabels {
  readonly title: string;
  readonly initializing: string;
  readonly instructions: string;
  readonly amountLabel: string;
  readonly uriLabel: string;
  readonly copy: string;
  readonly copied: string;
  readonly copyFailed: string;
  readonly error: string;
}

export interface ErenQRHostProps {
  /** Instancia devuelta por `createErenPay()`. Puede ser `null` mientras carga. */
  readonly eren: ErenPay | null;
  /** Monto en unidades humanas, como string. */
  readonly amount: string;
  readonly currency: string;
  readonly network: ErenChainKey;
  /** Requerido para ERC-20; omitido para la moneda nativa. */
  readonly token?: ErenTokenInfo;
  /** Lado del QR en píxeles. */
  readonly size?: number;
  readonly labels?: Partial<ErenQRHostLabels>;
  readonly onCopy?: (uri: string) => void;
  readonly className?: string;
  readonly style?: CSSProperties;
}

const DEFAULT_LABELS: ErenQRHostLabels = {
  title: "Pagá escaneando este código",
  initializing: "Generando el código de pago…",
  instructions:
    "Escaneá el QR con tu wallet o copiá el código y pegalo en tu billetera. No necesitás conectar nada en esta página.",
  amountLabel: "Total",
  uriLabel: "Código EIP-681",
  copy: "Copiar código",
  copied: "Copiado",
  copyFailed: "No se pudo copiar. Seleccioná el código y copialo a mano.",
  error: "No se pudo generar el código de pago",
};

/**
 * QR de cobro sin wallet conectada. El pagador escanea el código o lo copia
 * para pagar desde su propia billetera. La verificación on-chain no forma
 * parte de este componente.
 */
export function ErenQRHost(props: ErenQRHostProps) {
  const labels = { ...DEFAULT_LABELS, ...props.labels };
  const { status, request, error, copy } = useErenPaymentRequest(props.eren, {
    amount: props.amount,
    currency: props.currency,
    network: props.network,
    ...(props.token !== undefined ? { token: props.token } : {}),
  });
  const [copyState, setCopyState] = useState<"IDLE" | "COPIED" | "FAILED">("IDLE");

  useEffect(() => {
    setCopyState("IDLE");
  }, [request]);

  const onCopy = props.onCopy;
  const handleCopy = useCallback(async (): Promise<void> => {
    const copied = await copy();
    setCopyState(copied ? "COPIED" : "FAILED");
    if (copied && request !== undefined) {
      onCopy?.(request.uri);
    }
  }, [copy, onCopy, request]);

  const uiState: ErenQRHostState =
    props.eren === null ? "INITIALIZING" : status === "ERROR" ? "ERROR" : "READY";

  return (
    <section
      className={props.className}
      style={props.style}
      data-eren-state={uiState}
      aria-live="polite"
    >
      {props.eren !== null && (
        <ErenEnvironmentBadge
          environment={props.eren.environment}
          isTestnet={props.eren.isTestnet}
        />
      )}
      <h2>{labels.title}</h2>

      {uiState === "INITIALIZING" && <p>{labels.initializing}</p>}

      {uiState === "ERROR" && (
        <div role="alert">
          <p>{labels.error}</p>
          {error !== undefined && (
            <p>
              <code>{error.code}</code> {error.message}
            </p>
          )}
        </div>
      )}

      {uiState === "READY" && request !== undefined && (
        <>
          <p>
            {labels.amountLabel}: {request.amount} {request.currency} · {request.network}
          </p>
          <QRCodeSVG value={request.uri} size={props.size ?? 240} level="M" />
          <p>{labels.instructions}</p>
          <p>
            {labels.uriLabel}: <code>{request.uri}</code>
          </p>
          <button type="button" onClick={() => void handleCopy()}>
            {copyState === "COPIED" ? labels.copied : labels.copy}
          </button>
          {copyState === "FAILED" && <p role="alert">{labels.copyFailed}</p>}
        </>
      )}
    </section>
  );
}
