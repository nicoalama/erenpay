import { ConfigInvalidError, ConfigNotFoundError } from "./errors";
import type { EnvSource } from "./env";

/**
 * Configuración de las familias no-EVM (#57 Solana, #66 Tron, #58 Bitcoin/
 * Lightning). Cada familia se habilita con su bloque `ZENIPAY_<RED>_*`, igual
 * que las EVM: la red la declara el `.env`, nunca el checkout. La clave
 * privada jamás pasa por acá: solo dirección pública receptora y endpoint.
 */

export type SolanaCluster = "devnet" | "mainnet-beta";
export type TronNetwork = "nile" | "mainnet";
export type BitcoinNetwork = "testnet" | "mainnet";

export interface SolanaConfig {
  readonly network: "solana";
  readonly cluster: SolanaCluster;
  readonly rpcUrl: string;
  readonly wallet: string;
  readonly currencies: readonly string[];
  readonly explorerUrl: string;
}

export interface TronConfig {
  readonly network: "tron";
  readonly tronNetwork: TronNetwork;
  /** Base del nodo/TronGrid, ej. https://api.trongrid.io o https://nile.trongrid.io */
  readonly nodeUrl: string;
  readonly wallet: string;
  readonly currencies: readonly string[];
  readonly explorerUrl: string;
}

export interface BitcoinConfig {
  readonly network: "bitcoin";
  readonly bitcoinNetwork: BitcoinNetwork;
  /** Base de la API de explorador (Esplora-compatible). */
  readonly explorerApiUrl: string;
  readonly wallet: string;
  readonly currencies: readonly string[];
  readonly explorerUrl: string;
}

export interface LightningConfig {
  readonly network: "lightning";
  readonly currencies: readonly string[];
  /**
   * Sin wallet receptora en `.env`: el host cobra contra su propio nodo o
   * servicio (LND/LNbits) inyectando un executor. Acá solo van monedas.
   */
}

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TRON_ADDRESS = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const BITCOIN_ADDRESS = /^(bc1[a-z0-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|tb1[a-z0-9]{11,71}|[mn2][a-km-zA-HJ-NP-Z1-9]{25,34})$/;

function read(env: EnvSource, name: string): string | undefined {
  const v = env[name]?.trim();
  return v === undefined || v.length === 0 ? undefined : v;
}

function enabled(env: EnvSource, prefix: string): boolean {
  const raw = read(env, `${prefix}_ENABLED`)?.toLowerCase();
  if (raw === undefined || raw === "false" || raw === "0") return false;
  if (raw === "true" || raw === "1") return true;
  throw new ConfigInvalidError(`Valor inválido para ${prefix}_ENABLED: "${raw}". Usá "true" o "false".`, { variable: `${prefix}_ENABLED` });
}

function requireWallet(env: EnvSource, prefix: string, pattern: RegExp, hint: string): string {
  const name = `${prefix}_WALLET`;
  const value = read(env, name);
  if (value === undefined) {
    throw new ConfigNotFoundError(`La red está habilitada (${prefix}_ENABLED=true) pero falta ${name}.`, { variable: name });
  }
  if (!pattern.test(value)) {
    throw new ConfigInvalidError(`Dirección inválida en ${name}: "${value}". ${hint}`, { variable: name });
  }
  return value;
}

function currencies(env: EnvSource, prefix: string, defaults: readonly string[]): readonly string[] {
  const raw = read(env, `${prefix}_CURRENCIES`);
  if (raw === undefined) return defaults;
  const list = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
  return list.length > 0 ? list : defaults;
}

function url(env: EnvSource, prefix: string, suffix: string, fallback: string): string {
  const raw = read(env, `${prefix}_${suffix}`) ?? fallback;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("protocolo");
    let trimmed = raw;
    while (trimmed.endsWith("/")) trimmed = trimmed.slice(0, -1);
    return trimmed;
  } catch {
    throw new ConfigInvalidError(`URL inválida en ${prefix}_${suffix}: "${raw}".`, { variable: `${prefix}_${suffix}` });
  }
}

