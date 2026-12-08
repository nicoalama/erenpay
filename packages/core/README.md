# @zenipay/core

Motor de cobros cripto **non-custodial** y embebible para apps React/Next.js.
La app host define monto, red y activo; ZeniPay ejecuta o prepara la
transferencia **sin custodia ni servidor central**. La configuración crítica
se lee de **variables de entorno** (`ZENIPAY_*`): no hay administración en
caliente ni claves en el SDK.

> Filosofía: pagos abiertos a cualquier cripto/red que el host configure por
> `.env`. Las stablecoins son el uso probable, no el nicho. Las
> suscripciones —cuando lleguen— quedan limitadas a stablecoins EVM.

- Repositorio: https://github.com/nicoalama/zenipay
- Documentación web: https://zenipay.vercel.app/docs
- Licencia: MIT · Node.js 18+

## Instalación

```bash
npm install @zenipay/core
# npm install @zenipay/react   # opcional: hooks y componentes React
```

## Quickstart (EVM)

```env
ZENIPAY_ENV=testnet
ZENIPAY_BASE_ENABLED=true
ZENIPAY_BASE_WALLET=0xTuWalletReceptora
```

```ts
import { createZeniPay } from "@zenipay/core";

const zeni = createZeniPay();
console.log(zeni.environment); // "testnet" | "prod"

const pago = await zeni.charge(
  { amount: "49.00", currency: "USDC", network: "base", referenceId: "ord_12345" },
  { wallet }, // ZeniWallet adaptada por el host (MetaMask, WalletConnect, etc.)
);
```

- `currency` nativa de red (ETH, POL, BNB…) no necesita `token`.
- Un ERC-20/BEP-20 lo aporta el host por cobro:
  `token: { address: "0x…", decimals: 6 }`. **Nunca se asumen decimales**
  (el USDC en BSC usa 18, no 6). USDC verificado on-chain en Sepolia y
  Base Sepolia viene como default del registro; en el resto, token explícito.
- Antes de firmar se validan red y saldo (`checkPaymentReadiness()` →
  `READY | CHAIN_MISMATCH | INSUFFICIENT_FUNDS`).
- Errores tipados (`ZeniError` con `code`, `type` y `retryable`):
  `UserRejectionError`, `InsufficientFundsError`, `ChainMismatchError`,
  `MissingTokenError`, `UnsupportedCurrencyError`, `IdempotencyError`,
  `NetworkError`, `TransactionError`, entre otros.

### Idempotencia

Cada `referenceId` es **global**: se registra antes de enviar, repetir el
mismo cobro devuelve el resultado previo sin volver a firmar, y reusarlo con
otro monto/red/token lanza `IdempotencyError`. Para producción, el host
inyecta su `ReferenceStore` (DB con restricción única o Redis `SET NX`); el
SDK incluye `InMemoryReferenceStore` para un proceso.

### QR sin wallet conectada

```ts
const pedido = zeni.generatePaymentRequest({
  amount: "49.00", currency: "ETH", network: "base",
});
pedido.uri; // EIP-681: ethereum:<wallet>@<chainId>?value=<wei>
```

### Verificación on-chain (lado servidor del host)

```ts
const verificacion = await zeni.verifyPayment({
  transactionHash: "0x…",
  expectedAmount: "49.00",
  referenceId: "ord_12345",
  network: "base",
  minConfirmations: 3,
});
// VALID | PENDING | FAILED | INVALID | DUPLICATE_REF
```

No confíes en lo que reporta el cliente: verificá destino, monto exacto,
token y confirmaciones contra la cadena antes de entregar el pedido.

## Redes soportadas

Empezá siempre en **testnet** (`ZENIPAY_ENV=testnet`).

| Familia | Redes | Testnet | Cómo se paga | Verificación |
|---|---|---|---|---|
| EVM | Ethereum, Base, Polygon, BSC | Sepolia · Base Sepolia · Amoy · Chapel | La wallet del usuario firma (`0x…`) | `verifyPayment()` |
| Solana | mainnet-beta | devnet | **La wallet del usuario firma** (Phantom/Solflare vía adapter del host); SOL o cualquier SPL configurado | Firma + transferencia parseada (`confirmed`/`finalized`) |
| Tron | mainnet | Nile | La wallet del usuario firma (TronLink/TronWeb del host); TRX o cualquier TRC-20. Sin gas: energía/bandwidth (`feeLimitSun`) | txid + bloque + `receipt` contra el nodo |
| Bitcoin on-chain | mainnet | testnet | QR BIP21 — el pagador paga desde su wallet; el SDK no firma | txid contra API Esplora (destino, sats, confirmaciones) |
| Lightning | — | — | Factura BOLT11 creada por el **executor del host** (su nodo/LNbits). Sin executor, error explícito: nunca se simula | Invoice liquidada, por **monto neto** acreditado |

Subpaths tree-shakables por familia (solo pagás el peso que importás):

```ts
import { createSolanaAdapter } from "@zenipay/core/solana";
import { createTronAdapter, createTronGridClient } from "@zenipay/core/tron";
import { createBitcoinAdapter, createEsploraClient } from "@zenipay/core/bitcoin";
import { createLightningAdapter, createLnbitsExecutor } from "@zenipay/core/lightning";
```

