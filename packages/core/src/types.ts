export type ZeniEnvironment = "testnet" | "prod";

export type ZeniChainKey = "ethereum" | "base" | "polygon" | "bsc";

/** Símbolo de la moneda (ej. "USDC", "ETH"). */
export type ZeniCurrency = string;

export interface ZeniChainConfig {
  readonly key: ZeniChainKey;
  /** Nombre de la red concreta que se usará según el entorno (ej. "Base Sepolia" o "Base"). */
  readonly name: string;
  readonly chainId: number;
  readonly rpcUrl: string;
  /** Wallet receptora. Los fondos van directo acá: no hay custodia. */
  readonly wallet: `0x${string}`;
  /** Moneda nativa de la red (ETH en Ethereum/Base, POL en Polygon). */
  readonly nativeCurrency: ZeniCurrency;
  readonly currencies: readonly ZeniCurrency[];
  readonly enabled: boolean;
}

export interface ZeniConfig {
  readonly environment: ZeniEnvironment;
  /** true solo en testnet; false en prod. */
  readonly isTestnet: boolean;
  /** Solo contiene las redes habilitadas; una red deshabilitada no expone wallet. */
  readonly chains: Readonly<Partial<Record<ZeniChainKey, ZeniChainConfig>>>;
  readonly enabledChains: readonly ZeniChainKey[];
  readonly defaultChain: ZeniChainKey;
}

export type ZeniWarningCode = "RPC_FALLBACK" | "CURRENCIES_FALLBACK" | "SAFE_MODE";

export interface ZeniWarning {
  readonly code: ZeniWarningCode;
  /** Variable de entorno o red involucrada. */
  readonly variable: string;
  readonly message: string;
}

/** Token ERC-20 que el host pasa al cobrar (dirección y decimales). */
export interface ZeniTokenInfo {
  readonly address: `0x${string}`;
  readonly decimals: number;
}

export interface ZeniTransactionRequest {
  readonly to: `0x${string}`;
  readonly value: bigint;
  readonly data?: `0x${string}`;
}

/** Adaptador mínimo de wallet. El host lo implementa con wagmi, viem o su propio provider. */
export interface ZeniWallet {
  getChainId(): Promise<number>;
  sendTransaction(transaction: ZeniTransactionRequest): Promise<`0x${string}`>;
  getBalance?(): Promise<bigint>;
  getTokenBalance?(token: `0x${string}`): Promise<bigint>;
}

/**
 * Familia de cadena (#54). El registro declara una por red; cada familia
 * tiene su adaptador y su propio contrato de wallet/executor.
 */
export type ChainFamily = "evm" | "solana" | "tron" | "bitcoin" | "lightning";

/** Parámetros agnósticos a la familia para armar una transferencia. */
export interface PrepareTransferParams {
  readonly network: string;
  readonly currency: string;
  /** Monto ya convertido a unidades base (wei, micro-USDC, sats…). */
  readonly amountBaseUnits: bigint;
  /** Dirección receptora en el formato de la familia (0x…, base58…). */
  readonly recipient: string;
  /** Token en el formato de la familia (contrato ERC-20, mint SPL, asset…). */
  readonly token?: string;
}

/** Resultado de verificar una transferencia en cualquier familia. */
export interface AdapterVerification {
  readonly status: "VALID" | "PENDING" | "INVALID" | "FAILED";
  /** Identificador de la operación en esa red (hash, firma, txid, invoice…). */
  readonly reference: string;
  readonly amountBaseUnits?: bigint;
}

/**
 * Contrato de adaptador por familia (#54). Lo implementa internamente cada
 * familia (EVM hoy; Solana y Bitcoin/Lightning gated por #57/#58); el host
 * solo aporta wallet/executor según la familia. El payload de ida es opaco a
 * propósito: cada familia arma su tx con sus tipos (EVM tx request, tx de
 * Solana, invoice/tx de Bitcoin) sin contaminar la API pública común.
 */
export interface ChainFamilyAdapter {
  readonly family: ChainFamily;
  prepareTransfer(params: PrepareTransferParams): Promise<unknown>;
  verifyTransfer(params: {
    readonly network: string;
    readonly reference: string;
    readonly expectedAmountBaseUnits: bigint;
    readonly expectedRecipient: string;
  }): Promise<AdapterVerification>;
}

export type ZeniChargeStatus =
  | "IDLE"
  | "LOADING"
  | "READY"
  | "PENDING_SIGNATURE"
  | "SUCCESS"
  | "FAILED";

export interface ChargeParams {
  /** Monto en unidades humanas, como string (ej. "49.00"). */
  readonly amount: string;
  readonly currency: ZeniCurrency;
  readonly network: ZeniChainKey;
  readonly referenceId: string;
  /** Requerido para ERC-20; en la moneda nativa se omite. */
  readonly token?: ZeniTokenInfo;
}

