"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { ArrowRight, BadgeCheck, Loader2, ShoppingCart, X, FlaskConical } from "lucide-react";
import {
  createPreviewPaymentAdapter,
  createReferenceId,
  type CheckoutPaymentAdapter,
  type CheckoutPaymentResult,
  type CheckoutProgress,
} from './payment-adapter';
import {
  getWebVariant,
  resolveWebRpcUrl,
  resolveWebUsdcToken,
  webExplorerTxUrl,
  type WebEnvironment,
  type WebNetworkKey,
} from './networks';

const TRANSFER_EVENT_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export type MultiChainCheckoutStatus =
  | "IDLE"
  | "LOADING"
  | "READY"
  | "PENDING_SIGNATURE"
  | "SUCCESS"
  | "VALIDATING"
  | "CONFIRMED"
  | "FAILED";

export interface CheckoutTokenOption {
  symbol: string;
  /** ERC-20 contract address per network (use the current environment's address). */
  addresses: Partial<Record<WebNetworkKey, string>>;
  decimals?: number;
}

export interface MultiChainCheckoutProps {
  amount: string;
  /** Initial currency/token symbol. */
  currency?: string;
  /** Tokens the user can choose from. When omitted, a USDC option per network is used. */
  tokens?: CheckoutTokenOption[];
  /** Initial network. */
  network: WebNetworkKey;
  /** Networks the user can choose from. Defaults to [network]. */
  networks?: WebNetworkKey[];
  environment: WebEnvironment;
  referenceId?: string;
  /** Receiving wallet (used for QR + on-chain detection). */
  receivingWallet?: string;
  /** ERC-20 token contract override. When set, it takes precedence over the selected token. */
  token?: string;
  /** RPC URL. Resolved from network/env when omitted. */
  rpcUrl?: string;
  /** Payment adapter. Defaults to a simulated preview adapter. */
  adapter?: CheckoutPaymentAdapter;
  onSuccess?: (result: CheckoutPaymentResult) => void;
  onError?: (error: Error) => void;
  onStatusChange?: (status: MultiChainCheckoutStatus) => void;
  onNetworkChange?: (network: WebNetworkKey) => void;
  onCurrencyChange?: (currency: string) => void;
  /** Header label next to the cart icon. */
  label?: string;
  /** Main title (e.g. product/order name). */
  title?: string;
  /** Small description under the title. */
  description?: string;
  /** Show the "ErenPay" brand badge. */
  showBrandBadge?: boolean;
  /** Accent color (any CSS color). */
  accentColor?: string;
  /** Text color on accent surfaces. */
  accentTextColor?: string;
  /** QR overlay backdrop opacity (0-100). Default 50. */
  overlayOpacity?: number;
  /** QR overlay backdrop blur in px. Default 12. */
  overlayBlurPx?: number;
  /** Text color over the QR overlay. */
  overlayTextColor?: string;
  className?: string;
}

function toBaseUnits(amount: string, decimals = 6): string {
  const [whole, fraction = ""] = amount.split(".");
  const padded = (fraction + "0".repeat(decimals)).slice(0, decimals);
  return `${whole ?? "0"}${padded}`.replace(/^0+(?=\d)/, "");
}

function truncateHash(hash: string): string {
  return hash.length > 14 ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : hash;
}

const previewAdapter = createPreviewPaymentAdapter();

