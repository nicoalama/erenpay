import type { CSSProperties } from "react";
import type { ErenEnvironment } from "@erenpay/core";

export interface ErenEnvironmentBadgeLabels {
  readonly dev: string;
  readonly testnet: string;
  readonly prod: string;
}

export interface ErenEnvironmentBadgeProps {
  /** `dev` se acepta por compatibilidad con hosts que aún lo pasan; el core solo emite testnet/prod. */
  readonly environment: ErenEnvironment | "dev";
  /** Si se omite, se deriva del entorno: dev y testnet son redes de prueba. */
  readonly isTestnet?: boolean;
  readonly labels?: Partial<ErenEnvironmentBadgeLabels>;
  readonly className?: string;
  readonly style?: CSSProperties;
}

const DEFAULT_LABELS: ErenEnvironmentBadgeLabels = {
  dev: "DEV MODE · Transacciones de prueba",
  testnet: "TESTNET · Transacciones de prueba",
  prod: "Producción",
};

const BASE_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.4em",
  padding: "0.35em 0.7em",
  borderRadius: "999px",
  fontSize: "0.8em",
  fontWeight: 600,
  lineHeight: 1.2,
};

const TESTNET_STYLE: CSSProperties = {
  ...BASE_STYLE,
  color: "#7c2d12",
  background: "#ffedd5",
  border: "1px solid #f59e0b",
};

const PROD_STYLE: CSSProperties = {
  ...BASE_STYLE,
  color: "#374151",
  background: "#f3f4f6",
  border: "1px solid #d1d5db",
};

/**
 * Indicador read-only del ambiente. En dev/testnet usa color de advertencia y
 * un ícono; en producción queda neutro. No lee configuración por su cuenta:
 * recibe el entorno ya validado por `getConfig()`.
 */
export function ErenEnvironmentBadge(props: ErenEnvironmentBadgeProps) {
  const labels = { ...DEFAULT_LABELS, ...props.labels };
  const isTestnet = props.isTestnet ?? props.environment !== "prod";
  const label = labels[props.environment];

  return (
    <div
      role="status"
      aria-label={isTestnet ? `Ambiente de prueba: ${label}` : `Ambiente: ${label}`}
      data-eren-environment={props.environment}
      data-eren-risk={isTestnet ? "true" : "false"}
      className={props.className}
      style={{ ...(isTestnet ? TESTNET_STYLE : PROD_STYLE), ...props.style }}
    >
      {isTestnet && <span aria-hidden="true">⚠</span>}
      <span>{label}</span>
    </div>
  );
}
