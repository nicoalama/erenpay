"use client";

import { useEffect, useState } from "react";
import { LogOut, Wallet } from "lucide-react";

type EthereumProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

export interface WalletConnectButtonProps {
  /** Called with the connected address. */
  onConnect?: (address: string) => void;
  onDisconnect?: () => void;
  /** Label when disconnected. */
  label?: string;
  /** Expected chain id (decimal). When set, shows a mismatch notice. */
  expectedChainId?: number;
  /** Accent color (any CSS color). */
  accentColor?: string;
  /** Text color on accent. */
  accentTextColor?: string;
  className?: string;
}

function truncateAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

export function WalletConnectButton({
  onConnect,
  onDisconnect,
  label = "Connect wallet",
  expectedChainId,
  accentColor = "#4FDBC8",
  accentTextColor = "#003731",
  className,
}: WalletConnectButtonProps) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasProvider, setHasProvider] = useState<boolean>(true);

  useEffect(() => {
    const eth = typeof window !== "undefined" ? window.ethereum : undefined;
    setHasProvider(Boolean(eth));
    if (!eth) return;

    let cancelled = false;
    (async () => {
      try {
        const accounts = (await eth.request({ method: "eth_accounts" })) as string[];
        const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
        if (cancelled) return;
        if (Array.isArray(accounts) && accounts[0]) setAddress(accounts[0]);
        if (typeof chainHex === "string") setChainId(Number.parseInt(chainHex, 16));
      } catch {
        // no-op: wallet not ready
      }
    })();

    const onAccounts = (accs: unknown) => {
      const list = Array.isArray(accs) ? (accs as string[]) : [];
      const next = list[0] ?? null;
      setAddress(next);
      if (!next) onDisconnect?.();
      else onConnect?.(next);
    };
    const onChain = (hex: unknown) => {
      if (typeof hex === "string") setChainId(Number.parseInt(hex, 16));
    };

    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      cancelled = true;
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, [onConnect, onDisconnect]);

  async function connect() {
    const eth = window.ethereum;
    if (!eth) {
      setHasProvider(false);
      setError("No wallet detected. Install a browser wallet (e.g. MetaMask) to continue.");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
      const next = Array.isArray(accounts) ? accounts[0] : undefined;
      if (next) {
        setAddress(next);
        onConnect?.(next);
      }
      if (typeof chainHex === "string") setChainId(Number.parseInt(chainHex, 16));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect the wallet.");
    } finally {
      setConnecting(false);
    }
  }

  function disconnect() {
    setAddress(null);
    setError(null);
    onDisconnect?.();
  }

  const mismatch = expectedChainId !== undefined && chainId !== null && chainId !== expectedChainId;

  if (!hasProvider) {
    return (
      <div className={`flex flex-col gap-2 ${className ?? ""}`}>
        <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4">
          <p className="font-label text-label-lg text-on-surface">No wallet detected</p>
          <p className="mt-1 font-body text-body-sm text-on-surface-variant">
            Install a browser wallet like MetaMask, then reload this page to connect.
          </p>
          <a
            href="https://metamask.io/download/"
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex font-label text-label-md text-primary hover:underline"
          >
            Get MetaMask
          </a>
        </div>
      </div>
    );
  }

  if (address) {
    return (
      <div className={`flex flex-col gap-2 ${className ?? ""}`}>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-3">
          <div className="min-w-0">
            <p className="font-label text-label-sm text-on-surface-variant">Connected</p>
            <p className="truncate font-code text-code-sm text-on-surface" title={address}>{truncateAddress(address)}</p>
            {chainId !== null ? (
              <p className="font-body text-body-sm text-on-surface-variant/80">Chain ID: {chainId}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={disconnect}
            className="inline-flex items-center gap-2 rounded-full border border-outline-variant px-3 py-2 font-label text-label-sm text-on-surface-variant transition-colors hover:border-error hover:text-error"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Disconnect
          </button>
        </div>
        {mismatch ? (
          <p className="font-body text-body-sm text-error" role="status">
            Wrong network (chain {chainId}). Switch to chain {expectedChainId} in your wallet.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <button
        type="button"
        onClick={() => void connect()}
        disabled={connecting}
        style={{ backgroundColor: accentColor, color: accentTextColor }}
        className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-label text-label-lg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Wallet className="h-4 w-4" aria-hidden="true" />
        {connecting ? "Connecting…" : label}
      </button>
      {error ? <p className="font-body text-body-sm text-error" role="status">{error}</p> : null}
      <p className="font-body text-body-sm text-on-surface-variant/70">Connects your browser wallet. No keys or seed phrases are ever requested.</p>
    </div>
  );
}
