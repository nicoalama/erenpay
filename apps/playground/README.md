# Playground de ZeniPay

App Next.js para probar el SDK sin fondos reales ni un cliente real. Reproduce
el modelo de configuración por Env Vars y no consulta la blockchain.

## Qué incluye

- `<ZeniCheckout />` con una wallet simulada y estados de éxito/rechazo.
- `<ZeniQRHost />` con URI EIP-681 y copia manual.
- Badge de ambiente (`DEV MODE`/`TESTNET`).
- `verifyZeniPayment()` mock en `/api/verify`, con idempotencia en memoria y
  escenarios `VALID`, `PENDING`, `FAILED`, `INVALID` y `DUPLICATE_REF`.
- Tests del mock de verificación, la wallet y los estados del SDK.

## Requisitos

- Node.js 18+
- pnpm 10+

## Correrlo

Desde la raíz del monorepo:

```bash
pnpm install
pnpm build
pnpm --filter zenipay-playground dev
```

Abrí <http://localhost:3000/test-checkout>.

El script `dev` carga `.env.test` con `dotenv-cli`. No hace falta configurar
nada más.

## Variables

`.env.test` ya trae valores de Base Sepolia y una wallet receptora ficticia:

```env
ZENIPAY_ENV=dev
ZENIPAY_DEFAULT_CHAIN=base
ZENIPAY_BASE_ENABLED=true
ZENIPAY_BASE_WALLET=0x1111111111111111111111111111111111111111
ZENIPAY_BASE_RPC_URL=https://sepolia.base.org
ZENIPAY_BASE_CURRENCIES=USDC,ETH
```

La wallet `0x1111…` es un marcador de posición: no la uses para cobrar de
verdad. Para probar con tu propia wallet, cambiá `ZENIPAY_BASE_WALLET` y
reiniciá el proceso.

Next inlina las `ZENIPAY_*` en el bundle del cliente desde `next.config.mjs`.
Si cambiás una variable, reiniciá el servidor de desarrollo o hacé un nuevo
build.

## Qué se simula y qué no

| Parte | Simulado | Real |
| --- | --- | --- |
| Wallet | Sí: devuelve un hash fijo | No firma ni envía nada |
| Verificación | Sí: `/api/verify` sin RPC | No consulta la cadena |
| QR / URI EIP-681 | — | Sí: usa la wallet y la red configuradas |
| Idempotencia | Sí, en memoria del proceso | Se pierde al reiniciar |

El QR es real: si lo escaneás con una wallet en Base Sepolia, la wallet va a
intentar pagar a la dirección configurada. Usá montos pequeños y una wallet de
prueba.

## Scripts

```bash
pnpm --filter zenipay-playground dev        # next dev con .env.test
pnpm --filter zenipay-playground build      # next build
pnpm --filter zenipay-playground start      # next start
pnpm --filter zenipay-playground typecheck  # tsc --noEmit
pnpm --filter zenipay-playground test       # vitest
```

## Estructura

```
apps/playground/
  pages/
    index.tsx             landing
    test-checkout.tsx     checkout, QR y verificación
    api/verify.ts         endpoint mock de verificación
  lib/
    sdk.ts                inicialización única de createZeniPay()
    mockWallet.ts         wallet simulada
    mockVerify.ts         verificador mock con idempotencia
    playgroundState.ts    mapeo de estados del SDK
  styles/globals.css
```

## Limitaciones

- No incluye un adaptador real de MetaMask/WalletConnect; eso sigue en el issue
  #6 del roadmap.
- La verificación no reemplaza a `verifyPayment()` real. Para producción, usá
  el helper del SDK contra un RPC y un `VerificationStore` persistente.
- La idempotencia del mock vive en memoria y se reinicia con el proceso.
