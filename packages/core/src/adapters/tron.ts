import type { TronConfig } from "../config/nonEvm";
import { parseAmount } from "../payments/amount";
import type { AdapterVerification, ChainFamilyAdapter, PrepareTransferParams } from "../types";

/**
 * Adaptador Tron (#66): pagos TRX/TRC-20 con la wallet DEL USUARIO firmando
 * (TronLink/TronWeb del lado del host, método A). Tron no usa gas: usa
 * energía/bandwidth, por eso el payload lleva `feeLimitSun` y el host
 * (TronWeb) estima antes de firmar. El core no depende de tronweb.
 */
export interface TronWalletAdapter {
  getAddress(): Promise<string>;
  /** Firma y broadcast; devuelve el txid. */
  signTransaction(payload: TronTransferPayload): Promise<string>;
}

export interface TronTransferPayload {
  readonly kind: "tron-transfer" | "tron-trigger-smart-contract";
  readonly sender: string;
  readonly recipient: string;
  readonly amountBaseUnits: bigint;
  /** Contrato TRC-20 cuando no es TRX nativo. */
  readonly tokenAddress?: string;
  readonly feeLimitSun: bigint;
}

export interface TronChargeParams {
  readonly amount: string;
  readonly currency: string;
  readonly tokenAddress?: string;
  /** Decimales del TRC-20; TRX usa 6. Requerido para tokens salvo TRX/USDT. */
  readonly tokenDecimals?: number;
}

export interface TronChargeResult {
  readonly status: "SUCCESS";
  readonly txid: string;
  readonly amountBaseUnits: bigint;
}

export interface TronTransactionInfo {
  readonly blockNumber?: number;
  readonly receipt?: { readonly result?: string };
  readonly contractResult?: readonly string[];
}

export interface TronTransaction {
  readonly raw_data?: {
    readonly contract?: readonly {
      readonly type?: string;
      readonly parameter?: { readonly value?: { readonly amount?: number | string; readonly to?: string; readonly contract_address?: string } };
    }[];
  };
}

/** Cliente mínimo de nodo Tron (TronGrid). Inyectable en tests. */
export interface TronNodeClient {
  getTransactionById(txid: string): Promise<TronTransaction>;
  getTransactionInfoById(txid: string): Promise<TronTransactionInfo>;
  getNowBlockNumber?(): Promise<number>;
}

