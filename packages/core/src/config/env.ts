import type {
  ErenChainConfig,
  ErenChainKey,
  ErenConfig,
  ErenEnvironment,
  ErenWarning,
} from "../types";
import { CHAIN_DEFINITIONS, CHAIN_KEYS, isChainKey } from "./chains";
import { ConfigInvalidError, ConfigNotFoundError } from "./errors";
import {
  zEnvironmentSchema,
  zRpcUrlSchema,
  zWalletSchema,
  zErenConfigSchema,
} from "./schema";

export type EnvSource = Readonly<Record<string, string | undefined>>;

export interface ResolvedConfig {
  readonly config: ErenConfig;
  readonly warnings: readonly ErenWarning[];
}

export interface GetConfigOptions {
  /** Fuente alternativa a `process.env` (tests o validación en build). */
  readonly env?: EnvSource;
  /** Ignora la caché en memoria y vuelve a leer las variables. */
  readonly force?: boolean;
}

const CACHE: { config?: ErenConfig; warnings: readonly ErenWarning[] } = { warnings: [] };

function readRaw(env: EnvSource, name: string): string | undefined {
  const raw = env[name];
  if (raw === undefined) {
    return undefined;
  }
  const value = raw.trim();
  return value.length === 0 ? undefined : value;
}

function requireVar(env: EnvSource, name: string, hint?: string): string {
  const value = readRaw(env, name);
  if (value === undefined) {
    throw new ConfigNotFoundError(
      `Falta la variable de entorno ${name}.${hint ? ` ${hint}` : ""}`,
      { variable: name },
    );
  }
  return value;
}

function parseBoolean(env: EnvSource, name: string): boolean | undefined {
  const value = readRaw(env, name)?.toLowerCase();
  if (value === undefined) {
    return undefined;
  }
  if (value === "true" || value === "1") {
    return true;
  }
  if (value === "false" || value === "0") {
    return false;
  }
  throw new ConfigInvalidError(
    `Valor inválido para ${name}: "${value}". Usá "true" o "false".`,
    { variable: name },
  );
}