/** Solana: testnet => devnet, prod => mainnet-beta. Devuelve undefined si no está habilitada. */
export function resolveSolanaConfigFromEnv(env: EnvSource, isTestnet: boolean): SolanaConfig | undefined {
  if (!enabled(env, "ZENIPAY_SOLANA")) return undefined;
  const cluster: SolanaCluster = isTestnet ? "devnet" : "mainnet-beta";
  return {
    network: "solana",
    cluster,
    rpcUrl: url(env, "ZENIPAY_SOLANA", "RPC_URL", isTestnet ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com"),
    wallet: requireWallet(env, "ZENIPAY_SOLANA", BASE58_ADDRESS, "Debe ser una dirección pública base58 de Solana (32–44 caracteres)."),
    currencies: currencies(env, "ZENIPAY_SOLANA", ["SOL", "USDC"]),
    explorerUrl: isTestnet ? "https://devnet.explorer.solana.com" : "https://explorer.solana.com",
  };
}

/** Tron: testnet => Nile, prod => mainnet. */
export function resolveTronConfigFromEnv(env: EnvSource, isTestnet: boolean): TronConfig | undefined {
  if (!enabled(env, "ZENIPAY_TRON")) return undefined;
  return {
    network: "tron",
    tronNetwork: isTestnet ? "nile" : "mainnet",
    nodeUrl: url(env, "ZENIPAY_TRON", "NODE_URL", isTestnet ? "https://nile.trongrid.io" : "https://api.trongrid.io"),
    wallet: requireWallet(env, "ZENIPAY_TRON", TRON_ADDRESS, "Debe ser una dirección Tron (empieza con T, base58)."),
    currencies: currencies(env, "ZENIPAY_TRON", ["TRX", "USDT"]),
    explorerUrl: isTestnet ? "https://nile.tronscan.org" : "https://tronscan.org",
  };
}

/** Bitcoin on-chain: testnet => signet/testnet vía Esplora testnet. */
export function resolveBitcoinConfigFromEnv(env: EnvSource, isTestnet: boolean): BitcoinConfig | undefined {
  if (!enabled(env, "ZENIPAY_BITCOIN")) return undefined;
  return {
    network: "bitcoin",
    bitcoinNetwork: isTestnet ? "testnet" : "mainnet",
    explorerApiUrl: url(env, "ZENIPAY_BITCOIN", "EXPLORER_API_URL", isTestnet ? "https://blockstream.info/testnet/api" : "https://blockstream.info/api"),
    wallet: requireWallet(env, "ZENIPAY_BITCOIN", BITCOIN_ADDRESS, "Debe ser una dirección Bitcoin (legacy, SegWit o bc1…)."),
    currencies: currencies(env, "ZENIPAY_BITCOIN", ["BTC"]),
    explorerUrl: isTestnet ? "https://blockstream.info/testnet" : "https://blockstream.info",
  };
}

/** Lightning: solo habilitación + monedas; el executor lo inyecta el host en código. */
export function resolveLightningConfigFromEnv(env: EnvSource): LightningConfig | undefined {
  if (!enabled(env, "ZENIPAY_LIGHTNING")) return undefined;
  return { network: "lightning", currencies: currencies(env, "ZENIPAY_LIGHTNING", ["BTC"]) };
}

export function solanaExplorerTxUrl(config: SolanaConfig, signature: string): string {
  return `${config.explorerUrl}/tx/${signature}${config.cluster === "devnet" ? "?cluster=devnet" : ""}`;
}
export function tronExplorerTxUrl(config: TronConfig, txid: string): string {
  return `${config.explorerUrl}/#/transaction/${txid}`;
}
export function bitcoinExplorerTxUrl(config: BitcoinConfig, txid: string): string {
  return `${config.explorerUrl}/tx/${txid}`;
}
