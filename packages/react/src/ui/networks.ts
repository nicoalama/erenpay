/**
 * Client-safe mirror of the SDK core chain registry (`@erenpay/core`).
 *
 * Only public values live here: chain ids, explorer URLs and the USDC
 * contracts verified on-chain (symbol USDC, 6 decimals). RPC endpoints and
 * token overrides come from NEXT_PUBLIC_* env vars or these public defaults;
 * server credentials (ERENPAY_*_RPC_URL with API keys) are never forwarded
 * to the browser.
 */

export type WebEnvironment = "testnet" | "prod";
export type WebNetworkKey = "ethereum" | "base" | "polygon" | "bsc";

export interface WebNetworkVariant {
  readonly name: string;
  readonly chainId: number;
  readonly explorerUrl: string;
  /** Circle USDC contract, only when verified on-chain for this variant. */
  readonly knownUsdcToken?: string;
  readonly defaultRpcUrl: string;
  readonly nativeSymbol: string;
}

export interface WebNetworkDescriptor {
  readonly key: WebNetworkKey;
  readonly variants: Record<WebEnvironment, WebNetworkVariant>;
}

export const WEB_NETWORKS: readonly WebNetworkDescriptor[] = [
  {
    key: "ethereum",
    variants: {
      prod: {
        name: "Ethereum",
        chainId: 1,
        explorerUrl: "https://etherscan.io",
        defaultRpcUrl: "https://ethereum-rpc.publicnode.com",
        nativeSymbol: "ETH",
      },
      testnet: {
        name: "Sepolia",
        chainId: 11155111,
        explorerUrl: "https://sepolia.etherscan.io",
        knownUsdcToken: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
        defaultRpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
        nativeSymbol: "ETH",
      },
    },
  },
  {
    key: "base",
    variants: {
      prod: {
        name: "Base",
        chainId: 8453,
        explorerUrl: "https://basescan.org",
        defaultRpcUrl: "https://mainnet.base.org",
        nativeSymbol: "ETH",
      },
      testnet: {
        name: "Base Sepolia",
        chainId: 84532,
        explorerUrl: "https://sepolia.basescan.org",
        knownUsdcToken: "0x036CbD53842c5426634e7929541eC2318f3dCF7e5",
        defaultRpcUrl: "https://sepolia.base.org",
        nativeSymbol: "ETH",
      },
    },
  },
  {
    key: "polygon",
    variants: {
      prod: {
        name: "Polygon",
        chainId: 137,
        explorerUrl: "https://polygonscan.com",
        defaultRpcUrl: "https://polygon-rpc.com",
        nativeSymbol: "POL",
      },
      testnet: {
        name: "Polygon Amoy",
        chainId: 80002,
        explorerUrl: "https://amoy.polygonscan.com",
        defaultRpcUrl: "https://polygon-amoy-bor-rpc.publicnode.com",
        nativeSymbol: "POL",
      },
    },
  },
  {
    key: "bsc",
    variants: {
      prod: {
        name: "BNB Smart Chain",
        chainId: 56,
        explorerUrl: "https://bscscan.com",
        defaultRpcUrl: "https://bsc-dataseed.binance.org",
        nativeSymbol: "BNB",
      },
      testnet: {
        name: "BSC Testnet (Chapel)",
        chainId: 97,
        explorerUrl: "https://testnet.bscscan.com",
        defaultRpcUrl: "https://data-seed-prebsc-1-s1.binance.org:8545",
        nativeSymbol: "BNB",
      },
    },
  },
] as const;

export function getWebNetwork(key: WebNetworkKey): WebNetworkDescriptor {
  const found = WEB_NETWORKS.find((n) => n.key === key);
  if (!found) throw new Error(`Unknown network: ${key}`);
  return found;
}

export function getWebVariant(key: WebNetworkKey, env: WebEnvironment): WebNetworkVariant {
  return getWebNetwork(key).variants[env];
}

export function webExplorerTxUrl(key: WebNetworkKey, env: WebEnvironment, txHash: string): string {
  return `${getWebVariant(key, env).explorerUrl}/tx/${txHash}`;
}

export function webExplorerAddressUrl(key: WebNetworkKey, env: WebEnvironment, address: string): string {
  return `${getWebVariant(key, env).explorerUrl}/address/${address}`;
}

/** Public RPC overrides per network. Statically referenced so Next inlines them. */
const PUBLIC_RPC_BY_KEY: Record<WebNetworkKey, string | undefined> = {
  ethereum:
    process.env.NEXT_PUBLIC_ERENPAY_ETHEREUM_RPC_URL ??
    process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL,
  base: process.env.NEXT_PUBLIC_ERENPAY_BASE_RPC_URL,
  polygon: process.env.NEXT_PUBLIC_ERENPAY_POLYGON_RPC_URL,
  bsc: process.env.NEXT_PUBLIC_ERENPAY_BSC_RPC_URL,
};

export function resolveWebRpcUrl(key: WebNetworkKey, env: WebEnvironment): string {
  return PUBLIC_RPC_BY_KEY[key] ?? getWebVariant(key, env).defaultRpcUrl;
}

