export type ErenConfigErrorCode = "CONFIG_MISSING" | "CONFIG_INVALID";

export interface ErenConfigErrorOptions {
  /** Variable de entorno exacta que causó el error, si aplica. */
  readonly variable?: string;
  /** Detalle adicional por cada valor inválido. */
  readonly issues?: readonly string[];
}

/**
 * Error base de configuración. `code` permite distinguir una variable ausente
 * de una presente pero inválida, sin parsear el mensaje.
 */
export class ErenConfigError extends Error {
  readonly code: ErenConfigErrorCode;
  readonly variable?: string;
  readonly issues: readonly string[];

  constructor(code: ErenConfigErrorCode, message: string, options: ErenConfigErrorOptions = {}) {
    super(message);
    this.name = "ErenConfigError";
    this.code = code;
    this.issues = options.issues ?? [];
    if (options.variable !== undefined) {
      this.variable = options.variable;
    }
  }
}

/** Falta una variable obligatoria (o no hay ninguna red habilitada). */
export class ConfigNotFoundError extends ErenConfigError {
  constructor(message: string, options: ErenConfigErrorOptions = {}) {
    super("CONFIG_MISSING", message, options);
    this.name = "ConfigNotFoundError";
  }
}

/** La variable existe pero su valor no cumple el formato esperado. */
export class ConfigInvalidError extends ErenConfigError {
  constructor(message: string, options: ErenConfigErrorOptions = {}) {
    super("CONFIG_INVALID", message, options);
    this.name = "ConfigInvalidError";
  }
}

/** Función reservada para una fase posterior. */
export class ErenNotImplementedError extends Error {
  readonly code = "NOT_IMPLEMENTED";
  readonly feature: string;
  readonly issue: string;

  constructor(feature: string, issue: string) {
    super(`${feature} todavía no está implementado (issue ${issue}).`);
    this.name = "ErenNotImplementedError";
    this.feature = feature;
    this.issue = issue;
  }
}
