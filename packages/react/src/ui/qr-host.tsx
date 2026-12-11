"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { getWebVariant, resolveWebRpcUrl, type WebEnvironment, type WebNetworkKey } from './networks';

export type QRHostStatus = "idle" | "waiting" | "confirmed" | "expired" | "cancelled" | "error";

export interface QRHostProps {
  amount: string;
  /** ERC-20 token contract address (USDC). */
  token: string;
  /** Receiving wallet (checksummed or lowercase). */
  receivingWallet: string;
  network: WebNetworkKey;
  environment: WebEnvironment;
  /** Optional decimals (USDC = 6). */
  tokenDecimals?: number;
  /** QR size in pixels. */
  size?: number;
  /** Poll interval ms. */
  pollIntervalMs?: number;
  /** Timeout ms; when reached status becomes "expired". 0/undefined = no timeout. */
  timeoutMs?: number;
  /** Start polling for the transfer. */
  active?: boolean;
  onStatusChange?: (status: QRHostStatus) => void;
  onConfirmed?: (txHash: string) => void;
  /** Called on watcher error. */
  onError?: (message: string) => void;
  className?: string;
}

function toBaseUnits(amount: string, decimals: number): bigint {
  const [whole, fraction = ""] = amount.trim().split(".");
  const padded = (fraction + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(`${whole || "0"}${padded}`.replace(/^0+(?=\d)/, ""));
}

function toHexQuantity(value: bigint): string {
  return `0x${value.toString(16)}`;
}

function padAddress(address: string): string {
  return address.toLowerCase().replace(/^0x/, "").padStart(64, "0");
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

/**
 * QR-only component. Renders the EIP-681 payment QR and (optionally) watches the chain
 * for the exact transfer. No labels, no status chrome — compose those around it.
 */
export function QRHost({
  amount,
  token,
  receivingWallet,
  network,
  environment,
  tokenDecimals = 6,
  size = 220,
  pollIntervalMs = 5000,
  timeoutMs = 0,
  active = false,
  onStatusChange,
  onConfirmed,
  onError,
  className,
}: QRHostProps) {
  const variant = getWebVariant(network, environment);
  const rpcUrl = resolveWebRpcUrl(network, environment);
  const startBlockRef = useRef<bigint | null>(null);

  const uri = useMemo(() => {
    const valid = /^\d+(\.\d+)?$/.test(amount) && Number(amount) > 0;
    if (!valid) return null;
    const base = toBaseUnits(amount, tokenDecimals);
    // EIP-681 transfer
    return `ethereum:${token}@${variant.chainId}/transfer?address=${receivingWallet}&uint256=${base.toString(10)}`;
  }, [amount, token, variant.chainId, receivingWallet, tokenDecimals]);

  useEffect(() => {
    if (!active || !uri) {
      onStatusChange?.("idle");
      return;
    }
    let cancelled = false;
    let interval: number | undefined;
    let timeout: number | undefined;
    onStatusChange?.("waiting");
    startBlockRef.current = null;

    async function start() {
      try {
        const blockHex = (await rpcCall(rpcUrl, "eth_blockNumber", [])) as string;
        if (cancelled) return;
        startBlockRef.current = BigInt(blockHex);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "Could not start watcher";
        onError?.(msg);
        onStatusChange?.("error");
        return;
      }

      async function poll() {
        if (cancelled || startBlockRef.current === null) return;
        try {
          const latestHex = (await rpcCall(rpcUrl, "eth_blockNumber", [])) as string;
          const latest = BigInt(latestHex);
          const fromBlock = startBlockRef.current;
          // topic0 = Transfer(address,address,uint256), topic2 = to (recipient)
          const logs = (await rpcCall(rpcUrl, "eth_getLogs", [
            {
              fromBlock: toHexQuantity(fromBlock),
              toBlock: toHexQuantity(latest),
              address: token,
              topics: [null, null, `0x${padAddress(receivingWallet)}`],
            },
          ])) as Array<{ data: string; transactionHash: string; topics: string[] }>;

          const expected = toBaseUnits(amount, tokenDecimals);
          const match = logs.find((log) => {
            if (!log.topics || log.topics.length < 3) return false;
            if (log.topics[2]?.toLowerCase() !== `0x${padAddress(receivingWallet)}`.toLowerCase()) return false;
            try {
              const value = BigInt(log.data);
              return value === expected;
            } catch {
              return false;
            }
          });

          if (cancelled) return;
          if (match?.transactionHash) {
            onConfirmed?.(match.transactionHash);
            onStatusChange?.("confirmed");
            if (interval) window.clearInterval(interval);
            if (timeout) window.clearTimeout(timeout);
          } else {
            // move start forward to avoid re-scanning huge ranges
            startBlockRef.current = latest > BigInt(0) ? latest - BigInt(1) : latest;
          }
        } catch {
          // keep waiting, retry next tick
        }
      }

      void poll();
      interval = window.setInterval(() => void poll(), Math.max(2000, pollIntervalMs));
      if (timeoutMs && timeoutMs > 0) {
        timeout = window.setTimeout(() => {
          if (cancelled) return;
          onStatusChange?.("expired");
          if (interval) window.clearInterval(interval);
        }, timeoutMs);
      }
    }

    void start();
    return () => {
      cancelled = true;
      if (interval) window.clearInterval(interval);
      if (timeout) window.clearTimeout(timeout);
    };
  }, [active, uri, rpcUrl, token, receivingWallet, amount, tokenDecimals, pollIntervalMs, timeoutMs, onConfirmed, onError, onStatusChange]);

  return (
    <div className={`inline-flex rounded-xl border border-outline-variant bg-white p-4 ${className ?? ""}`}>
      {uri ? (
        <QRCodeCanvas value={uri} size={size} marginSize={2} bgColor="#FFFFFF" fgColor="#111418" />
      ) : (
        <div
          className="flex items-center justify-center rounded bg-surface-container-low"
          style={{ width: size, height: size }}
          aria-label="Invalid amount"
        >
          <p className="px-4 text-center font-body text-body-sm text-on-surface-variant">Invalid amount</p>
        </div>
      )}
    </div>
  );
}