export function MultiChainCheckout({
  amount,
  currency = "USDC",
  tokens,
  network,
  networks,
  environment,
  referenceId,
  receivingWallet,
  token,
  rpcUrl,
  adapter = previewAdapter,
  onSuccess,
  onError,
  onStatusChange,
  onNetworkChange,
  onCurrencyChange,
  label = "Checkout",
  title = "Payment",
  description = "1 item",
  showBrandBadge = true,
  accentColor = "#4FDBC8",
  accentTextColor = "#003731",
  overlayOpacity = 50,
  overlayBlurPx = 12,
  overlayTextColor = "#F5F7FA",
  className,
}: MultiChainCheckoutProps) {
  const options = (networks && networks.length > 0 ? networks : [network]);
  const [selectedNetwork, setSelectedNetwork] = useState<WebNetworkKey>(network);
  const [selectedCurrency, setSelectedCurrency] = useState(currency);

  useEffect(() => {
    setSelectedNetwork(network);
  }, [network]);
  useEffect(() => {
    setSelectedCurrency(currency);
  }, [currency]);

  const activeNetwork: WebNetworkKey = (options.includes(selectedNetwork) ? selectedNetwork : options[0]) ?? "base";

  const tokenOptions: CheckoutTokenOption[] = (tokens && tokens.length > 0)
    ? tokens
    : [{ symbol: "USDC", addresses: {} }];
  const fallbackToken: CheckoutTokenOption = tokenOptions[0] ?? { symbol: "USDC", addresses: {} };
  const activeCurrency = tokenOptions.some((t) => t.symbol === selectedCurrency)
    ? selectedCurrency
    : fallbackToken.symbol;
  const activeTokenOption = tokenOptions.find((t) => t.symbol === activeCurrency) ?? fallbackToken;
  const activeDecimals = activeTokenOption.decimals ?? 6;
  const variant = getWebVariant(activeNetwork, environment);
  const resolvedFromMap = resolveWebUsdcToken(activeNetwork, environment);
  const tokenFromOption = activeTokenOption.addresses[activeNetwork];
  const effectiveToken = token ?? tokenFromOption ?? (activeCurrency === "USDC" ? resolvedFromMap : undefined);
  const effectiveRpc = rpcUrl ?? resolveWebRpcUrl(activeNetwork, environment);
  const isTestnet = environment !== "prod";

  const [status, setStatus] = useState<MultiChainCheckoutStatus>("IDLE");
  const [error, setError] = useState<string | null>(null);
  const [_result, setResult] = useState<CheckoutPaymentResult | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [qrUri, setQrUri] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [isPollingQr, setIsPollingQr] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const busy =
    status === "LOADING" ||
    status === "READY" ||
    status === "PENDING_SIGNATURE" ||
    status === "VALIDATING";

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  function reset() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("IDLE");
    setResult(null);
    setError(null);
    setShowQr(false);
    setQrUri(null);
    setTxHash(null);
    setIsPollingQr(false);
    setSelectedNetwork(network);
    setSelectedCurrency(currency);
  }

  async function handlePay() {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("LOADING");
    setResult(null);
    setError(null);
    setShowQr(false);
    setQrUri(null);
    setTxHash(null);
    setIsPollingQr(false);

    try {
      const payment = await adapter.charge(
        {
          amount,
          currency: activeCurrency,
          network: activeNetwork,
          referenceId: referenceId ?? createReferenceId(),
        },
        {
          signal: controller.signal,
          onStatus: (next) => {
            if (!controller.signal.aborted) setStatus(next as CheckoutProgress);
          },
        },
      );

      if (!controller.signal.aborted) {
        // Build a real EIP-681 URI when we know wallet+token, else fall back to adapter.
        const uri =
          receivingWallet && effectiveToken
            ? `ethereum:${effectiveToken}@${variant.chainId}/transfer?address=${receivingWallet}&uint256=${toBaseUnits(amount, activeDecimals)}`
            : payment.requestUri ?? null;
        if (uri) {
          setQrUri(uri);
          setShowQr(true);
        }
        setStatus("SUCCESS");
        setResult(payment);
        onSuccess?.(payment);
      }
    } catch (caught) {
      if (controller.signal.aborted) return;
      const err = caught instanceof Error ? caught : new Error("The payment could not be completed.");
      setStatus("FAILED");
      setError(err.message);
      onError?.(err);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function handleCloseQr() {
    setIsPollingQr(false);
    setShowQr(false);
    reset();
  }

  // On-chain detection: when QR is shown for a real USDC transfer, watch the chain.
  useEffect(() => {
    if (!showQr || status !== "SUCCESS") return;
    const canPoll = Boolean(receivingWallet && effectiveToken);
    if (!canPoll || !receivingWallet || !effectiveToken) {
      // Simulated confirmation for non-USDC / no-wallet demo paths.
      const timer = window.setTimeout(() => {
        setStatus("VALIDATING");
        window.setTimeout(() => {
          setStatus("CONFIRMED");
        }, 1200);
      }, 1200);
      return () => window.clearTimeout(timer);
    }

    let cancelled = false;
    let interval: number | undefined;
    const token = effectiveToken as string;
    const expected = toBaseUnits(amount, activeDecimals);
    const recipientTopic = `0x${receivingWallet.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;

    async function rpc(methodName: string, params: unknown): Promise<unknown> {
      const response = await fetch(effectiveRpc, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: methodName, params }),
      });
      const json = (await response.json()) as { result?: unknown };
      return json.result;
    }

    void (async () => {
      try {
        const blockHex = (await rpc("eth_blockNumber", [])) as string;
        if (cancelled) return;
        const fromBlock = `0x${BigInt(blockHex).toString(16)}`;
        const check = async () => {
          try {
            const logs = (await rpc("eth_getLogs", [
              {
                address: token,
                topics: [TRANSFER_EVENT_TOPIC, null, recipientTopic],
                fromBlock,
                toBlock: "latest",
              },
            ])) as Array<{ data: string; transactionHash: string }> | undefined;
            if (cancelled || !Array.isArray(logs)) return;
            for (const log of logs) {
              if (BigInt(log.data).toString() === expected) {
                setTxHash(log.transactionHash);
                setIsPollingQr(false);
                setStatus("CONFIRMED");
                return;
              }
            }
          } catch {
            // keep polling
          }
        };
        setIsPollingQr(true);
        await check();
        if (!cancelled) {
          interval = window.setInterval(() => {
            void check();
          }, 4000);
        }
      } catch {
        // RPC unreachable: leave QR open
      }
    })();

    return () => {
      cancelled = true;
      if (interval !== undefined) window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showQr, qrUri, activeCurrency, activeNetwork, environment, receivingWallet, effectiveToken, effectiveRpc, amount, activeDecimals]);

  const isQrOpen = showQr && qrUri !== null && (status === "SUCCESS" || status === "VALIDATING" || status === "CONFIRMED");
  const isConfirmed = status === "CONFIRMED";

  return (
    <div
      aria-busy={busy}
      className={`relative mx-auto flex w-full max-w-md flex-col gap-6 rounded-xl border border-outline-variant bg-surface-container-low p-6 lg:p-8 ${className ?? ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 font-label text-label-md text-on-surface-variant">
          <ShoppingCart className="h-4 w-4" style={{ color: accentColor }} aria-hidden="true" />
          {label}
        </span>
        <div className="flex items-center gap-2">
          {showBrandBadge ? (
            <span
              className="rounded-full border px-3 py-1 font-label text-label-md"
              style={{ borderColor: `${accentColor}55`, color: accentColor }}
            >
              ErenPay
            </span>
          ) : null}
          {isTestnet ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant px-2 py-1 font-label text-label-sm text-on-surface-variant">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Testnet
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex items-start justify-between gap-4 border-b border-outline-variant pb-4">
        <div className="flex flex-col gap-1">
          <span className="font-body text-body-md text-on-surface">{title}</span>
          <span className="font-body text-body-sm text-on-surface-variant">{description}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="font-display text-display-md-mobile tabular-nums text-on-surface">
            ${amount}
          </span>
          <span className="font-label text-label-sm text-on-surface-variant">USD</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-outline-variant bg-surface-container-lowest p-4 font-code text-code-sm">
        <div className="flex items-center justify-between gap-3 text-on-surface-variant">
          <span>Network</span>
          {options.length > 1 ? (
            <select
              value={activeNetwork}
              onChange={(e) => {
                const next = e.target.value as WebNetworkKey;
                setSelectedNetwork(next);
                onNetworkChange?.(next);
              }}
              disabled={busy || showQr}
              className="rounded-md border border-outline-variant bg-surface-container-low px-2 py-1 font-code text-code-sm text-on-surface outline-none disabled:opacity-60"
              aria-label="Select network"
            >
              {options.map((k) => {
                const v = getWebVariant(k, environment);
                return (
                  <option key={k} value={k}>
                    {v.name}
                  </option>
                );
              })}
            </select>
          ) : (
            <span className="text-on-surface">{variant.name}</span>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 text-on-surface-variant">
          <span>Currency</span>
          {tokenOptions.length > 1 ? (
            <select
              value={activeCurrency}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedCurrency(next);
                onCurrencyChange?.(next);
              }}
              disabled={busy || showQr}
              className="rounded-md border border-outline-variant bg-surface-container-low px-2 py-1 font-code text-code-sm text-on-surface outline-none disabled:opacity-60"
              aria-label="Select currency"
            >
              {tokenOptions.map((tok) => (
                <option key={tok.symbol} value={tok.symbol}>
                  {tok.symbol}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-on-surface">{activeCurrency}</span>
          )}
        </div>
        <div className="flex items-center justify-between text-on-surface-variant">
          <span>ErenPay fee</span>
          <span style={{ color: accentColor }}>$0.00</span>
        </div>
      </div>

      {!effectiveToken ? (
        <p className="font-body text-body-sm text-error" role="status">No token contract configured for {activeCurrency} on this network.</p>
      ) : null}
      {error ? (
        <p className="font-body text-body-sm text-error" role="status">{error}</p>
      ) : null}

      {isConfirmed ? (
        <div className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface-container-lowest p-4">
          <div className="flex items-center gap-2" style={{ color: accentColor }}>
            <BadgeCheck className="h-5 w-5" aria-hidden="true" />
            <span className="font-label text-label-lg">Payment confirmed</span>
          </div>
          {txHash ? (
            <a
              href={webExplorerTxUrl(activeNetwork, environment, txHash) ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="font-code text-code-sm underline-offset-4 hover:underline"
              style={{ color: accentColor }}
            >
              View transaction ({truncateHash(txHash)})
            </a>
          ) : null}
          <button
            type="button"
            onClick={reset}
            className="mt-1 inline-flex w-fit items-center gap-2 rounded-full border border-outline-variant px-4 py-2 font-label text-label-sm text-on-surface-variant hover:border-primary hover:text-primary"
          >
            New payment
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void handlePay()}
          disabled={busy || !effectiveToken}
          aria-busy={busy}
          style={{ backgroundColor: accentColor, color: accentTextColor }}
          className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-label text-label-lg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {status === "PENDING_SIGNATURE"
            ? "Confirm in your wallet…"
            : busy
              ? "Processing…"
              : `Pay ${amount} ${activeCurrency}`}
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </button>
      )}

      {/* QR overlay */}
      {isQrOpen ? (
        <div
          className="absolute inset-0 flex items-center justify-center rounded-xl p-6 lg:p-8"
          style={{ backgroundColor: `rgba(0, 0, 0, ${Math.min(100, Math.max(0, overlayOpacity)) / 100})`, backdropFilter: `blur(${overlayBlurPx}px)` }}
        >
          <div className="relative flex h-full w-full flex-col items-center justify-center gap-4">
            <button
              type="button"
              onClick={handleCloseQr}
              className="absolute right-0 top-0 inline-flex h-7 w-7 items-center justify-center rounded-full bg-on-surface/10 transition-colors hover:bg-on-surface/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              style={{ color: overlayTextColor }}
              aria-label="Close QR"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="rounded-md bg-white p-4">
              <QRCodeCanvas size={240} value={qrUri} bgColor="#ffffff" fgColor="#111418" />
            </div>

            {status === "CONFIRMED" ? (
              <div className="flex items-center gap-2" style={{ color: accentColor }}>
                <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                <span className="font-body text-body-sm" style={{ color: overlayTextColor }}>Payment confirmed</span>
              </div>
            ) : isPollingQr ? (
              <div className="flex items-center gap-2" style={{ color: overlayTextColor }}>
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: accentColor }} aria-hidden="true" />
                <span className="font-body text-body-sm">Waiting for payment on-chain…</span>
              </div>
            ) : (
              <p className="text-center font-body text-body-sm" style={{ color: overlayTextColor, opacity: 0.8 }}>
                Scan with your wallet app to pay
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
