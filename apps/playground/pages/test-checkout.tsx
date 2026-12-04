import Head from "next/head";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { ChargeResult, ZeniChainKey, ZeniVerificationResult } from "zenipay";
import { ZeniCheckout, ZeniEnvironmentBadge, ZeniQRHost } from "zenipay-react";
import { createMockWallet } from "@/lib/mockWallet";
import type { MockVerificationScenario } from "@/lib/mockVerify";
import { describeVerification, toPlaygroundPhase } from "@/lib/playgroundState";
import { getPlaygroundZeni } from "@/lib/sdk";

const SCENARIOS: ReadonlyArray<{ value: MockVerificationScenario; label: string }> = [
  { value: "valid", label: "Pago válido" },
  { value: "pending", label: "Pendiente (sin transacción)" },
  { value: "failed", label: "Transacción revertida" },
  { value: "invalid-amount", label: "Monto inválido" },
  { value: "duplicate-reference", label: "referenceId duplicado" },
];

const SDK_STATUSES = [
  "IDLE",
  "LOADING",
  "READY",
  "PENDING_SIGNATURE",
  "SUCCESS",
  "FAILED",
] as const;

function newReferenceId(): string {
  return `ord_${Math.random().toString(36).slice(2, 10)}`;
}

export default function TestCheckoutPage() {
  const { zeni, error: configError } = useMemo(() => getPlaygroundZeni(), []);
  const [amount, setAmount] = useState("0.001");
  const [network, setNetwork] = useState<ZeniChainKey>(() => zeni?.config.defaultChain ?? "base");
  const [referenceId, setReferenceId] = useState(newReferenceId);
  const [chargeResult, setChargeResult] = useState<ChargeResult | null>(null);
  const [reject, setReject] = useState(false);
  const [scenario, setScenario] = useState<MockVerificationScenario>("valid");
  const [verification, setVerification] = useState<ZeniVerificationResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const chain = zeni?.config.chains[network];
  const currency = chain?.nativeCurrency ?? "ETH";
  const chainId = chain?.chainId ?? 0;
  const wallet = useMemo(
    () => (chainId === 0 ? undefined : createMockWallet({ chainId, reject, delayMs: 350 })),
    [chainId, reject],
  );

  function reset(): void {
    setReferenceId(newReferenceId());
    setChargeResult(null);
    setVerification(null);
    setVerifyError(null);
    setScenario("valid");
  }

  function changeNetwork(next: ZeniChainKey): void {
    setNetwork(next);
    setChargeResult(null);
    setVerification(null);
    setVerifyError(null);
    setReferenceId(newReferenceId());
  }

  async function verify(): Promise<void> {
    if (chargeResult === null) {
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    try {
      const response = await fetch("/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          transactionHash: chargeResult.hash,
          expectedAmount: amount,
          referenceId,
          network,
          currency,
          scenario,
        }),
      });
      const payload = (await response.json()) as ZeniVerificationResult | { error?: string };
      if (!response.ok) {
        throw new Error(
          "error" in payload && payload.error !== undefined
            ? payload.error
            : "No se pudo verificar el pago.",
        );
      }
      setVerification(payload as ZeniVerificationResult);
    } catch (error) {
      setVerifyError(error instanceof Error ? error.message : "No se pudo verificar el pago.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <>
      <Head>
        <title>Probar checkout · ZeniPay</title>
        <meta
          name="description"
          content="Checkout, QR y verificación mock de ZeniPay en un entorno de prueba."
        />
      </Head>

      <main className="page">
        <header className="hero">
          <div className="eyebrow">
            <Link href="/">← Volver</Link>
          </div>
          <h1>Probar ZeniPay</h1>
          <p>
            Wallet simulada, QR EIP-681 y verificación mock. Nada de esto mueve fondos
            reales ni consulta la cadena.
          </p>
          {zeni !== null && (
            <ZeniEnvironmentBadge environment={zeni.environment} isTestnet={zeni.isTestnet} />
          )}
        </header>

        {configError !== null && (
          <section className="panel error">
            <h2>Configuración inválida</h2>
            <p>{configError}</p>
            <p className="hint">
              Revisá <code>.env.test</code>: hacen falta <code>ZENIPAY_ENV</code>,{" "}
              <code>ZENIPAY_BASE_ENABLED=true</code> y <code>ZENIPAY_BASE_WALLET</code>.
            </p>
          </section>
        )}

        {zeni !== null && (
          <>
            <section className="panel">
              <h2>Configuración activa</h2>
              <div className="config-grid">
                <div>
                  <span>Ambiente</span>
                  <strong>{zeni.environment}</strong>
                </div>
                <div>
                  <span>Red por defecto</span>
                  <strong>{zeni.config.defaultChain}</strong>
                </div>
                <div>
                  <span>Chain ID</span>
                  <strong>{chainId}</strong>
                </div>
                <div>
                  <span>Modo seguro</span>
                  <strong>{zeni.safeMode ? "sí (hay warnings)" : "no"}</strong>
                </div>
                <div className="wide">
                  <span>Wallet receptora</span>
                  <code>{chain?.wallet ?? "—"}</code>
                </div>
              </div>
            </section>

            <section className="panel">
              <h2>1. Checkout con wallet simulada</h2>
              <p className="hint">
                La wallet devuelve un hash fijo. Si activás el rechazo, vas a ver el error
                tipado <code>ZENI-002_USER_REJECTED</code>.
              </p>

              <div className="form-grid">
                <label>
                  Monto
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                </label>
                <label>
                  Red
                  <select
                    value={network}
                    onChange={(event) => changeNetwork(event.target.value as ZeniChainKey)}
                  >
                    {zeni.config.enabledChains.map((key) => (
                      <option key={key} value={key}>
                        {key} · {zeni.config.chains[key]?.name ?? key}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Moneda
                  <input value={currency} readOnly />
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={reject}
                    onChange={(event) => setReject(event.target.checked)}
                  />
                  Simular rechazo de la wallet
                </label>
              </div>

              <ZeniCheckout
                key={`${network}-${currency}-${referenceId}`}
                zeni={zeni}
                referenceId={referenceId}
                amount={amount}
                currency={currency}
                network={network}
                {...(wallet !== undefined ? { wallet } : {})}
                onSuccess={(result) => {
                  setChargeResult(result);
                  setVerification(null);
                  setVerifyError(null);
                }}
                onError={() => {
                  setChargeResult(null);
                  setVerification(null);
                }}
              />

              {chargeResult !== null && (
                <p className="success">
                  Hash enviado: <code>{chargeResult.hash}</code>
                </p>
              )}
            </section>

            <section className="panel">
              <h2>2. Verificación mock</h2>
              <p className="hint">
                <code>/api/verify</code> simula <code>verifyZeniPayment()</code> sin RPC.
                La idempotencia sí es real dentro del proceso: repetir el mismo{" "}
                <code>referenceId</code> con otro hash devuelve <code>DUPLICATE_REF</code>.
              </p>

              <div className="row">
                <label>
                  Escenario
                  <select
                    value={scenario}
                    onChange={(event) =>
                      setScenario(event.target.value as MockVerificationScenario)
                    }
                  >
                    {SCENARIOS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="button"
                  onClick={() => void verify()}
                  disabled={chargeResult === null || verifying}
                >
                  {verifying ? "Verificando…" : "Verificar pago"}
                </button>
                <button type="button" className="button secondary" onClick={reset}>
                  Nuevo pedido
                </button>
              </div>

              {chargeResult === null && (
                <p className="hint">Completá el checkout para obtener un hash.</p>
              )}

              {verifyError !== null && <p className="error">{verifyError}</p>}

              {verification !== null && (
                <div className={`result result-${verification.status.toLowerCase()}`}>
                  <strong>{verification.status}</strong>
                  <p>{describeVerification(verification.status, verification.reason)}</p>
                  <dl className="result-grid">
                    <div>
                      <dt>Confirmaciones</dt>
                      <dd>{verification.confirmations}</dd>
                    </div>
                    <div>
                      <dt>Chain ID</dt>
                      <dd>{verification.chainId}</dd>
                    </div>
                    <div>
                      <dt>Monto</dt>
                      <dd>
                        {verification.amount} {verification.currency}
                      </dd>
                    </div>
                    <div>
                      <dt>referenceId</dt>
                      <dd>
                        <code>{verification.referenceId}</code>
                      </dd>
                    </div>
                  </dl>
                  <details>
                    <summary>Respuesta completa</summary>
                    <pre>
                      {JSON.stringify(
                        verification,
                        (_key, value) => (typeof value === "bigint" ? value.toString() : value),
                        2,
                      )}
                    </pre>
                  </details>
                </div>
              )}
            </section>

            <section className="panel">
              <h2>3. QR Host</h2>
              <p className="hint">
                El QR no necesita wallet conectada. Podés escanearlo con una wallet en{" "}
                {chain?.name ?? network} o copiar la URI EIP-681.
              </p>
              <ZeniQRHost
                key={`qr-${network}-${currency}-${amount}`}
                zeni={zeni}
                amount={amount}
                currency={currency}
                network={network}
                size={200}
              />
            </section>

            <section className="panel">
              <details>
                <summary>Estados del SDK</summary>
                <ul className="legend">
                  {SDK_STATUSES.map((status) => (
                    <li key={status}>
                      <code>{status}</code> → {toPlaygroundPhase(status)}
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          </>
        )}

        <footer className="footer">
          <span>Playground de prueba · no usa fondos reales</span>
          <Link href="/">Inicio</Link>
        </footer>
      </main>
    </>
  );
}
