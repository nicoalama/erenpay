"use client";

import { useMemo, useState } from "react";
import type { ErenPay, ErenWallet } from "@erenpay/core";
import { createErenPay } from "@erenpay/core";
import { ErenCheckout, ErenEnvironmentBadge, ErenQRHost } from "@erenpay/react";

declare global {
  interface Window {
    ethereum?: {
      request(args: { method: string; params?: unknown[] }): Promise<unknown>;
    };
  }
}

function createInjectedWallet(provider: NonNullable<Window["ethereum"]>): ErenWallet {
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
 * - El bloque `env` de `next.config.mjs` que inlina las `ERENPAY_*`.
 * - `transpilePackages: ["@erenpay/core", "@erenpay/react"]` en el monorepo.
 */
export default function ExamplePage() {
  const [eren] = useState<ErenPay | null>(() => {
    try {
      return createErenPay({ logger: { warn: () => undefined } });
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

  if (eren === null) {
    return (
      <main style={{ maxWidth: 720, margin: "40px auto", fontFamily: "system-ui" }}>
        <h1>ErenPay no está configurado</h1>
        <p>
          Revisá las variables <code>ERENPAY_*</code> y volvé a desplegar. El SDK
          no arranca si falta una variable crítica.
        </p>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 720, margin: "40px auto", fontFamily: "system-ui" }}>
      <ErenEnvironmentBadge environment={eren.environment} isTestnet={eren.isTestnet} />
      <h1>Probar ErenPay</h1>
      <p>
        Red: <strong>{eren.config.defaultChain}</strong> · Wallet receptora:{" "}
        <code>{eren.getChain(eren.config.defaultChain).wallet}</code>
      </p>

      <section>
        <h2>Checkout con wallet</h2>
        <ErenCheckout
          eren={eren}
          referenceId={referenceId}
          amount="0.001"
          currency="ETH"
          network={eren.config.defaultChain}
          {...(wallet !== undefined ? { wallet } : {})}
          onSuccess={(result) => setHash(result.hash)}
        />
        {hash !== null && <p>Hash enviado: <code>{hash}</code></p>}
      </section>

      <section>
        <h2>Cobrar por QR</h2>
        <ErenQRHost
          eren={eren}
          amount="0.001"
          currency="ETH"
          network={eren.config.defaultChain}
        />
      </section>
    </main>
  );
}