function parseList(env: EnvSource, name: string): readonly string[] | undefined {
  const value = readRaw(env, name);
  if (value === undefined) {
    return undefined;
  }
  const items = [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
  return items.length > 0 ? items : undefined;
}

function parseWallet(name: string, value: string): `0x${string}` {
  const result = zWalletSchema.safeParse(value);
  if (!result.success) {
    throw new ConfigInvalidError(
      `Valor inválido para ${name}: "${value}". ${result.error.issues[0]?.message ?? ""}`.trim(),
      { variable: name, issues: result.error.issues.map((issue) => issue.message) },
    );
  }
  return result.data as `0x${string}`;
}

function parseRpcUrl(name: string, value: string): string {
  const result = zRpcUrlSchema.safeParse(value);
  if (!result.success) {
    throw new ConfigInvalidError(
      `Valor inválido para ${name}: "${value}". ${result.error.issues[0]?.message ?? ""}`.trim(),
      { variable: name, issues: result.error.issues.map((issue) => issue.message) },
    );
  }
  return result.data;
}

function parseEnvironment(env: EnvSource): ErenEnvironment {
  const raw = requireVar(
    env,
    "ERENPAY_ENV",
    'Valores válidos: "testnet" o "prod".',
  );
  const result = zEnvironmentSchema.safeParse(raw.toLowerCase());
  if (!result.success) {
    throw new ConfigInvalidError(
      `Valor inválido para ERENPAY_ENV: "${raw}". Usá "testnet" o "prod".`,
      { variable: "ERENPAY_ENV" },
    );
  }
  return result.data;
}

function freezeConfig(config: ErenConfig): ErenConfig {
  for (const chain of Object.values(config.chains)) {
    if (chain === undefined) {
      continue;
    }
    Object.freeze(chain.currencies);
    Object.freeze(chain);
  }
  Object.freeze(config.chains);
  Object.freeze(config.enabledChains);
  return Object.freeze(config);
}

/**
 * Mapea y valida un conjunto de variables de entorno a `ErenConfig`.
 * No lee `process.env` ni usa caché: es la función pura que usan `getConfig()`,
 * los tests y la validación en tiempo de build.
 */
export function resolveConfigFromEnv(env: EnvSource): ResolvedConfig {
  const environment = parseEnvironment(env);
  const isTestnet = environment === "testnet";

  const chains: Partial<Record<ErenChainKey, ErenChainConfig>> = {};
  const warnings: ErenWarning[] = [];
  const enabledChains: ErenChainKey[] = [];

  for (const key of CHAIN_KEYS) {
    const definition = CHAIN_DEFINITIONS[key];
    const variant = isTestnet ? definition.testnet : definition.mainnet;
    const enabled = parseBoolean(env, `${definition.envPrefix}_ENABLED`) ?? false;

    if (!enabled) {
      continue;
    }

    const walletVar = `${definition.envPrefix}_WALLET`;
    const rpcVar = `${definition.envPrefix}_RPC_URL`;
    const currenciesVar = `${definition.envPrefix}_CURRENCIES`;

    const walletRaw = readRaw(env, walletVar);
    if (walletRaw === undefined) {
      throw new ConfigNotFoundError(
        `La red ${definition.label} está habilitada (${definition.envPrefix}_ENABLED=true) pero falta ${walletVar}.`,
        { variable: walletVar },
      );
    }
    const wallet = parseWallet(walletVar, walletRaw);

    const rpcRaw = readRaw(env, rpcVar);
    let rpcUrl: string;
    if (rpcRaw === undefined) {
      rpcUrl = variant.defaultRpcUrl;
      warnings.push({
        code: "RPC_FALLBACK",
        variable: rpcVar,
        message: `${rpcVar} no está definida; se usa el RPC público ${rpcUrl} para ${variant.name}.`,
      });
    } else {
      rpcUrl = parseRpcUrl(rpcVar, rpcRaw);
    }

    const currenciesRaw = parseList(env, currenciesVar);
    let currencies: readonly string[];
    if (currenciesRaw === undefined) {
      currencies = variant.defaultCurrencies;
      warnings.push({
        code: "CURRENCIES_FALLBACK",
        variable: currenciesVar,
        message: `${currenciesVar} no está definida; se usan las monedas por defecto (${currencies.join(", ")}).`,
      });
    } else {
      currencies = currenciesRaw;
    }

    chains[key] = {
      key,
      name: variant.name,
      chainId: variant.chainId,
      rpcUrl,
      wallet,
      nativeCurrency: variant.nativeCurrency,
      currencies,
      enabled: true,
    };
    enabledChains.push(key);
  }

  if (enabledChains.length === 0) {
    const prefixes = CHAIN_KEYS.map((key) => `${CHAIN_DEFINITIONS[key].envPrefix}_ENABLED`);
    throw new ConfigNotFoundError(
      `No hay ninguna red habilitada. Definí al menos una con ${prefixes.join(", ")} en "true".`,
      { issues: prefixes },
    );
  }

  const defaultChainRaw = readRaw(env, "ERENPAY_DEFAULT_CHAIN")?.toLowerCase();
  let defaultChain: ErenChainKey;
  if (defaultChainRaw === undefined) {
    defaultChain = enabledChains[0] as ErenChainKey;
  } else if (!isChainKey(defaultChainRaw)) {
    throw new ConfigInvalidError(
      `Valor inválido para ERENPAY_DEFAULT_CHAIN: "${defaultChainRaw}". Valores válidos: ${CHAIN_KEYS.join(", ")}.`,
      { variable: "ERENPAY_DEFAULT_CHAIN" },
    );
  } else if (!enabledChains.includes(defaultChainRaw)) {
    throw new ConfigInvalidError(
      `ERENPAY_DEFAULT_CHAIN apunta a "${defaultChainRaw}", pero esa red no está habilitada (${CHAIN_DEFINITIONS[defaultChainRaw].envPrefix}_ENABLED).`,
      { variable: "ERENPAY_DEFAULT_CHAIN" },
    );
  } else {
    defaultChain = defaultChainRaw;
  }

  const config: ErenConfig = {
    environment,
    isTestnet,
    chains,
    enabledChains,
    defaultChain,
  };

  const validation = zErenConfigSchema.safeParse(config);
  if (!validation.success) {
    throw new ConfigInvalidError(
      "La configuración resultante no pasó la validación del esquema ErenConfig.",
      { issues: validation.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) },
    );
  }

  return { config: freezeConfig(config), warnings };
}

function getProcessEnv(): EnvSource {
  if (typeof process === "undefined" || process.env === undefined) {
    throw new ConfigNotFoundError(
      "No hay process.env disponible. getConfig() debe ejecutarse en el servidor o en un bundler que inyecte las variables de entorno.",
    );
  }
  return process.env;
}

/**
 * Única fuente de verdad de la configuración. Lee las Env Vars, las valida y
 * cachea el resultado: la configuración es inmutable durante la vida del proceso.
 */
export function getConfig(options: GetConfigOptions = {}): ErenConfig {
  if (!options.force && CACHE.config !== undefined) {
    return CACHE.config;
  }

  const env = options.env ?? getProcessEnv();
  const { config, warnings } = resolveConfigFromEnv(env);
  CACHE.config = config;
  CACHE.warnings = warnings;
  return config;
}

/** Advertencias de la última resolución (por ejemplo, RPC público por defecto). */
export function getConfigWarnings(): readonly ErenWarning[] {
  return CACHE.warnings;
}

/** Limpia la caché. Solo para tests o validaciones explícitas en build. */
export function resetConfigCache(): void {
  delete CACHE.config;
  CACHE.warnings = [];
}