export function createTronGridClient(
  nodeUrl: string,
  fetchFn: typeof fetch = fetch,
  apiKey?: string,
): TronNodeClient {
  const post = async (path: string, body: unknown): Promise<unknown> => {
    const res = await fetchFn(`${nodeUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey !== undefined ? { "TRON-PRO-API-KEY": apiKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`TronGrid respondió ${res.status} en ${path}.`);
    return res.json();
  };
  return {
    async getTransactionById(txid) {
      return (await post("/wallet/gettransactionbyid", { value: txid })) as TronTransaction;
    },
    async getTransactionInfoById(txid) {
      return (await post("/wallet/gettransactioninfobyid", { value: txid })) as TronTransactionInfo;
    },
    async getNowBlockNumber() {
      const now = (await post("/wallet/getnowblock", {})) as { block_header?: { raw_data?: { number?: number } } };
      return now.block_header?.raw_data?.number ?? 0;
    },
  };
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Decodifica base58 a bytes (sin verificar checksum más allá del largo). */
export function base58DecodeToHex(value: string): string | undefined {
  let num = 0n;
  for (const ch of value) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx < 0) return undefined;
    num = num * 58n + BigInt(idx);
  }
  let hex = num.toString(16);
  const leading = value.length - value.trimStart().length;
  // '1' iniciales = bytes 0x00; Tron usa prefijo 0x41 tras el checksum.
  hex = "00".repeat(value.length - value.replace(/^1+/, "").length) + hex;
  void leading;
  if (hex.length % 2 === 1) hex = `0${hex}`;
  return hex;
}

/** Normaliza una dirección Tron (base58 T… o hex 41…) a hex minúscula comparable. */
export function normalizeTronAddress(address: string): string {
  if (/^41[0-9a-fA-F]{40}$/.test(address)) return address.toLowerCase();
  if (/^0x[0-9a-fA-F]{40}$/.test(address)) return `41${address.slice(2).toLowerCase()}`;
  const hex = base58DecodeToHex(address);
  if (hex === undefined) return address.toLowerCase();
  // base58check: 21 bytes dirección + 4 checksum; quedarse con los 21 primeros.
  return hex.slice(0, 42).toLowerCase();
}

export class TronAdapter implements ChainFamilyAdapter {
  readonly family = "tron" as const;
  constructor(
    readonly config: TronConfig,
    private readonly node?: TronNodeClient,
    private readonly options: {
      readonly feeLimitSun?: bigint;
      readonly minConfirmations?: number;
      /** Constructor de URI propio (ej. deeplink de TronLink); por defecto `tron:`. */
      readonly buildPaymentUri?: (input: { recipient: string; amountBaseUnits: bigint; tokenAddress?: string }) => string;
    } = {},
  ) {}

  private resolve(params: TronChargeParams): bigint {
    if (!this.config.currencies.includes(params.currency)) {
      throw new Error(`Moneda "${params.currency}" no habilitada en Tron. Habilitadas: ${this.config.currencies.join(", ")}.`);
    }
    if (params.currency !== "TRX" && params.tokenAddress === undefined) {
      throw new Error(`La moneda "${params.currency}" en Tron requiere tokenAddress (contrato TRC-20) explícito.`);
    }
    const decimals = params.currency === "TRX" ? 6 : (params.tokenDecimals ?? (params.currency === "USDT" ? 6 : undefined));
    if (decimals === undefined) {
      throw new Error(`Para cobrar "${params.currency}" en Tron pasá tokenDecimals (decimales del TRC-20).`);
    }
    return parseAmount(params.amount, decimals);
  }

  generatePaymentRequest(params: TronChargeParams): { uri: string; amountBaseUnits: bigint; recipient: string } {
    const amountBaseUnits = this.resolve(params);
    const input = {
      recipient: this.config.wallet,
      amountBaseUnits,
      ...(params.tokenAddress !== undefined ? { tokenAddress: params.tokenAddress } : {}),
    };
    return {
      recipient: this.config.wallet,
      amountBaseUnits,
      uri: this.options.buildPaymentUri ? this.options.buildPaymentUri(input) : `tron:${this.config.wallet}?amount=${amountBaseUnits.toString()}${params.tokenAddress !== undefined ? `&token=${params.tokenAddress}` : ""}`,
    };
  }

  async prepareTransfer(params: PrepareTransferParams): Promise<TronTransferPayload> {
    return {
      kind: params.token !== undefined ? "tron-trigger-smart-contract" : "tron-transfer",
      sender: params.recipient,
      recipient: this.config.wallet,
      amountBaseUnits: params.amountBaseUnits,
      ...(params.token !== undefined ? { tokenAddress: params.token } : {}),
      feeLimitSun: this.options.feeLimitSun ?? 100_000_000n,
    };
  }

  async charge(params: TronChargeParams, wallet: TronWalletAdapter): Promise<TronChargeResult> {
    const amountBaseUnits = this.resolve(params);
    const payload = await this.prepareTransfer({
      network: "tron",
      currency: params.currency,
      amountBaseUnits,
      recipient: this.config.wallet,
      ...(params.tokenAddress !== undefined ? { token: params.tokenAddress } : {}),
    });
    const txid = await wallet.signTransaction({ ...payload, sender: await wallet.getAddress() });
    if (!/^[0-9a-fA-F]{64}$/.test(txid)) {
      throw new Error(`La wallet devolvió un txid inválido: "${txid}".`);
    }
    return { status: "SUCCESS", txid, amountBaseUnits };
  }

  async verifyTransfer(params: {
    readonly network: string;
    readonly reference: string;
    readonly expectedAmountBaseUnits: bigint;
    readonly expectedRecipient: string;
  }): Promise<AdapterVerification> {
    if (this.node === undefined) throw new Error("TronAdapter.verifyTransfer requiere un TronNodeClient.");
    const txid = params.reference;
    const [tx, info] = await Promise.all([
      this.node.getTransactionById(txid).catch(() => undefined),
      this.node.getTransactionInfoById(txid).catch(() => undefined),
    ]);
    if (info?.receipt?.result !== undefined && info.receipt.result !== "SUCCESS") {
      return { status: "FAILED", reference: txid };
    }
    if (info?.blockNumber === undefined) return { status: "PENDING", reference: txid };

    const contract = tx?.raw_data?.contract?.[0];
    const value = contract?.parameter?.value;
    if (value === undefined || value.amount === undefined || value.to === undefined) {
      return { status: "INVALID", reference: txid };
    }
    if (normalizeTronAddress(value.to) !== normalizeTronAddress(params.expectedRecipient)) {
      return { status: "INVALID", reference: txid };
    }
    const amount = BigInt(value.amount);
    if (amount < params.expectedAmountBaseUnits) {
      return { status: "INVALID", reference: txid, amountBaseUnits: amount };
    }
    const min = this.options.minConfirmations ?? 1;
    if (this.node.getNowBlockNumber !== undefined) {
      const now = await this.node.getNowBlockNumber();
      if (now - info.blockNumber + 1 < min) return { status: "PENDING", reference: txid, amountBaseUnits: amount };
    }
    return { status: "VALID", reference: txid, amountBaseUnits: amount };
  }
}

export function createTronAdapter(config: TronConfig, node?: TronNodeClient, options?: ConstructorParameters<typeof TronAdapter>[2]): TronAdapter {
  return new TronAdapter(config, node, options);
}
