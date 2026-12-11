"use client";

import { useCallback, useState } from "react";
import { CheckCircle2, CircleDashed, ClipboardPaste, Loader2, XCircle } from "lucide-react";
import {
  getWebVariant,
  resolveWebRpcUrl,
  type WebEnvironment,
  type WebNetworkKey,
} from './networks';
import { ExplorerTxLink } from './explorer-tx-link';

export interface VerificationCheck {
  label: string;
  value: string;
  ok: boolean | null; // null = unknown/not applicable
}

export interface PaymentVerifierProps {
  network: WebNetworkKey;
  environment: WebEnvironment;
  /** Expected recipient wallet (0x...). */
  expectedRecipient: string;
  /** Expected human amount (e.g. "5.00"). */
  expectedAmount: string;
  /** Token decimals for amount comparison. */
  tokenDecimals?: number;
  /** ERC-20 token contract address. Omit for native transfers. */
  tokenAddress?: string;
  /** Minimum confirmations required. Defaults based on network/env. */
  minConfirmations?: number;
  /** Optional RPC override (read-only). */
  rpcUrl?: string;
  /** Called when a verification run completes. */
  onVerified?: (ok: boolean, checks: VerificationCheck[]) => void;
  /** Accent color (any CSS color). */
  accentColor?: string;
  className?: string;
}

function toBaseUnits(amount: string, decimals: number): string {
  const [whole, fraction = ""] = amount.trim().split(".");
  const padded = (fraction + "0".repeat(decimals)).slice(0, decimals);
  return `${whole || "0"}${padded}`.replace(/^0+(?=\d)/, "");
}

function defaultMinConfirmations(network: WebNetworkKey, env: WebEnvironment): number {
  if (env !== "prod") return 1;
  if (network === "ethereum") return 2;
  if (network === "polygon") return 3;
  return 1;
}

async function rpcCall(rpcUrl: string, method: string, params: unknown): Promise<unknown> {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = (await response.json()) as { result?: unknown; error?: { message: string } };
  if (json.error) throw new Error(json.error.message);
  return json.result;
}

export function usePaymentVerification() {
  const [checks, setChecks] = useState<VerificationCheck[]>([]);
  const [verifying, setVerifying] = useState(false);
  const [verifiedOk, setVerifiedOk] = useState<boolean | null>(null);

  const reset = useCallback(() => {
    setChecks([]);
    setVerifiedOk(null);
  }, []);

  return { checks, setChecks, verifying, setVerifying, verifiedOk, setVerifiedOk, reset };
}

