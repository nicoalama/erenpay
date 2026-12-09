export { createErenPay } from "./createErenPay";
export type { CreateErenPayOptions } from "./createErenPay";

export {
  getConfig,
  getConfigWarnings,
  resetConfigCache,
  resolveConfigFromEnv,
} from "./config/env";
export type { EnvSource, GetConfigOptions, ResolvedConfig } from "./config/env";

export {
  CHAIN_DEFINITIONS,
  CHAIN_KEYS,
  explorerAddressUrl,
  explorerTxUrl,
  getChainVariant,
  getKnownUsdc,
  isChainKey,
} from "./config/chains";
export type { ChainDefinition, ChainVariant } from "./config/chains";

export {
  ConfigInvalidError,
  ConfigNotFoundError,
  ErenConfigError,
  ErenNotImplementedError,
} from "./config/errors";
export type { ErenConfigErrorCode, ErenConfigErrorOptions } from "./config/errors";

export { parseAmount, formatAmount } from "./payments/amount";
export {
  buildEip681Uri,
  buildPaymentRequest,
  encodeErc20Transfer,
  isValidTokenAddress,
} from "./payments/request";
export type { BuildEip681UriInput } from "./payments/request";
export { withBackoff } from "./payments/retry";
export { InMemoryReferenceStore, sameReferenceMeta } from "./payments/idempotency";
export type { InMemoryReferenceStoreOptions } from "./payments/idempotency";
export {
  InMemoryVerificationStore,
  sameVerificationMeta,
} from "./payments/verificationStore";
export type { InMemoryVerificationStoreOptions } from "./payments/verificationStore";
export { createJsonRpcClient } from "./payments/rpc";
export type { JsonRpcClientOptions } from "./payments/rpc";
export { verifyPayment } from "./payments/verify";
export {
  preparePayment,
  checkPaymentReadiness,
  executeCharge,
  generatePaymentRequest,
} from "./payments/charge";
export type { PreparedPayment, ChargeContext } from "./payments/charge";
export {
  ChainMismatchError,
  ConfigError,
  IdempotencyError,
  InsufficientFundsError,
  InvalidAmountError,
  InvalidReferenceError,
  InvalidTokenError,
  InvalidTransactionHashError,
  InvalidVerificationParamsError,
  MissingTokenError,
  NetworkError,
  TransactionError,
  UnknownWalletError,
  UnsupportedCurrencyError,
  UserRejectionError,
  ErenError,
  mapWalletError,
} from "./payments/errors";
export type { ErenErrorCode, ErenErrorType } from "./payments/errors";

export type * from "./types";

export {
  resolveBitcoinConfigFromEnv,
  resolveLightningConfigFromEnv,
  resolveSolanaConfigFromEnv,
  resolveTronConfigFromEnv,
  bitcoinExplorerTxUrl,
  solanaExplorerTxUrl,
  tronExplorerTxUrl,
} from "./config/nonEvm";
export type {
  BitcoinConfig,
  BitcoinNetwork,
  LightningConfig,
  SolanaCluster,
  SolanaConfig,
  TronConfig,
  TronNetwork,
} from "./config/nonEvm";
export {
  SolanaAdapter,
  createSolanaAdapter,
  buildSolanaPayUri,
} from "./adapters/solana";
export type {
  SolanaChargeParams,
  SolanaChargeResult,
  SolanaConfirmationLevel,
  SolanaTransferPayload,
  SolanaWalletAdapter,
} from "./adapters/solana";
export {
  TronAdapter,
  createTronAdapter,
  createTronGridClient,
  normalizeTronAddress,
} from "./adapters/tron";
export type {
  TronChargeParams,
  TronChargeResult,
  TronNodeClient,
  TronTransaction,
  TronTransactionInfo,
  TronTransferPayload,
  TronWalletAdapter,
} from "./adapters/tron";
export {
  BitcoinAdapter,
  createBitcoinAdapter,
  createEsploraClient,
  buildBip21Uri,
} from "./adapters/bitcoin";
export type {
  BitcoinExplorerClient,
  BitcoinPaymentRequest,
  BitcoinTx,
} from "./adapters/bitcoin";
export {
  LightningAdapter,
  createLightningAdapter,
  createLnbitsExecutor,
} from "./adapters/lightning";
export type {
  LightningExecutor,
  LightningInvoice,
  LightningLookup,
  LightningPaymentRequest,
} from "./adapters/lightning";
