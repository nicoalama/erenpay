import type { ChainFamily, ErenChainKey, ErenTokenInfo } from "../types";

export interface ChainVariant {
  /** Nombre de la red concreta (ej. "Base Sepolia"). */
  readonly name: string;
  readonly chainId: number;
  readonly defaultRpcUrl: string;
  readonly nativeCurrency: string;
  readonly defaultCurrencies: readonly string[];
  /** Base del explorador de la red (sin path final), ej. "https://sepolia.basescan.org". */
  readonly explorerUrl: string;
  /**
   * USDC canónico de esta red cuando fue verificado on-chain (symbol/decimals).
   * Si está ausente, el host debe pasar el token explícitamente.
   */
  readonly knownUsdc?: `0x${string}`;
  /**
   * Confirmaciones mínimas por defecto al verificar en esta red/variante.
   * El host puede override con `minConfirmations` en `verifyPayment()`.
   */
  readonly defaultConfirmations: number;
}

export interface ChainDefinition {
  readonly key: ErenChainKey;
  readonly label: string;
  /** Familia del adaptador que implementa esta red (contrato #54). */
  readonly family: ChainFamily;
  /** Prefijo de las variables de entorno (ej. ERENPAY_BASE). */
  readonly envPrefix: string;
  readonly mainnet: ChainVariant;
  readonly testnet: ChainVariant;
}

export const CHAIN_KEYS = ["ethereum", "base", "polygon", "bsc"] as const satisfies readonly ErenChainKey[];

// Fase actual: solo testnet (decisión del dueño). Las variantes prod quedan
// en el registro sin defaults de token hasta la fase de lanzamiento; en
// testnet, Ethereum y Base tienen USDC verificado y Polygon requiere token
// explícito del host.
export const CHAIN_DEFINITIONS: Readonly<Record<ErenChainKey, ChainDefinition>> = {
  ethereum: {
    key: "ethereum",
    label: "Ethereum",
    family: "evm",
    envPrefix: "ERENPAY_ETHEREUM",
    mainnet: {
      name: "Ethereum",
      chainId: 1,
      defaultRpcUrl: "https://eth.llamarpc.com",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "USDT", "ETH"],
      explorerUrl: "https://etherscan.io",
      defaultConfirmations: 2,
    },
    testnet: {
      name: "Sepolia",
      chainId: 11155111,
      defaultRpcUrl: "https://rpc.sepolia.org",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "USDT", "ETH"],
      explorerUrl: "https://sepolia.etherscan.io",
      knownUsdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      defaultConfirmations: 1,
    },
  },
  base: {
    key: "base",
    label: "Base",
    family: "evm",
    envPrefix: "ERENPAY_BASE",
    mainnet: {
      name: "Base",
      chainId: 8453,
      defaultRpcUrl: "https://mainnet.base.org",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "ETH"],
      explorerUrl: "https://basescan.org",
      defaultConfirmations: 1,
    },
    testnet: {
      name: "Base Sepolia",
      chainId: 84532,
      defaultRpcUrl: "https://sepolia.base.org",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "ETH"],
      explorerUrl: "https://sepolia.basescan.org",
      knownUsdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
      defaultConfirmations: 1,
    },
  },
  polygon: {
    key: "polygon",
    label: "Polygon",
    family: "evm",
    envPrefix: "ERENPAY_POLYGON",
    mainnet: {
      name: "Polygon",
      chainId: 137,
      defaultRpcUrl: "https://polygon-rpc.com",
      nativeCurrency: "POL",
      defaultCurrencies: ["USDC", "USDT"],
      explorerUrl: "https://polygonscan.com",
      defaultConfirmations: 3,
    },
    testnet: {
      name: "Polygon Amoy",
      chainId: 80002,
      defaultRpcUrl: "https://rpc-amoy.polygon.technology",
      nativeCurrency: "POL",
      defaultCurrencies: ["USDC", "USDT"],
      explorerUrl: "https://amoy.polygonscan.com",
      defaultConfirmations: 1,
    },
  },
  bsc: {
    key: "bsc",
    label: "BNB Smart Chain",
    family: "evm",
    envPrefix: "ERENPAY_BSC",
    mainnet: {
      name: "BNB Smart Chain",
      chainId: 56,
      defaultRpcUrl: "https://bsc-dataseed.binance.org",
      nativeCurrency: "BNB",
      defaultCurrencies: ["BNB", "USDC", "USDT"],
      explorerUrl: "https://bscscan.com",
      defaultConfirmations: 3,
    },
    testnet: {
      name: "BSC Testnet (Chapel)",
      chainId: 97,
      defaultRpcUrl: "https://data-seed-prebsc-1-s1.binance.org:8545",
      nativeCurrency: "BNB",
      defaultCurrencies: ["BNB", "USDC", "USDT"],
      explorerUrl: "https://testnet.bscscan.com",
      defaultConfirmations: 1,
    },
  },
};

export function isChainKey(value: string): value is ErenChainKey {
  return (CHAIN_KEYS as readonly string[]).includes(value);
}

/** Variante (mainnet/testnet) de una red según el entorno activo. */
export function getChainVariant(key: ErenChainKey, isTestnet: boolean): ChainVariant {
  const definition = CHAIN_DEFINITIONS[key];
  return isTestnet ? definition.testnet : definition.mainnet;
}

/** URL de una transacción en el explorador de la red/entorno indicado. */
export function explorerTxUrl(key: ErenChainKey, isTestnet: boolean, txHash: string): string {
  return `${getChainVariant(key, isTestnet).explorerUrl}/tx/${txHash}`;
}

/** URL de una dirección en el explorador de la red/entorno indicado. */
export function explorerAddressUrl(key: ErenChainKey, isTestnet: boolean, address: string): string {
  return `${getChainVariant(key, isTestnet).explorerUrl}/address/${address}`;
}

/**
 * USDC por defecto de la red/entorno, solo cuando el contrato fue verificado
 * on-chain. `undefined` si la red aún no tiene uno verificado: en ese caso el
 * host debe pasar `token` explícitamente al cobrar/verificar.
 */
export function getKnownUsdc(key: ErenChainKey, isTestnet: boolean): ErenTokenInfo | undefined {
  const address = getChainVariant(key, isTestnet).knownUsdc;
  return address === undefined ? undefined : { address, decimals: 6 };
}