export function PaymentVerifier({
  network,
  environment,
  expectedRecipient,
  expectedAmount,
  tokenDecimals = 6,
  tokenAddress,
  minConfirmations,
  rpcUrl,
  onVerified,
  accentColor = "#4FDBC8",
  className,
}: PaymentVerifierProps) {
  const [hash, setHash] = useState("");
  const { checks, setChecks, verifying, setVerifying, verifiedOk, setVerifiedOk } = usePaymentVerification();
  const variant = getWebVariant(network, environment);
  const resolvedRpc = rpcUrl ?? resolveWebRpcUrl(network, environment);
  const minConf = minConfirmations ?? defaultMinConfirmations(network, environment);
  const canVerify = hash.trim().length > 0;

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setHash(text.trim());
    } catch {
      // Clipboard unavailable or permission denied; ignore.
    }
  }

  async function run() {
    const txHash = hash.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
      const next = [{ label: "Hash format", value: "Expected 0x followed by 64 hex characters.", ok: false }];
      setChecks(next);
      setVerifiedOk(false);
      onVerified?.(false, next);
      return;
    }
    setVerifying(true);
    setChecks([]);
    setVerifiedOk(null);
    try {
      const [tx, receipt, latestHex] = await Promise.all([
        rpcCall(resolvedRpc, "eth_getTransactionByHash", [txHash]) as Promise<Record<string, string> | null>,
        rpcCall(resolvedRpc, "eth_getTransactionReceipt", [txHash]) as Promise<Record<string, string> | null>,
        rpcCall(resolvedRpc, "eth_blockNumber", []) as Promise<string>,
      ]);
      if (tx === null || receipt === null) {
        const next = [{ label: "Transaction found", value: `Not found on ${variant.name} yet (or not mined).`, ok: false }];
        setChecks(next);
        setVerifiedOk(false);
        onVerified?.(false, next);
        return;
      }
      const input = (tx.input ?? tx.data ?? "") as string;
      const isErc20 = input.toLowerCase().startsWith("0xa9059cbb") && input.length >= 138;
      const recipient = isErc20 ? `0x${input.slice(34, 74)}`.toLowerCase() : (typeof tx.to === "string" ? tx.to.toLowerCase() : "");
      const transferred = isErc20
        ? BigInt(`0x${input.slice(74, 138)}`).toString()
        : (typeof tx.value === "string" ? BigInt(tx.value).toString() : "0");
      const expected = toBaseUnits(expectedAmount, tokenDecimals);
      const confirmations = Number(BigInt(latestHex as string) - BigInt(receipt.blockNumber as string) + BigInt(1));
      const tokenMatch = tokenAddress
        ? typeof tx.to === "string" && tx.to.toLowerCase() === tokenAddress.toLowerCase()
        : null;
      const recipientMatch = recipient === expectedRecipient.toLowerCase();
      const amountMatch = transferred === expected;

      const next: VerificationCheck[] = [
        { label: "Mined (success)", value: receipt.status === "0x1" ? "Confirmed on-chain" : "Reverted on-chain", ok: receipt.status === "0x1" },
        ...(tokenAddress
          ? [{ label: "Token contract", value: String(tx.to ?? ""), ok: tokenMatch } as VerificationCheck]
          : []),
        { label: "Recipient matches", value: recipient || "(unknown)", ok: recipientMatch },
        { label: "Amount exact", value: `${transferred} base units (expected ${expected})`, ok: amountMatch },
        { label: "Confirmations", value: `${confirmations} (min ${minConf})`, ok: confirmations >= minConf },
      ];
      const ok = next.every((r) => r.ok === true);
      setChecks(next);
      setVerifiedOk(ok);
      onVerified?.(ok, next);
    } catch (e) {
      const next = [{ label: "Verification error", value: e instanceof Error ? e.message : "Could not read the transaction.", ok: false }];
      setChecks(next);
      setVerifiedOk(false);
      onVerified?.(false, next);
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className={`flex flex-col gap-4 ${className ?? ""}`}>
      <div className="flex flex-col gap-2">
        <label htmlFor="tx-hash" className="font-label text-label-sm text-on-surface-variant">Transaction hash</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative w-full">
            <input
              id="tx-hash"
              type="text"
              value={hash}
              onChange={(e) => setHash(e.target.value)}
              placeholder="0x…"
              spellCheck={false}
              autoComplete="off"
              className="w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2.5 pr-10 font-code text-code-sm text-on-surface outline-none transition-colors focus:border-primary"
            />
            <button
              type="button"
              onClick={() => void pasteFromClipboard()}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              aria-label="Paste from clipboard"
              title="Paste"
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => void run()}
            disabled={verifying || !canVerify}
            style={{ backgroundColor: accentColor, color: "#003731" }}
            className="inline-flex shrink-0 items-center justify-center rounded-full px-5 py-2.5 font-label text-label-lg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {verifying ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />Checking…</> : "Verify"}
          </button>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant/80">
          Read-only check against {variant.name}. This does not move funds or request a signature.
        </p>
      </div>

      {checks.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-outline-variant">
          <ul className="divide-y divide-outline-variant/60 bg-surface-container-lowest">
            {checks.map((row) => (
              <li key={row.label} className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5">
                  {row.ok === true ? (
                    <CheckCircle2 className="h-4 w-4" style={{ color: accentColor }} aria-hidden="true" />
                  ) : row.ok === false ? (
                    <XCircle className="h-4 w-4 text-error" aria-hidden="true" />
                  ) : (
                    <CircleDashed className="h-4 w-4 text-on-surface-variant/60" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-label text-label-md text-on-surface">{row.label}</p>
                  <p className="break-all font-code text-code-sm text-on-surface-variant">{row.value}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3 border-t border-outline-variant bg-surface-container-low/60 px-4 py-3">
            <p className="font-label text-label-md text-on-surface">
              {verifiedOk === true ? "All checks passed" : verifiedOk === false ? "Verification did not pass" : "Result"}
            </p>
            {/^0x[0-9a-fA-F]{64}$/.test(hash.trim()) ? (
              <ExplorerTxLink hash={hash.trim()} network={network} environment={environment} color={accentColor} />
            ) : null}
          </div>
        </div>
      ) : null}

      <p className="font-body text-body-sm text-on-surface-variant/70">
        For a real sale, confirm the payment on your backend (server-side) before delivering the product.
      </p>
    </div>
  );
}
