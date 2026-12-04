import type { ZeniChainKey } from "../types";

export interface ChainVariant {
  /** Nombre de la red concreta (ej. "Base Sepolia"). */
  readonly name: string;
  readonly chainId: number;
  readonly defaultRpcUrl: string;
  readonly nativeCurrency: string;
  readonly defaultCurrencies: readonly string[];
}

export interface ChainDefinition {
  readonly key: ZeniChainKey;
  readonly label: string;
  /** Prefijo de las variables de entorno (ej. ZENIPAY_BASE). */
  readonly envPrefix: string;
  readonly mainnet: ChainVariant;
  readonly testnet: ChainVariant;
}

export const CHAIN_KEYS = ["ethereum", "base", "polygon"] as const satisfies readonly ZeniChainKey[];

export const CHAIN_DEFINITIONS: Readonly<Record<ZeniChainKey, ChainDefinition>> = {
  ethereum: {
    key: "ethereum",
    label: "Ethereum",
    envPrefix: "ZENIPAY_ETHEREUM",
    mainnet: {
      name: "Ethereum",
      chainId: 1,
      defaultRpcUrl: "https://eth.llamarpc.com",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "USDT", "ETH"],
    },
    testnet: {
      name: "Sepolia",
      chainId: 11155111,
      defaultRpcUrl: "https://rpc.sepolia.org",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "USDT", "ETH"],
    },
  },
  base: {
    key: "base",
    label: "Base",
    envPrefix: "ZENIPAY_BASE",
    mainnet: {
      name: "Base",
      chainId: 8453,
      defaultRpcUrl: "https://mainnet.base.org",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "ETH"],
    },
    testnet: {
      name: "Base Sepolia",
      chainId: 84532,
      defaultRpcUrl: "https://sepolia.base.org",
      nativeCurrency: "ETH",
      defaultCurrencies: ["USDC", "ETH"],
    },
  },
  polygon: {
    key: "polygon",
    label: "Polygon",
    envPrefix: "ZENIPAY_POLYGON",
    mainnet: {
      name: "Polygon",
      chainId: 137,
      defaultRpcUrl: "https://polygon-rpc.com",
      nativeCurrency: "POL",
      defaultCurrencies: ["USDC", "USDT"],
    },
    testnet: {
      name: "Polygon Amoy",
      chainId: 80002,
      defaultRpcUrl: "https://rpc-amoy.polygon.technology",
      nativeCurrency: "POL",
      defaultCurrencies: ["USDC", "USDT"],
    },
  },
};

export function isChainKey(value: string): value is ZeniChainKey {
  return (CHAIN_KEYS as readonly string[]).includes(value);
}