/** Datos de un pedido de pago que no requiere wallet conectada. */
export interface PaymentRequestParams {
  /** Monto en unidades humanas, como string (ej. "49.00"). */
  readonly amount: string;
  readonly currency: ZeniCurrency;
  readonly network: ZeniChainKey;
  /** Requerido para ERC-20; en la moneda nativa se omite. */
  readonly token?: ZeniTokenInfo;
}

/** Pedido listo para codificar en un QR o compartir como texto (EIP-681). */
export interface ZeniPaymentRequest {
  /** URI EIP-681. */
  readonly uri: string;
  readonly network: ZeniChainKey;
  readonly chainId: number;
  readonly currency: ZeniCurrency;
  /** Monto canónico en unidades humanas, sin ceros a la izquierda ni finales. */
  readonly amount: string;
  readonly amountBaseUnits: bigint;
  /** Wallet receptora configurada por Env Vars. */
  readonly recipient: `0x${string}`;
  /** Contrato del token cuando el pago es ERC-20. */
  readonly token?: `0x${string}`;
}

/** Estado autoritativo de una verificación on-chain. */
export type ZeniVerificationStatus = "VALID" | "PENDING" | "FAILED" | "INVALID" | "DUPLICATE_REF";

export type ZeniVerificationReason =
  | "CONFIRMED"
  | "PENDING_NOT_FOUND"
  | "PENDING_NOT_MINED"
  | "PENDING_CONFIRMATIONS"
  | "REVERTED"
  | "INVALID_NETWORK"
  | "INVALID_AMOUNT"
  | "INVALID_RECIPIENT"
  | "INVALID_SENDER"
  | "INVALID_TOKEN"
  | "STALE_TRANSACTION"
  | "REFERENCE_REUSED"
  | "TRANSACTION_REUSED";

export interface VerifyPaymentParams {
  readonly transactionHash: `0x${string}`;
  /** Monto exacto esperado, en unidades humanas. */
  readonly expectedAmount: string;
  /** Identificador único del pago; evita contarlo dos veces. */
  readonly referenceId: string;
  readonly network: ZeniChainKey;
  /** Por defecto, la moneda nativa de la red. */
  readonly currency?: ZeniCurrency;
  /** Requerido para ERC-20; en la moneda nativa se omite. */
  readonly token?: ZeniTokenInfo;
  /** Si se provee, la transacción debe venir de esta dirección. */
  readonly expectedFrom?: `0x${string}`;
  /** Confirmaciones mínimas requeridas. Por defecto, las de la red (ver `defaultConfirmations`). */
  readonly minConfirmations?: number;
  /** Rechaza pagos más antiguos que este límite, en segundos. */
  readonly maxAgeSeconds?: number;
}

export interface ZeniVerificationResult {
  readonly status: ZeniVerificationStatus;
  readonly reason: ZeniVerificationReason;
  readonly referenceId: string;
  readonly transactionHash: `0x${string}`;
  readonly network: ZeniChainKey;
  readonly chainId: number;
  readonly currency: ZeniCurrency;
  /** Monto esperado canónico, en unidades humanas. */
  readonly amount: string;
  readonly amountBaseUnits: bigint;
  readonly confirmations: number;
  readonly requiredConfirmations: number;
  readonly blockNumber?: number;
  readonly blockTimestamp?: number;
  readonly from?: `0x${string}`;
  readonly to?: `0x${string}`;
  readonly token?: `0x${string}`;
}

export interface ZeniVerificationAuditEvent {
  readonly type: "ZENI_PAYMENT_VERIFICATION";
  readonly referenceId: string;
  readonly transactionHash: `0x${string}`;
  readonly network: ZeniChainKey;
  readonly chainId: number;
  readonly status: ZeniVerificationStatus;
  readonly reason: ZeniVerificationReason;
  readonly confirmations: number;
  readonly at: number;
}

/** Metadata que identifica un pago verificado (para idempotencia). */
export interface VerificationMeta {
  readonly transactionHash: `0x${string}`;
  readonly chainId: number;
  readonly network: ZeniChainKey;
  readonly currency: string;
  readonly amount: string;
  readonly token?: `0x${string}`;
}

export interface VerificationRecord extends VerificationMeta {
  readonly referenceId: string;
  readonly status: "VALID";
  readonly verifiedAt: number;
  readonly expiresAt: number;
}

export type ZeniVerificationClaimStatus =
  | "CLAIMED"
  | "ALREADY_CLAIMED"
  | "REFERENCE_USED"
  | "TRANSACTION_USED";

export interface VerificationClaim {
  readonly status: ZeniVerificationClaimStatus;
  readonly record?: VerificationRecord;
}

/** Contrato de idempotencia de la verificación. El host puede usar una DB. */
export interface VerificationStore {
  claim(referenceId: string, meta: VerificationMeta): Promise<VerificationClaim>;
  get(referenceId: string): Promise<VerificationRecord | undefined>;
}