/** Public USDC overrides per network. Statically referenced so Next inlines them. */
const PUBLIC_USDC_BY_KEY: Record<WebNetworkKey, string | undefined> = {
  ethereum: process.env.NEXT_PUBLIC_ERENPAY_ETHEREUM_USDC_TOKEN,
  base: process.env.NEXT_PUBLIC_ERENPAY_BASE_USDC_TOKEN,
  polygon: process.env.NEXT_PUBLIC_ERENPAY_POLYGON_USDC_TOKEN,
  bsc: process.env.NEXT_PUBLIC_ERENPAY_BSC_USDC_TOKEN,
};

export function resolveWebUsdcToken(key: WebNetworkKey, env: WebEnvironment): string | undefined {
  return PUBLIC_USDC_BY_KEY[key] ?? getWebVariant(key, env).knownUsdcToken;
}

/** Network enabled on the server (ERENPAY_<RED>_WALLET defined) and its wallet. */
export interface EnabledWebNetwork {
  readonly key: WebNetworkKey;
  readonly wallet: string;
}

/**
 * Familias no-EVM (#62): espejo cliente de los adaptadores del core
 * (`@erenpay/core/solana|tron|bitcoin|lightning`). Solo datos públicos:
 * exploradores, etiquetas de entorno y el esquema de URI de pago de cada
 * familia. El cobro en sí lo hace el adapter del SDK con la wallet/executor
 * que inyecta el host (el playground todavía no monta wallets no-EVM).
 */
export type WebNonEvmKey = "solana" | "tron" | "bitcoin" | "lightning";

export interface WebNonEvmDescriptor {
  readonly key: WebNonEvmKey;
  readonly family: WebNonEvmKey;
  readonly label: string;
  readonly testnetLabel: string;
  readonly nativeSymbol: string;
  /** Tokens que el host suele habilitar; el contrato/mint+decimales los aporta el host. */
  readonly defaultTokens: readonly string[];
  readonly qrScheme: string;
  readonly testnetExplorerUrl: string;
  readonly prodExplorerUrl: string;
  /** Quién firma: wallet del usuario, wallet externa (QR) o executor del host. */
  readonly signer: "user-wallet" | "external-wallet" | "host-executor";
}

export const WEB_NON_EVM_NETWORKS: readonly WebNonEvmDescriptor[] = [
  {
    key: "solana",
    family: "solana",
    label: "Solana",
    testnetLabel: "Devnet",
    nativeSymbol: "SOL",
    defaultTokens: ["SOL", "USDC"],
    qrScheme: "solana:",
    testnetExplorerUrl: "https://devnet.explorer.solana.com",
    prodExplorerUrl: "https://explorer.solana.com",
    signer: "user-wallet",
  },
  {
    key: "tron",
    family: "tron",
    label: "Tron",
    testnetLabel: "Nile",
    nativeSymbol: "TRX",
    defaultTokens: ["TRX", "USDT"],
    qrScheme: "tron:",
    testnetExplorerUrl: "https://nile.tronscan.org",
    prodExplorerUrl: "https://tronscan.org",
    signer: "user-wallet",
  },
  {
    key: "bitcoin",
    family: "bitcoin",
    label: "Bitcoin",
    testnetLabel: "Testnet",
    nativeSymbol: "BTC",
    defaultTokens: ["BTC"],
    qrScheme: "bitcoin:",
    testnetExplorerUrl: "https://blockstream.info/testnet",
    prodExplorerUrl: "https://blockstream.info",
    signer: "external-wallet",
  },
  {
    key: "lightning",
    family: "lightning",
    label: "Lightning",
    testnetLabel: "Testnet (vía executor)",
    nativeSymbol: "BTC",
    defaultTokens: ["BTC"],
    qrScheme: "lightning:",
    testnetExplorerUrl: "https://blockstream.info/testnet",
    prodExplorerUrl: "https://blockstream.info",
    signer: "host-executor",
  },
];

export function getWebNonEvmNetwork(key: WebNonEvmKey): WebNonEvmDescriptor {
  const found = WEB_NON_EVM_NETWORKS.find((n) => n.key === key);
  if (found === undefined) throw new Error(`Red no-EVM desconocida: ${key}`);
  return found;
}

/** Link al explorador de una operación no-EVM (Solana agrega ?cluster= en devnet). */
export function webNonEvmExplorerTxUrl(key: WebNonEvmKey, env: WebEnvironment, reference: string): string {
  const descriptor = getWebNonEvmNetwork(key);
  const base = env === "testnet" ? descriptor.testnetExplorerUrl : descriptor.prodExplorerUrl;
  if (key === "solana") return `${base}/tx/${reference}${env === "testnet" ? "?cluster=devnet" : ""}`;
  if (key === "tron") return `${base}/#/transaction/${reference}`;
  return `${base}/tx/${reference}`;
}

/** URI de pago (QR) por familia, espejo de los builders del core. */
export function buildWebPaymentUri(
  key: WebNonEvmKey,
  input: { recipient: string; amount: string; token?: string },
): string {
  const descriptor = getWebNonEvmNetwork(key);
  switch (key) {
    case "solana": {
      const params = new URLSearchParams({ amount: input.amount });
      if (input.token !== undefined) params.set("spl-token", input.token);
      return `${descriptor.qrScheme}${input.recipient}?${params.toString()}`;
    }
    case "bitcoin":
      return `${descriptor.qrScheme}${input.recipient}?amount=${input.amount}`;
    case "lightning":
      return `${descriptor.qrScheme}${input.recipient}`;
    case "tron":
      return `${descriptor.qrScheme}${input.recipient}?amount=${input.amount}${input.token !== undefined ? `&token=${input.token}` : ""}`;
  }
}
