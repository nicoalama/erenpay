import Head from "next/head";
import Link from "next/link";

export default function Home() {
  return (
    <>
      <Head>
        <title>ZeniPay Playground</title>
        <meta name="description" content="Playground de ZeniPay: checkout, QR y verificación mock." />
      </Head>
      <main className="page">
        <header className="hero">
          <div className="eyebrow">ZeniPay · Fase 4</div>
          <h1>Playground</h1>
          <p>
            Probá el checkout, el QR EIP-681 y la verificación de pagos sin mover fondos
            reales. Todo corre con variables de entorno de prueba y una wallet simulada.
          </p>
        </header>

        <section className="panel">
          <h2>Qué podés probar</h2>
          <ul>
            <li>
              <strong>Checkout:</strong> <code>ZeniCheckout</code> con una wallet simulada,
              estados de firma, éxito y rechazo.
            </li>
            <li>
              <strong>QR Host:</strong> URI EIP-681 y QR sin wallet conectada, con copia
              manual del código.
            </li>
            <li>
              <strong>Verificación mock:</strong> estados <code>VALID</code>,{" "}
              <code>PENDING</code>, <code>FAILED</code>, <code>INVALID</code> y{" "}
              <code>DUPLICATE_REF</code> sin llamar a la cadena.
            </li>
            <li>
              <strong>Badge de ambiente:</strong> aviso visible de que estás en{" "}
              <code>dev</code>/<code>testnet</code>.
            </li>
          </ul>
          <Link className="button" href="/test-checkout">
            Abrir el playground →
          </Link>
        </section>

        <section className="panel">
          <h2>Cómo correrlo</h2>
          <pre>
            <code>pnpm --filter zenipay-playground dev</code>
          </pre>
          <p className="hint">
            El comando carga <code>.env.test</code> con Base Sepolia y una wallet
            receptora ficticia. No necesitás configurar nada más.
          </p>
        </section>

        <footer className="footer">
          <span>ZeniPay · non-custodial</span>
          <a href="https://github.com/nicoalama/zenipay">Repo</a>
        </footer>
      </main>
    </>
  );
}