/** Cliente JSON-RPC mínimo para leer la cadena. Inyectable en tests o hosts. */
export interface ZeniRpcClient {
  request(method: string, params: readonly unknown[]): Promise<unknown>;
}

export interface VerifyPaymentOptions {
  readonly store?: VerificationStore;
  readonly rpc?: ZeniRpcClient;
  readonly retry?: ZeniRetryOptions;
  readonly onAudit?: (event: ZeniVerificationAuditEvent) => void;
  /** Reloj inyectable para tests y para `maxAgeSeconds`. */
  readonly now?: () => number;
}

export interface ChargeResult {
  readonly status: "SUCCESS";
  readonly referenceId: string;
  readonly hash: `0x${string}`;
  readonly chainId: number;
  readonly currency: ZeniCurrency;
  readonly amount: string;
}

export interface ZeniRetryOptions {
  readonly retries?: number;
  readonly baseDelayMs?: number;
  readonly maxDelayMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly shouldRetry?: (error: unknown) => boolean;
}

export interface ChargeOptions {
  readonly wallet: ZeniWallet;
  /** Almacén de idempotencia. Por defecto se usa uno en memoria. */
  readonly store?: ReferenceStore;
  readonly retry?: ZeniRetryOptions;
  /** Notifica los estados del cobro para que la UI los refleje. */
  readonly onStatus?: (status: ZeniChargeStatus) => void;
}

export type ReferenceStatus = "NEW" | "PROCESSING" | "COMPLETED" | "FAILED";

export interface ReferenceMeta {
  /** Monto canónico en unidades humanas, sin ceros a la izquierda ni finales. */
  readonly amount: string;
  readonly currency: string;
  readonly chainId: number;
  readonly network: ZeniChainKey;
  /** Dirección del token ERC-20; ausente en pagos nativos. */
  readonly token?: `0x${string}`;
}

export interface ReferenceRecord extends ReferenceMeta {
  readonly referenceId: string;
  readonly status: ReferenceStatus;
  readonly hash?: `0x${string}`;
  readonly failure?: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly expiresAt: number;
}

export interface ReferenceClaim {
  /** true si esta llamada ganó el registro; false si ya existía. */
  readonly claimed: boolean;
  readonly record: ReferenceRecord;
}

/** Contrato de idempotencia por `referenceId` (#14). */
export interface ReferenceStore {
  claim(referenceId: string, meta: ReferenceMeta): Promise<ReferenceClaim>;
  complete(referenceId: string, hash: `0x${string}`): Promise<ReferenceRecord>;
  fail(referenceId: string, reason: string): Promise<ReferenceRecord>;
  get(referenceId: string): Promise<ReferenceRecord | undefined>;
}

/** Estado pre-cobro: wallet en la red correcta y con saldo suficiente. */
export type ZeniReadinessStatus = "READY" | "CHAIN_MISMATCH" | "INSUFFICIENT_FUNDS";

export interface ZeniPaymentReadiness {
  readonly status: ZeniReadinessStatus;
  readonly network: ZeniChainKey;
  readonly chainId: number;
  readonly expectedChainId: number;
  readonly currency: ZeniCurrency;
  /** Monto requerido en unidades base (wei o unidades del token). */
  readonly required: bigint;
  /** Saldo detectado; ausente si la wallet no expone lectura de saldo. */
  readonly balance?: bigint;
}

/** Instrucciones para que el host pida el cambio de red en la wallet. */
export interface ZeniChainSwitchSuggestion {
  readonly network: ZeniChainKey;
  readonly chainId: number;
  readonly name: string;
  readonly rpcUrl: string;
  readonly message: string;
}

export interface ZeniPay {
  readonly environment: ZeniEnvironment;
  readonly isTestnet: boolean;
  /** Configuración ya validada e inmutable durante la vida del proceso. */
  readonly config: ZeniConfig;
  readonly safeMode: boolean;
  getConfig(): ZeniConfig;
  getChain(key: ZeniChainKey): ZeniChainConfig;
  /** Detecta red incorrecta o saldo insuficiente antes de firmar. */
  checkPaymentReadiness(params: ChargeParams, options: ChargeOptions): Promise<ZeniPaymentReadiness>;
  /** Datos para que el host solicite el cambio de red en la wallet. */
  suggestChainSwitch(network: ZeniChainKey): ZeniChainSwitchSuggestion;
  /** Genera una URI EIP-681 para un QR o copia manual. No requiere wallet conectada. */
  generatePaymentRequest(params: PaymentRequestParams): ZeniPaymentRequest;
  /** Verifica una transacción contra la cadena. No confía en datos del cliente. */
  verifyPayment(
    params: VerifyPaymentParams,
    options?: VerifyPaymentOptions,
  ): Promise<ZeniVerificationResult>;
  /** Ejecuta un cobro. Requiere una wallet que firme y envíe la transacción. */
  charge(params: ChargeParams, options: ChargeOptions): Promise<ChargeResult>;
}
