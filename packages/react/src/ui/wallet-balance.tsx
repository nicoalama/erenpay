"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  getWebVariant,
  resolveWebRpcUrl,
  webExplorerAddressUrl,
  type WebEnvironment,
  type WebNetworkKey,
} from './networks';

export interface TokenBalanceConfig {
  /** Token symbol (e.g. "USDC"). */
  symbol: string;
  /** ERC-20 contract address. */
  address: string;
  /** Token decimals (e.g. 6 for USDC). */
  decimals: number;
}

export interface WalletBalanceProps {
  wallet: string;
  network: WebNetworkKey;
  environment: WebEnvironment;
  /** ERC-20 token to show. When omitted, only native balance is shown. */
  token?: TokenBalanceConfig;
  /** Show the network native balance. Defaults to true. */
  showNative?: boolean;
  /** Poll interval in ms. Defaults to 5000. */
  pollIntervalMs?: number;
  /** Show delta since mount. Defaults to true. */
  showDelta?: boolean;
  /** Override RPC URL. Defaults to the public/network RPC. */
  rpcUrl?: string;
  /** Show a link to the address on the explorer. Defaults to true. */
  showExplorerLink?: boolean;
  /** Accent color for the delta/accents (any CSS color). */
  accentColor?: string;
  className?: string;
}

function formatUnits(value: bigint, decimals: number, maxFraction = 4): string {
  const negative = value < BigInt(0);
  const abs = negative ? -value : value;
  const base = BigInt(10) ** BigInt(decimals);
  const whole = abs / base;
  const fraction = (abs % base).toString().padStart(decimals, "0").slice(0, maxFraction);
  const trimmed = fraction.replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${trimmed ? `.${trimmed}` : ""}`;
}

function truncateAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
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

export function WalletBalance({
  wallet,
  network,
  environment,
  token,
  showNative = true,
  pollIntervalMs = 5000,
  showDelta = true,
  rpcUrl,
  showExplorerLink = true,
  accentColor = "#4FDBC8",
  className,
}: WalletBalanceProps) {
  const variant = getWebVariant(network, environment);
  const resolvedRpc = rpcUrl ?? resolveWebRpcUrl(network, environment);
  const [nativeBalance, setNativeBalance] = useState<bigint | null>(null);
  const [tokenBalance, setTokenBalance] = useState<bigint | null>(null);
  const [initialNative, setInitialNative] = useState<bigint | null>(null);
  const [initialToken, setInitialToken] = useState<bigint | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  // Reset baselines when the identity of the balance changes.
  useEffect(() => {
    setNativeBalance(null);
    setTokenBalance(null);
    setInitialNative(null);
    setInitialToken(null);
    setError(null);
    setLoading(true);
  }, [wallet, network, environment, token?.address, token?.decimals, resolvedRpc]);

  useEffect(() => {
    let cancelled = false;
    const walletPadded = wallet.toLowerCase().replace("0x", "").padStart(64, "0");

    async function poll() {
      if (inFlightRef.current) return; // no duplicate calls
      inFlightRef.current = true;
      try {
        const [nativeHex, tokenHex] = await Promise.all([
          showNative
            ? (rpcCall(resolvedRpc, "eth_getBalance", [wallet, "latest"]) as Promise<string>)
            : Promise.resolve(null),
          token
            ? (rpcCall(resolvedRpc, "eth_call", [
                { to: token.address, data: `0x70a08231${walletPadded}` },
                "latest",
              ]) as Promise<string>)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;
        if (nativeHex !== null) {
          const n = BigInt(nativeHex);
          setNativeBalance(n);
          setInitialNative((prev) => (prev === null ? n : prev));
        }
        if (tokenHex !== null && tokenHex !== "0x") {
          const t = BigInt(tokenHex);
          setTokenBalance(t);
          setInitialToken((prev) => (prev === null ? t : prev));
        } else if (token && tokenHex === "0x") {
          setTokenBalance(BigInt(0));
          setInitialToken((prev) => (prev === null ? BigInt(0) : prev));
        }
        setError(null);
      } catch (e) {
        if (cancelled) return;
        // Keep last known balance and retry next tick.
        setError(e instanceof Error ? e.message : "Failed to fetch balance");
      } finally {
        inFlightRef.current = false;
        if (!cancelled) setLoading(false);
      }
    }

    void poll();
    const interval = window.setInterval(() => {
      void poll();
    }, Math.max(1000, pollIntervalMs));
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [wallet, network, environment, token?.address, token?.decimals, resolvedRpc, showNative, pollIntervalMs, token]);

  const nativeDelta = nativeBalance !== null && initialNative !== null ? nativeBalance - initialNative : null;
  const tokenDelta = tokenBalance !== null && initialToken !== null ? tokenBalance - initialToken : null;

  return (
    <div className={`rounded-lg border border-outline-variant bg-surface-container-lowest p-4 ${className ?? ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-label text-label-sm text-on-surface-variant">Receiving wallet</p>
          {showExplorerLink ? (
            <a
              href={webExplorerAddressUrl(network, environment, wallet)}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block truncate font-code text-code-sm text-primary hover:underline"
              title={wallet}
            >
              {truncateAddress(wallet)}
            </a>
          ) : (
            <p className="mt-1 truncate font-code text-code-sm text-on-surface" title={wallet}>{truncateAddress(wallet)}</p>
          )}
        </div>
        <div className="flex items-center gap-2 text-on-surface-variant/70">
          {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-label="Refreshing" /> : null}
          <span className="font-label text-label-sm">{variant.name}</span>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {token ? (
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-label text-label-sm text-on-surface-variant">{token.symbol} balance</p>
              <p className="font-headline text-title-lg text-on-surface">
                {tokenBalance === null ? "—" : formatUnits(tokenBalance, token.decimals, 4)}{" "}
                <span className="font-body text-body-sm text-on-surface-variant">{token.symbol}</span>
              </p>
            </div>
            {showDelta && tokenDelta !== null && tokenDelta !== BigInt(0) ? (
              <p className="font-label text-label-md" style={{ color: accentColor }}>
                {tokenDelta > BigInt(0) ? "+" : ""}
                {formatUnits(tokenDelta, token.decimals, 4)} since mount
              </p>
            ) : null}
          </div>
        ) : null}

        {showNative ? (
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-label text-label-sm text-on-surface-variant">{variant.nativeSymbol} (gas)</p>
              <p className="font-body text-body-md text-on-surface">
                {nativeBalance === null ? "—" : formatUnits(nativeBalance, 18, 6)} {variant.nativeSymbol}
              </p>
            </div>
            {showDelta && nativeDelta !== null && nativeDelta !== BigInt(0) ? (
              <p className="font-label text-label-sm text-on-surface-variant">
                {nativeDelta > BigInt(0) ? "+" : ""}
                {formatUnits(nativeDelta, 18, 6)}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="mt-3 font-body text-body-sm text-on-surface-variant/70" role="status">
          Last refresh failed; keeping last known balance. Retrying.
        </p>
      ) : null}
    </div>
  );
}