```ts
const solana = createSolanaAdapter(solanaConfig, rpc);
await solana.charge({ amount: "10", currency: "USDC", tokenMint }, phantomAdapter);

const tron = createTronAdapter(tronConfig, createTronGridClient(nodeUrl));
await tron.charge({ amount: "5", currency: "USDT", tokenAddress }, tronLinkAdapter);

const bitcoin = createBitcoinAdapter(bitcoinConfig, createEsploraClient(explorerApiUrl));
bitcoin.createPaymentRequest({ amount: "0.001" }); // QR BIP21

const lightning = createLightningAdapter(
  lightningConfig,
  createLnbitsExecutor({ baseUrl, invoiceKey }), // LNbits del host
);
await lightning.createPaymentRequest({ amount: "0.001", memo: "Orden 123" });
```

## Variables de entorno

Un bloque `ZENIPAY_<RED>_*` por red/familia. Regla general: por red
habilitada es obligatorio `_ENABLED` + `_WALLET` (excepto Lightning, solo
`_ENABLED`); el endpoint y `_CURRENCIES` son opcionales. Lo demás —wallet que
firma, mint/contrato y decimales del token, executor LNbits— vive en código
o en el cobro, **nunca en `.env`** (y ninguna clave privada, jamás).

| Variable | Obligatoria | Notas |
|---|---|---|
| `ZENIPAY_ENV` | **Sí, siempre** | `testnet` o `prod`; elige el entorno para **todas** las familias (no hay switch por red) |
| `ZENIPAY_DEFAULT_CHAIN` | No | Red EVM por defecto si el cobro no especifica red; debe estar habilitada |
| `ZENIPAY_<RED>_ENABLED` | Para usar la red | `true`/`false`. `createZeniPay()` exige al menos una red EVM habilitada |
| `ZENIPAY_<RED>_WALLET` | Sí, si está habilitada (excepto Lightning) | Dirección receptora pública: EVM `0x…`, Solana base58, Tron `T…`, Bitcoin |
| `ZENIPAY_<RED>_RPC_URL` | No | Endpoint propio; si falta se usa el default público de la red (solo desarrollo) |
| `ZENIPAY_<RED>_CURRENCIES` | No | Lista separada por comas; defaults por red si se omite |

El endpoint cambia de nombre según familia: `_RPC_URL` en EVM y Solana,
`ZENIPAY_TRON_NODE_URL` en Tron, `ZENIPAY_BITCOIN_EXPLORER_API_URL` en
Bitcoin. Lightning no lleva wallet en `.env`: solo
`ZENIPAY_LIGHTNING_ENABLED` (+ `_CURRENCIES` opcional) y el executor inyectado
en código.

```env
# Solana (testnet = devnet)
ZENIPAY_SOLANA_ENABLED=true
ZENIPAY_SOLANA_WALLET=TuDireccionPublicaBase58
ZENIPAY_SOLANA_RPC_URL=https://api.devnet.solana.com
ZENIPAY_SOLANA_CURRENCIES=SOL,USDC

# Tron (testnet = Nile)
ZENIPAY_TRON_ENABLED=true
ZENIPAY_TRON_WALLET=TuDireccionT...
ZENIPAY_TRON_NODE_URL=https://nile.trongrid.io
ZENIPAY_TRON_CURRENCIES=TRX,USDT

# Bitcoin (testnet)
ZENIPAY_BITCOIN_ENABLED=true
ZENIPAY_BITCOIN_WALLET=bc1...
ZENIPAY_BITCOIN_EXPLORER_API_URL=https://blockstream.info/testnet/api

# Lightning (sin wallet en .env: cobra contra el nodo/LNbits del host)
ZENIPAY_LIGHTNING_ENABLED=true
ZENIPAY_LIGHTNING_CURRENCIES=BTC
```

Ver el bloque completo comentado en
[`packages/core/.env.example`](https://github.com/nicoalama/zenipay/blob/main/packages/core/.env.example)
y la guía paso a paso en
[`docs/multichain-enablement.md`](https://github.com/nicoalama/zenipay/blob/main/docs/multichain-enablement.md).

## Límites (alcance actual)

- **Pagos únicos**: toda red habilitada, cualquier activo que el host
  configure. El pagador paga siempre el gas/fee en la moneda nativa de la red.
- **Suscripciones**: no están en 0.2.x. Planeadas para v1.2.0, solo EVM y
  solo stablecoins.
- **Webhooks**: no están en 0.2.x. La verificación es pull-based
  (`verifyPayment`); el diseño (indexador + webhooks firmados) está en
  construcción y su implementación queda registrada como seguimiento.
- Sin bridge ni swap: cada pago se liquida en su propia red.
- **Non-custodial siempre**: ZeniPay nunca guarda claves ni fondos. En
  Lightning cobra contra el nodo del host y la liquidación se verifica
  contra ese mismo executor.

## Desarrollo (monorepo)

```bash
pnpm install
pnpm build && pnpm typecheck && pnpm test
```

## Licencia

MIT — ver [LICENSE](https://github.com/nicoalama/zenipay/blob/main/LICENSE).
