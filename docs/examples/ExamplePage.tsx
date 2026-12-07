"use client";

import { useMemo, useState } from "react";
import type { ZeniPay, ZeniWallet } from "@zenipay/core";
import { createZeniPay } from "@zenipay/core";
import { ZeniCheckout, ZeniEnvironmentBadge, ZeniQRHost } from "@zenipay/react";

declare global {
  interface Window {
    ethereum?: {
      request(args: { method: string; params?: unknown[] }): Promise<unknown>;
    };
  }
}

function createInjectedWallet(provider: NonNullable<Window["ethereum"]>): ZeniWallet {
  return {
    async getChainId() {
      return Number(await provider.request({ method: "eth_chainId" }));
    },
    async getBalance() {
      const value = (await provider.request({
        method: "eth_getBalance",
        params: ["latest"],
      })) as string;
      return BigInt(value);
    },
    async sendTransaction(transaction) {
      return (await provider.request({
        method: "eth_sendTransaction",
        params: [
          {
            to: transaction.to,
            value: `0x${transaction.value.toString(16)}`,
            ...(transaction.data !== undefined ? { data: transaction.data } : {}),
          },
        ],
      })) as `0x${string}`;
    },
  };
}

/**
 * Ejemplo copiable para Next.js (App Router).
 *
 * Requiere:
 * - Las variables de `docs/examples/.env.example`.
 * - El bloque `env` de `next.config.mjs` que inlina las `ZENIPAY_*`.
 * - `transpilePackages: ["@zenipay/core", "@zenipay/react"]` en el monorepo.
 */
export default function ExamplePage() {
  const [zeni] = useState<ZeniPay | null>(() => {
    try {
      return createZeniPay({ logger: { warn: () => undefined } });
    } catch (error) {
      console.error(error);
      return null;
    }
  });
  const [referenceId] = useState(() => `ord_${crypto.randomUUID()}`);
  const [hash, setHash] = useState<`0x${string}` | null>(null);
  const wallet = useMemo(
    () => (window.ethereum ? createInjectedWallet(window.ethereum) : undefined),
    [],
  );

  if (zeni === null) {
    return (
      <main style={{ maxWidth: 720, margin: "40px auto", fontFamily: "system-ui" }}>
        <h1>ZeniPay no está configurado</h1>
        <p>
          Revisá las variables <code>ZENIPAY_*</code> y volvé a desplegar. El SDK
          no arranca si falta una variable crítica.
        </p>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 720, margin: "40px auto", fontFamily: "system-ui" }}>
      <ZeniEnvironmentBadge environment={zeni.environment} isTestnet={zeni.isTestnet} />
      <h1>Probar ZeniPay</h1>
      <p>
        Red: <strong>{zeni.config.defaultChain}</strong> · Wallet receptora:{" "}
        <code>{zeni.getChain(zeni.config.defaultChain).wallet}</code>
      </p>

      <section>
        <h2>Checkout con wallet</h2>
        <ZeniCheckout
          zeni={zeni}
          referenceId={referenceId}
          amount="0.001"
          currency="ETH"
          network={zeni.config.defaultChain}
          {...(wallet !== undefined ? { wallet } : {})}
          onSuccess={(result) => setHash(result.hash)}
        />
        {hash !== null && <p>Hash enviado: <code>{hash}</code></p>}
      </section>

      <section>
        <h2>Cobrar por QR</h2>
        <ZeniQRHost
          zeni={zeni}
          amount="0.001"
          currency="ETH"
          network={zeni.config.defaultChain}
        />
      </section>
    </main>
  );
}
