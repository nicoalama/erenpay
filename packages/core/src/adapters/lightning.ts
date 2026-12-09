import type { LightningConfig } from "../config/nonEvm";
import { parseAmount } from "../payments/amount";
import type { AdapterVerification, ChainFamilyAdapter, PrepareTransferParams } from "../types";

/**
 * Adaptador Lightning (#58): la invoice BOLT11 la crea el EXECUTOR del host
 * (su nodo LND o servicio tipo LNbits) porque Lightning no tiene wallet del
 * usuario firmando una transferencia al comercio. Sin executor no hay
 * Lightning: nunca se simula. Frase de custodia para la doc: "En Lightning,
 * ErenPay no custodia fondos ni claves: cobra contra el nodo del host, y la
 * liquidación se verifica contra ese mismo executor."
 */
export interface LightningInvoice {
  readonly invoice: string;
  readonly paymentHash: string;
  readonly expiresAt?: number;
}

export interface LightningLookup {
  readonly settled: boolean;
  /** Monto neto acreditado en msat (puede diferir del emitido por fees de ruteo). */
  readonly amountMsat?: bigint;
  readonly preimage?: string;
}

export interface LightningExecutor {
  createInvoice(input: { amountSats: bigint; memo?: string; expirySeconds?: number }): Promise<LightningInvoice>;
  lookupInvoice(paymentHash: string): Promise<LightningLookup>;
}

export interface LightningPaymentRequest {
  readonly uri: string;
  readonly invoice: string;
  readonly paymentHash: string;
  readonly amountSats: bigint;
  readonly expiresAt?: number;
}

/** Executor LNbits mínimo (invoiceKey recomendada, solo-lectura para lookup). */
export function createLnbitsExecutor(input: {
  baseUrl: string;
  invoiceKey: string;
  fetchFn?: typeof fetch;
}): LightningExecutor {
  const fetchFn = input.fetchFn ?? fetch;
  let base = input.baseUrl;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const headers = { "Content-Type": "application/json", "X-Api-Key": input.invoiceKey };
  return {
    async createInvoice({ amountSats, memo, expirySeconds }) {
      const res = await fetchFn(`${base}/api/v1/payments`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          out: false,
          amount: amountSats.toString(),
          memo: memo ?? "ErenPay",
          ...(expirySeconds !== undefined ? { expiry: expirySeconds } : {}),
        }),
      });
      if (!res.ok) throw new Error(`LNbits respondió ${res.status} al crear la invoice.`);
      const data = (await res.json()) as { payment_hash?: string; payment_request?: string };
      if (data.payment_hash === undefined || data.payment_request === undefined) {
        throw new Error("LNbits no devolvió payment_hash/payment_request.");
      }
      return { invoice: data.payment_request, paymentHash: data.payment_hash };
    },
    async lookupInvoice(paymentHash) {
      const res = await fetchFn(`${base}/api/v1/payments/${paymentHash}`, { headers });
      if (!res.ok) throw new Error(`LNbits respondió ${res.status} al consultar el pago.`);
      const data = (await res.json()) as { paid?: boolean; settled?: boolean; amount?: number; preimage?: string };
      return {
        settled: data.paid === true || data.settled === true,
        ...(typeof data.amount === "number" ? { amountMsat: BigInt(Math.trunc(data.amount)) } : {}),
        ...(data.preimage !== undefined ? { preimage: data.preimage } : {}),
      };
    },
  };
}

export class LightningAdapter implements ChainFamilyAdapter {
  readonly family = "lightning" as const;
  constructor(
    readonly config: LightningConfig,
    private readonly executor?: LightningExecutor,
  ) {}

  private requireExecutor(): LightningExecutor {
    if (this.executor === undefined) {
      throw new Error(
        "Lightning requiere un executor del host (su nodo LND/LNbits). ErenPay no custodia fondos ni claves: sin executor no hay Lightning.",
      );
    }
    return this.executor;
  }

  async createPaymentRequest(params: {
    amount: string;
    memo?: string;
    expirySeconds?: number;
  }): Promise<LightningPaymentRequest> {
    const amountSats = parseAmount(params.amount, 8);
    const invoice = await this.requireExecutor().createInvoice({
      amountSats,
      ...(params.memo !== undefined ? { memo: params.memo } : {}),
      ...(params.expirySeconds !== undefined ? { expirySeconds: params.expirySeconds } : {}),
    });
    return {
      uri: `lightning:${invoice.invoice}`,
      invoice: invoice.invoice,
      paymentHash: invoice.paymentHash,
      amountSats,
      ...(invoice.expiresAt !== undefined ? { expiresAt: invoice.expiresAt } : {}),
    };
  }

  async prepareTransfer(params: PrepareTransferParams): Promise<LightningPaymentRequest> {
    const invoice = await this.requireExecutor().createInvoice({ amountSats: params.amountBaseUnits });
    return {
      uri: `lightning:${invoice.invoice}`,
      invoice: invoice.invoice,
      paymentHash: invoice.paymentHash,
      amountSats: params.amountBaseUnits,
      ...(invoice.expiresAt !== undefined ? { expiresAt: invoice.expiresAt } : {}),
    };
  }

  async verifyTransfer(p: {
    readonly network: string;
    readonly reference: string;
    readonly expectedAmountBaseUnits: bigint;
    readonly expectedRecipient: string;
  }): Promise<AdapterVerification> {
    const lookup = await this.requireExecutor().lookupInvoice(p.reference);
    if (!lookup.settled) return { status: "PENDING", reference: p.reference };
    // Se verifica el monto NETO acreditado (msat→sats), no el emitido:
    // el ruteo puede retener fee y eso debe verse como pago insuficiente.
    const netSats = lookup.amountMsat !== undefined ? lookup.amountMsat / 1000n : undefined;
    if (netSats !== undefined && netSats < p.expectedAmountBaseUnits) {
      return { status: "INVALID", reference: p.reference, amountBaseUnits: netSats };
    }
    return {
      status: "VALID",
      reference: p.reference,
      ...(netSats !== undefined ? { amountBaseUnits: netSats } : { amountBaseUnits: p.expectedAmountBaseUnits }),
    };
  }
}

export function createLightningAdapter(config: LightningConfig, executor?: LightningExecutor): LightningAdapter {
  return new LightningAdapter(config, executor);
}
