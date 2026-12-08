import type { BitcoinConfig } from "../config/nonEvm";
import { formatAmount, parseAmount } from "../payments/amount";
import type { AdapterVerification, ChainFamilyAdapter, PrepareTransferParams } from "../types";

/**
 * Adaptador Bitcoin on-chain (#58): el pagador paga con SU wallet (QR BIP21);
 * el SDK no firma nada — genera el pedido y verifica por txid contra una API
 * Esplora-compatible (Blockstream por defecto, la del host si configura).
 * Sin contrato de token: BTC nativo, montos exactos en sats (sin floats).
 */
export interface BitcoinTx {
  readonly vout: readonly { readonly scriptpubkey_address?: string; readonly value: number }[];
  readonly status: { readonly confirmed: boolean; readonly confirmations?: number };
}

export interface BitcoinExplorerClient {
  getTransaction(txid: string): Promise<BitcoinTx>;
}

export function createEsploraClient(explorerApiUrl: string, fetchFn: typeof fetch = fetch): BitcoinExplorerClient {
  return {
    async getTransaction(txid) {
      const res = await fetchFn(`${explorerApiUrl}/tx/${txid}`);
      if (!res.ok) throw new Error(`El explorador Bitcoin respondió ${res.status} para ${txid}.`);
      return (await res.json()) as BitcoinTx;
    },
  };
}

export interface BitcoinPaymentRequest {
  readonly uri: string;
  readonly address: string;
  readonly amountSats: bigint;
  readonly currency: "BTC";
}

export function buildBip21Uri(address: string, amountSats: bigint, label?: string): string {
  const params = new URLSearchParams({ amount: formatAmount(amountSats, 8) });
  if (label !== undefined) params.set("label", label);
  return `bitcoin:${address}?${params.toString()}`;
}

export class BitcoinAdapter implements ChainFamilyAdapter {
  readonly family = "bitcoin" as const;
  constructor(
    readonly config: BitcoinConfig,
    private readonly explorer?: BitcoinExplorerClient,
    private readonly options: { readonly minConfirmations?: number } = {},
  ) {}

  createPaymentRequest(params: { amount: string; currency?: string; label?: string }): BitcoinPaymentRequest {
    const currency = params.currency ?? "BTC";
    if (currency !== "BTC" || !this.config.currencies.includes(currency)) {
      throw new Error(`Moneda "${currency}" no soportada en Bitcoin on-chain. Solo BTC.`);
    }
    const amountSats = parseAmount(params.amount, 8);
    return {
      uri: buildBip21Uri(this.config.wallet, amountSats, params.label),
      address: this.config.wallet,
      amountSats,
      currency: "BTC",
    };
  }

  async prepareTransfer(params: PrepareTransferParams): Promise<BitcoinPaymentRequest> {
    return {
      uri: buildBip21Uri(params.recipient, params.amountBaseUnits),
      address: params.recipient,
      amountSats: params.amountBaseUnits,
      currency: "BTC",
    };
  }

  async verifyTransfer(p: {
    readonly network: string;
    readonly reference: string;
    readonly expectedAmountBaseUnits: bigint;
    readonly expectedRecipient: string;
  }): Promise<AdapterVerification> {
    if (this.explorer === undefined) throw new Error("BitcoinAdapter.verifyTransfer requiere un BitcoinExplorerClient.");
    const txid = p.reference;
    const tx = await this.explorer.getTransaction(txid).catch(() => undefined);
    if (tx === undefined) return { status: "PENDING", reference: txid };
    let received = 0n;
    for (const out of tx.vout) {
      if (out.scriptpubkey_address === p.expectedRecipient) received += BigInt(Math.trunc(out.value));
    }
    if (received < p.expectedAmountBaseUnits) {
      return { status: "INVALID", reference: txid, amountBaseUnits: received };
    }
    const min = this.options.minConfirmations ?? 1;
    const confirmations = tx.status.confirmed ? (tx.status.confirmations ?? 1) : 0;
    if (!tx.status.confirmed || confirmations < min) {
      return { status: "PENDING", reference: txid, amountBaseUnits: received };
    }
    return { status: "VALID", reference: txid, amountBaseUnits: received };
  }
}

export function createBitcoinAdapter(
  config: BitcoinConfig,
  explorer?: BitcoinExplorerClient,
  options?: { readonly minConfirmations?: number },
): BitcoinAdapter {
  return new BitcoinAdapter(config, explorer, options);
}
