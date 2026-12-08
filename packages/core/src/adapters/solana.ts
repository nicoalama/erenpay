import type { SolanaConfig } from "../config/nonEvm";
import { formatAmount, parseAmount } from "../payments/amount";
import type { AdapterVerification, ChainFamilyAdapter, PrepareTransferParams, ZeniRpcClient } from "../types";

/**
 * Adaptador Solana (#57): pagos SOL/SPL con la wallet DEL USUARIO firmando
 * (método A: Phantom/Solflare vía el wallet adapter del host). El core no
 * depende de @solana/web3.js: arma el payload y la URI Solana Pay, y el
 * host construye/firma la transacción con su librería. Nunca custodia.
 */
export interface SolanaWalletAdapter {
  getAddress(): Promise<string>;
  signAndSendTransaction(payload: SolanaTransferPayload): Promise<string>;
}

export interface SolanaTransferPayload {
  readonly kind: "solana-transfer";
  readonly cluster: SolanaConfig["cluster"];
  readonly sender: string;
  readonly recipient: string;
  readonly amountBaseUnits: bigint;
  /** Mint SPL cuando el pago no es SOL nativo. */
  readonly tokenMint?: string;
  readonly paymentUri: string;
}

export interface SolanaChargeParams {
  readonly amount: string;
  readonly currency: string;
  /** Mint SPL requerido si currency !== "SOL". */
  readonly tokenMint?: string;
  /** Decimales del token; para SOL se asume 9. Requerido para SPL salvo USDC (6). */
  readonly tokenDecimals?: number;
  readonly label?: string;
  readonly message?: string;
}

export interface SolanaChargeResult {
  readonly status: "SUCCESS";
  readonly signature: string;
  readonly amountBaseUnits: bigint;
  readonly uri: string;
}

export type SolanaConfirmationLevel = "processed" | "confirmed" | "finalized";

const SOL_DECIMALS = 9;

export function buildSolanaPayUri(input: {
  recipient: string;
  amount: string;
  tokenMint?: string;
  label?: string;
  message?: string;
}): string {
  const params = new URLSearchParams({ amount: input.amount });
  if (input.tokenMint !== undefined) params.set("spl-token", input.tokenMint);
  if (input.label !== undefined) params.set("label", input.label);
  if (input.message !== undefined) params.set("message", input.message);
  return `solana:${input.recipient}?${params.toString()}`;
}

function decimalsFor(params: SolanaChargeParams): number {
  if (params.currency === "SOL") return SOL_DECIMALS;
  if (params.tokenDecimals !== undefined) return params.tokenDecimals;
  if (params.currency === "USDC") return 6;
  throw new Error(`Para cobrar "${params.currency}" en Solana pasá tokenDecimals (decimales del mint/token).`);
}

export class SolanaAdapter implements ChainFamilyAdapter {
  readonly family = "solana" as const;
  constructor(
    readonly config: SolanaConfig,
    private readonly rpc?: ZeniRpcClient,
    private readonly options: { readonly minLevel?: SolanaConfirmationLevel } = {},
  ) {}

  private resolve(params: SolanaChargeParams): { amountBaseUnits: bigint; decimals: number } {
    if (!this.config.currencies.includes(params.currency)) {
      throw new Error(`Moneda "${params.currency}" no habilitada en Solana. Habilitadas: ${this.config.currencies.join(", ")}.`);
    }
    if (params.currency !== "SOL" && params.tokenMint === undefined) {
      throw new Error(`La moneda "${params.currency}" en Solana requiere tokenMint (SPL) explícito.`);
    }
    const decimals = decimalsFor(params);
    return { amountBaseUnits: parseAmount(params.amount, decimals), decimals };
  }

  generatePaymentRequest(params: SolanaChargeParams): { uri: string; amountBaseUnits: bigint } {
    const { decimals } = this.resolve(params);
    const amountBaseUnits = parseAmount(params.amount, decimals);
    return {
      amountBaseUnits,
      uri: buildSolanaPayUri({
        recipient: this.config.wallet,
        amount: formatAmount(amountBaseUnits, decimals),
        ...(params.tokenMint !== undefined ? { tokenMint: params.tokenMint } : {}),
        ...(params.label !== undefined ? { label: params.label } : {}),
        ...(params.message !== undefined ? { message: params.message } : {}),
      }),
    };
  }

