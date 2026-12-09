import { CHAIN_DEFINITIONS } from "./config/chains";
import { getConfig, getConfigWarnings } from "./config/env";
import { ConfigNotFoundError } from "./config/errors";
import { InMemoryReferenceStore } from "./payments/idempotency";
import { InMemoryVerificationStore } from "./payments/verificationStore";
import {
  checkPaymentReadiness,
  executeCharge,
  generatePaymentRequest,
} from "./payments/charge";
import { verifyPayment } from "./payments/verify";
import type {
  ChargeOptions,
  ChargeParams,
  ChargeResult,
  PaymentRequestParams,
  VerifyPaymentOptions,
  VerifyPaymentParams,
  ErenChainConfig,
  ErenChainKey,
  ErenChainSwitchSuggestion,
  ErenConfig,
  ErenPay,
  ErenPaymentReadiness,
  ErenPaymentRequest,
  ErenVerificationResult,
  ErenWarning,
} from "./types";

export interface CreateErenPayOptions {
  /** Recibe cada advertencia de configuración (RPC o monedas por defecto). */
  readonly onWarning?: (warning: ErenWarning) => void;
  /** Destino de logs cuando no se provee `onWarning`. Por defecto, `console`. */
  readonly logger?: { warn: (message: string) => void };
  /** Ignora la caché de configuración. Solo para tests. */
  readonly force?: boolean;
}

class ErenPayRuntime implements ErenPay {
  readonly environment;
  readonly isTestnet;
  readonly config;
  readonly safeMode;
  /** Idempotencia por defecto, compartida entre cobros de esta instancia. */
  private readonly store = new InMemoryReferenceStore();
  /** Idempotencia de verificaciones, compartida entre verificaciones de esta instancia. */
  private readonly verificationStore = new InMemoryVerificationStore();

  constructor(config: ErenConfig, safeMode: boolean) {
    this.config = config;
    this.environment = config.environment;
    this.isTestnet = config.isTestnet;
    this.safeMode = safeMode;
  }

  getConfig(): ErenConfig {
    return this.config;
  }

  getChain(key: ErenChainKey): ErenChainConfig {
    const chain = this.config.chains[key];
    if (chain === undefined) {
      const definition = CHAIN_DEFINITIONS[key];
      throw new ConfigNotFoundError(
        `La red ${definition.label} no está habilitada en el entorno "${this.config.environment}". Definí ${definition.envPrefix}_ENABLED=true y ${definition.envPrefix}_WALLET.`,
        { variable: `${definition.envPrefix}_ENABLED` },
      );
    }
    return chain;
  }

  suggestChainSwitch(network: ErenChainKey): ErenChainSwitchSuggestion {
    const chain = this.getChain(network);
    return {
      network,
      chainId: chain.chainId,
      name: chain.name,
      rpcUrl: chain.rpcUrl,
      message: `Para cobrar en ${chain.name} (chainId ${chain.chainId}), cambiá la red de tu wallet a ${chain.name}.`,
    };
  }

  generatePaymentRequest(params: PaymentRequestParams): ErenPaymentRequest {
    return generatePaymentRequest(this.config, params);
  }

  async checkPaymentReadiness(
    params: ChargeParams,
    options: ChargeOptions,
  ): Promise<ErenPaymentReadiness> {
    return checkPaymentReadiness(this.config, params, options);
  }

  async charge(params: ChargeParams, options: ChargeOptions): Promise<ChargeResult> {
    return executeCharge({ config: this.config, store: this.store }, params, options);
  }

  async verifyPayment(
    params: VerifyPaymentParams,
    options: VerifyPaymentOptions = {},
  ): Promise<ErenVerificationResult> {
    const withStore =
      options.store === undefined ? { ...options, store: this.verificationStore } : options;
    return verifyPayment(this.config, params, withStore);
  }
}

/**
 * Punto de entrada del SDK. Lee y valida las Env Vars al inicializar; no
 * acepta configuración en runtime ni consulta red, base de datos o blockchain.
 * Si falta una variable crítica lanza un error y el SDK no arranca.
 */
export function createErenPay(options: CreateErenPayOptions = {}): ErenPay {
  const config = options.force === true ? getConfig({ force: true }) : getConfig();
  const warnings = getConfigWarnings();

  for (const warning of warnings) {
    if (options.onWarning !== undefined) {
      options.onWarning(warning);
    } else {
      (options.logger ?? console).warn(`[erenpay] ${warning.message}`);
    }
  }

  return new ErenPayRuntime(config, warnings.length > 0);
}
