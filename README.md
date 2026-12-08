# ZeniPay

[![CI](https://github.com/nicoalama/zenipay/actions/workflows/ci.yml/badge.svg)](https://github.com/nicoalama/zenipay/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Motor de cobros cripto **non-custodial** y embebible para apps React/Next.js.
La app host define el monto y ZeniPay ejecuta la transferencia sin custodia ni
servidor central. La configuración se lee de **variables de entorno**: no hay
administración en caliente ni base de datos.

## Estructura

```
packages/core    SDK core: ZeniConfig, getConfig(), createZeniPay(), charge()
packages/react   Hooks y componentes React
docs/            Guía de integración y ejemplos
```

## Requisitos

- Node.js 18+
- pnpm 10+

## Instalación

Para trabajar en este monorepo:

```bash
pnpm install
```

Como consumidor, desde npm:

```bash
npm install @zenipay/core
npm install @zenipay/react   # opcional: hooks y componentes React
```

## Uso

```env
ZENIPAY_ENV=testnet
ZENIPAY_BASE_ENABLED=true
ZENIPAY_BASE_WALLET=0xTuWalletReceptora
```

```ts
import { createZeniPay } from "@zenipay/core";

const zeni = createZeniPay();
console.log(zeni.environment); // "testnet" | "prod"
console.log(zeni.config.chains.base?.chainId); // 84532 en dev, 8453 en prod
```

Si falta una variable crítica, `createZeniPay()` lanza `ConfigNotFoundError` o
`ConfigInvalidError` indicando la variable exacta. Los valores opcionales
(RPC y monedas) usan defaults por red y emiten advertencias.

## Documentación

- [Guía de integración: de 0 a cobrar en 5 minutos](docs/getting-started.md)
- [Ejemplo de checkout y QR](docs/examples/ExamplePage.tsx)
- [Variables de entorno de ejemplo](docs/examples/.env.example)

## Cobro

`charge()` ejecuta el pago con una wallet que el host adapta a `ZeniWallet`
(`getChainId`, `sendTransaction` y, opcionalmente, lectura de saldo). El SDK no
custodia fondos: la transferencia va directo a la wallet configurada.

```ts
import { createZeniPay, ChainMismatchError, InsufficientFundsError } from "@zenipay/core";

const zeni = createZeniPay();

// Nativo (ETH/POL)
const pago = await zeni.charge(
  {
    amount: "49.00",
    currency: "ETH",
    network: "base",
    referenceId: "ord_12345",
  },
  { wallet },
);

// ERC-20: el host aporta dirección y decimales del token
await zeni.charge(
  {
    amount: "12.50",
    currency: "USDC",
    network: "base",
    referenceId: "ord_12346",
    token: { address: "0x...", decimals: 6 },
  },
  { wallet },
);
```

Antes de firmar, `charge()` valida red y saldo. También se puede consultar sin
cobrar:

```ts
const readiness = await zeni.checkPaymentReadiness(params, { wallet });
// "READY" | "CHAIN_MISMATCH" | "INSUFFICIENT_FUNDS"

if (readiness.status === "CHAIN_MISMATCH") {
  console.log(zeni.suggestChainSwitch(params.network).message);
}
```

Los errores son tipados (`ZeniError` con `code`, `type` y `retryable`):
`UserRejectionError`, `InsufficientFundsError`, `ChainMismatchError`,
`MissingTokenError`, `UnsupportedCurrencyError`, `IdempotencyError`,
`NetworkError`, `TransactionError`, entre otros. Las lecturas de red y saldo
reintentan con backoff exponencial; el envío de la transacción no se reintenta
para no arriesgar un doble cobro.

### Idempotencia

Cada `referenceId` se registra antes de enviar la transacción. Repetir el mismo
cobro devuelve el resultado previo y no vuelve a firmar; reutilizarlo con otro
monto, red o token lanza `IdempotencyError`. El SDK incluye
`InMemoryReferenceStore` (válido para un proceso) y el host puede inyectar su
propio `ReferenceStore` respaldado por una base de datos con restricción única o
Redis `SET NX`.

## QR Host

`generatePaymentRequest()` arma un pedido de pago sin wallet conectada y lo
devuelve como URI EIP-681. El host puede codificarlo en un QR o mostrarlo como
texto para que el pagador lo escanee o lo copie en su billetera.

```ts
const pedido = zeni.generatePaymentRequest({
  amount: "49.00",
  currency: "ETH",
  network: "base",
});

console.log(pedido.uri);
// Nativa:  ethereum:<wallet>@<chainId>?value=<wei>
// ERC-20:  ethereum:<token>@<chainId>/transfer?address=<wallet>&uint256=<monto>
```

```tsx
import { ZeniQRHost } from "@zenipay/react";

<ZeniQRHost zeni={zeni} amount="49.00" currency="ETH" network="base" />;
```

`useZeniPaymentRequest(zeni, params)` expone `status`, `request`, `error` y
`copy()`. El componente muestra el QR, la URI copiable y funciona con
`zeni = null`. El QR por sí solo no confirma el pago ni evita dobles pagos: la
verificación on-chain queda para `verifyZeniPayment()` (#12).

## Verificación on-chain

`verifyZeniPayment()` está pensado para el servidor del host: contrasta el pago
contra la blockchain en lugar de confiar en el monto o la dirección que reporta
el cliente.

```ts
const verificacion = await zeni.verifyPayment({
  transactionHash: "0x…",
  expectedAmount: "49.00",
  referenceId: "ord_12345",
  network: "base",
  minConfirmations: 3,
});

// VALID | PENDING | FAILED | INVALID | DUPLICATE_REF
if (verificacion.status === "VALID") {
  // entregar el pedido
}
```

- Nativa: exige que `to` sea la wallet configurada y que `value` coincida
  exactamente.
- ERC-20: pasá `currency` y `token`; valida el contrato, el destinatario y el
  monto del calldata `transfer`.
- `PENDING` cubre transacción no encontrada, sin recibo o con menos
  confirmaciones de las pedidas. `FAILED` indica una transacción revertida.
- `INVALID` distingue red, monto, destinatario, remitente, token o antigüedad.
- `referenceId` y hash son únicos: repetir el mismo pago devuelve `VALID`, y
  reutilizar cualquiera de los dos con otros datos devuelve `DUPLICATE_REF`.
  El SDK usa `InMemoryVerificationStore`; en producción inyectá un
  `VerificationStore` con restricciones únicas en la base de datos.
- `rpc` es inyectable (`createJsonRpcClient()` es el default sobre el RPC de la
  red); `expectedFrom`, `maxAgeSeconds` y `onAudit` son opcionales.

## React

```tsx
import { ZeniCheckout } from "@zenipay/react";

<ZeniCheckout
  zeni={zeni}
  referenceId="ord_12345"
  amount="49.00"
  currency="ETH"
  network="base"
  wallet={wallet}
  onSuccess={(pago) => console.log(pago.hash)}
/>;
```

`useZeniCharge(zeni, referenceId, { wallet })` expone `status`, `result`,
`error`, `environment`, `isTestnet`, `charge()` y `reset()`. Se puede montar con
`zeni = null` sin lanzar errores; el checkout muestra el estado de
inicialización o la conexión de wallet pendiente.

`<ZeniCheckout />` y `<ZeniQRHost />` muestran `<ZeniEnvironmentBadge />` antes
del título: en `testnet` aparece un aviso con ícono de advertencia; en
`prod` queda una indicación neutra. El badge usa el entorno validado por el SDK,
no lee variables por su cuenta.

## Variables de entorno

| Variable | Requerida | Descripción |
| --- | --- | --- |
| `ZENIPAY_ENV` | Sí | `testnet` o `prod` |
| `ZENIPAY_DEFAULT_CHAIN` | No | Red EVM por defecto (`ethereum`, `base`, `polygon` o `bsc`); debe estar habilitada |
| `ZENIPAY_<RED>_ENABLED` | Para habilitar | `true` o `false`; `createZeniPay()` exige al menos una red EVM habilitada |
| `ZENIPAY_<RED>_WALLET` | Sí, si la red está habilitada (excepto Lightning) | Wallet receptora pública: EVM `0x…`, Solana base58, Tron `T…`, Bitcoin |
| `ZENIPAY_<RED>_RPC_URL` | No | RPC propio; si falta se usa uno público (solo desarrollo). En Tron se llama `ZENIPAY_TRON_NODE_URL` y en Bitcoin `ZENIPAY_BITCOIN_EXPLORER_API_URL` |
| `ZENIPAY_<RED>_CURRENCIES` | No | Lista separada por comas (ej. `USDC,ETH`); defaults por red si se omite |

`<RED>` EVM es `ETHEREUM`, `BASE`, `POLYGON` o `BSC`. Las familias no-EVM
tienen su bloque: `ZENIPAY_SOLANA_*`, `ZENIPAY_TRON_*`,
`ZENIPAY_BITCOIN_*` y `ZENIPAY_LIGHTNING_*` (Lightning sin `_WALLET`: cobra
contra el executor del host, inyectado en código). Ver `.env.example` en
`packages/core` y la guía `docs/multichain-enablement.md`. Los README de
`packages/core` y `packages/react` son los que se publican en npm.

`ZENIPAY_ENV` elige el entorno para **todas** las familias. `testnet` usa
Sepolia, Base Sepolia, Polygon Amoy, BSC Chapel, Solana devnet, Tron Nile
y Bitcoin testnet. Empezá siempre en testnet.

## Scripts

```bash
pnpm build          # tsup: ESM + CJS + tipos
pnpm lint           # ESLint
pnpm test           # vitest
pnpm test:coverage  # vitest + cobertura (lcov en cada paquete)
pnpm typecheck      # tsc --noEmit
```

## CI, seguridad y límites de Actions

`ci.yml` llama al workflow reutilizable `verify.yml`, que corre en cada push y
pull request a `main`:

- lint con ESLint;
- build, typecheck y tests en Node 20 y 22 (matriz);
- cobertura con Vitest y umbrales en `@zenipay/core` y `@zenipay/react`;
- `pnpm audit --prod --audit-level high` como aviso, no como bloqueo.

La cobertura queda como artifact de Actions. Como el repositorio es público,
Actions no consume minutos del plan y los artifacts usan el límite gratuito.

`codeql.yml` analiza el código en cada push a `main`, en cada pull request y una
vez por semana. `dependency-review.yml` revisa las dependencias nuevas de cada
pull request. Ambos están activos porque el repositorio es público.

## Publicación

Los workflows principales en `.github/workflows/` son:

- `ci.yml`: verifica lint, build, typecheck, tests y cobertura en cada push y
  pull request a `main`.
- `npm-release.yml`: valida y publica `@zenipay/core` y `@zenipay/react` en npm cuando
  se publica un release de GitHub o se ejecuta a mano.

### Publicar una versión

1. Elegí la versión semver (ej. `0.1.0`).
2. Creá un release en GitHub con el tag `v0.1.0`.
3. Al publicarlo, el workflow:
   - ejecuta primero `verify.yml` completo (lint, matriz Node 20/22,
     build, typecheck, tests y cobertura);
   - si eso pasa, instala con `--frozen-lockfile` y vuelve a correr build,
     typecheck y tests en el job de publicación;
   - valida el semver y que la versión no exista en npm;
   - aplica la versión a ambos `package.json` y verifica que coincida;
   - comprueba que `NPM_TOKEN` exista y que npm lo acepte;
   - publica primero `@zenipay/core` y después `@zenipay/react`;
   - verifica con `npm view` que ambas versiones estén disponibles.

El job de publicación depende de `verify`: si falla lint, cualquier versión de
la matriz, build, typecheck o tests, npm no recibe nada. Si `@zenipay/core` se publica
pero `@zenipay/react` falla, el workflow marca la versión de `@zenipay/core` como
deprecada para avisar que el release quedó incompleto.

El secreto `NPM_TOKEN` debe existir en el repo (Settings → Secrets and variables
→ Actions) con permiso de publicación (`Read and write (publish and stage)`)
para `@zenipay/core` y `@zenipay/react`. El workflow publica con provenance de npm
(`id-token: write`): cada versión queda vinculada al repositorio público, al
commit y al run de Actions que la construyó.

El publish usa el environment `npm-publish`. Podés agregarle revisores
requeridos en Settings → Environments para que un release espere aprobación
humana además del OK de los tests.

Para probar sin publicar, ejecutá el workflow a mano: `dry_run` viene activado
por defecto, corre la verificación completa y los pasos previos, pero omite el
publish. Para publicar desde la ejecución manual hay que desmarcarlo.

## Contribuciones

El repositorio es público para leer y auditar. La creación de issues y pull
requests está restringida a colaboradores con permiso de escritura; el público
puede leer lo existente, pero no abrir issues ni pull requests. No se aceptan
contribuciones externas por ahora.

## Licencia

MIT. Ver [LICENSE](LICENSE).

## Estado

Fase 1 (configuración y entornos) y Fase 2 (motor de cobro) implementadas:

- pagos nativos y ERC-20/BEP-20 en EVM (Ethereum, Base, Polygon, BSC), sin custodia;
- adaptadores por familia con subpaths tree-shakables: Solana (firma la wallet del usuario, método A), Tron, Bitcoin on-chain (QR BIP21) y Lightning (executor del host);
- preflight de red y saldo, con `checkPaymentReadiness()` y `suggestChainSwitch()`;
- idempotencia por `referenceId` con estados `PROCESSING`, `COMPLETED` y `FAILED`;
- errores tipados y backoff exponencial para lecturas;
- `useZeniCharge()` y `<ZeniCheckout />` en `@zenipay/react`;
- QR Host con `generatePaymentRequest()`, `useZeniPaymentRequest()` y
  `<ZeniQRHost />`, sin wallet conectada;
- badge de ambiente obligatorio en checkout y QR, integrado a `useZeniCharge`;
- verificación on-chain con `verifyZeniPayment()`: estados `VALID`, `PENDING`,
  `FAILED`, `INVALID` y `DUPLICATE_REF`, con idempotencia por `referenceId` y
  por hash;
- guía de integración paso a paso, con ejemplo de checkout, QR y verificación;
- builds tree-shakable con tsup, tests de configuración/cobro y CI/CD para
  publicar en npm con validación de build y tests.

Pendiente: adaptadores empaquetados de MetaMask y WalletConnect; suscripciones (v1.2.0, solo EVM/stablecoins) y webhooks (diseño en #32, seguimiento en #69), ninguno de los dos en 0.2.x.