  async prepareTransfer(params: PrepareTransferParams): Promise<SolanaTransferPayload> {
    // El sender lo aporta la wallet al cobrar; prepareTransfer sin wallet usa
    // la receptora como referencia y el payload queda listo para signAndSend.
    const { amountBaseUnits } = params;
    return {
      kind: "solana-transfer",
      cluster: this.config.cluster,
      sender: params.recipient,
      recipient: this.config.wallet,
      amountBaseUnits,
      ...(params.token !== undefined ? { tokenMint: params.token } : {}),
      paymentUri: buildSolanaPayUri({
        recipient: this.config.wallet,
        amount: amountBaseUnits.toString(),
        ...(params.token !== undefined ? { tokenMint: params.token } : {}),
      }),
    };
  }

  async charge(params: SolanaChargeParams, wallet: SolanaWalletAdapter): Promise<SolanaChargeResult> {
    const { amountBaseUnits } = this.resolve(params);
    const sender = await wallet.getAddress();
    const { uri } = this.generatePaymentRequest(params);
    const payload: SolanaTransferPayload = {
      kind: "solana-transfer",
      cluster: this.config.cluster,
      sender,
      recipient: this.config.wallet,
      amountBaseUnits,
      ...(params.tokenMint !== undefined ? { tokenMint: params.tokenMint } : {}),
      paymentUri: uri,
    };
    const signature = await wallet.signAndSendTransaction(payload);
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature)) {
      throw new Error(`La wallet devolvió una firma inválida: "${signature}".`);
    }
    return { status: "SUCCESS", signature, amountBaseUnits, uri };
  }

  async verifyTransfer(params: {
    readonly network: string;
    readonly reference: string;
    readonly expectedAmountBaseUnits: bigint;
    readonly expectedRecipient: string;
  }): Promise<AdapterVerification> {
    if (this.rpc === undefined) throw new Error("SolanaAdapter.verifyTransfer requiere un rpc (ZeniRpcClient).");
    const signature = params.reference;
    const statuses = (await this.rpc.request("getSignatureStatuses", [[signature]])) as {
      value?: Array<{ confirmationStatus?: string; err?: unknown } | null>;
    };
    const status = statuses.value?.[0];
    if (status === null || status === undefined) return { status: "PENDING", reference: signature };
    if (status.err !== null && status.err !== undefined) return { status: "FAILED", reference: signature };
    const min = this.options.minLevel ?? "confirmed";
    const rank = (l?: string) => (l === "finalized" ? 2 : l === "confirmed" ? 1 : 0);
    if (rank(status.confirmationStatus) < rank(min)) return { status: "PENDING", reference: signature };

    const tx = (await this.rpc.request("getTransaction", [
      signature,
      { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 },
    ])) as {
      meta?: { err?: unknown } | null;
      transaction?: { message?: { instructions?: unknown[] } };
    } | null;
    if (tx === null || tx === undefined) return { status: "PENDING", reference: signature };
    if (tx.meta?.err !== null && tx.meta?.err !== undefined) return { status: "FAILED", reference: signature };

    let found: bigint | undefined;
    const scan = (instructions: unknown[] | undefined) => {
      for (const ix of instructions ?? []) {
        const parsed = (ix as { parsed?: { type?: string; info?: Record<string, unknown> } }).parsed;
        if (parsed === undefined) continue;
        const info = parsed.info ?? {};
        if (info["destination"] !== params.expectedRecipient) continue;
        const lamports = info["lamports"];
        if ((parsed.type === "transfer" || parsed.type === "system") && typeof lamports === "number") found = BigInt(lamports);
        const tokenAmount = info["tokenAmount"] as { amount?: string } | undefined;
        if (typeof tokenAmount?.amount === "string") found = BigInt(tokenAmount.amount);
        else if (typeof info["amount"] === "string") found = BigInt(info["amount"]);
      }
    };
    scan(tx.transaction?.message?.instructions);
    if (found === undefined) return { status: "INVALID", reference: signature };
    return found >= params.expectedAmountBaseUnits
      ? { status: "VALID", reference: signature, amountBaseUnits: found }
      : { status: "INVALID", reference: signature, amountBaseUnits: found };
  }
}

export function createSolanaAdapter(
  config: SolanaConfig,
  rpc?: ZeniRpcClient,
  options?: { readonly minLevel?: SolanaConfirmationLevel },
): SolanaAdapter {
  return new SolanaAdapter(config, rpc, options);
}
