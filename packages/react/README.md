# @zenipay/react

Hooks y componentes React sobre [`@zenipay/core`](https://www.npmjs.com/package/@zenipay/core):
checkout con firma de wallet, QR de cobro sin conectar nada, y badge de
ambiente obligatorio. **Non-custodial**: la transferencia va directo de la
wallet del pagador a la wallet receptora configurada por el host en `.env`.

- Repositorio: https://github.com/nicoalama/zenipay
- Documentación web: https://zenipay.vercel.app/docs
- Licencia: MIT · React 18+ · Node.js 18+

## Instalación

```bash
npm install @zenipay/core @zenipay/react
```

## Configuración (la hace el core, por `.env`)

```env
ZENIPAY_ENV=testnet
ZENIPAY_BASE_ENABLED=true
ZENIPAY_BASE_WALLET=0xTuWalletReceptora
```

`ZENIPAY_ENV` (`testnet` | `prod`) es obligatoria siempre y aplica a todas
las familias. Por red habilitada van `_ENABLED` + `_WALLET` (excepto
Lightning, solo `_ENABLED`); endpoint y `_CURRENCIES` son opcionales. La
tabla completa por familia (EVM, Solana, Tron, Bitcoin, Lightning) está en
el README de [`@zenipay/core`](https://www.npmjs.com/package/@zenipay/core#variables-de-entorno).
Empezá siempre en **testnet**.

## Checkout

```tsx
import { createZeniPay } from "@zenipay/core";
import { ZeniCheckout } from "@zenipay/react";

const zeni = createZeniPay();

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

- `network`: `"ethereum" | "base" | "polygon" | "bsc"`.
- ERC-20/BEP-20: pasá `token={{ address, decimals }}` (nunca se asumen
  decimales; en BSC el USDC usa 18). La moneda nativa no necesita `token`.
- `zeni` puede ser `null` mientras carga: el componente muestra el estado de
  inicialización sin romper el render. Sin wallet, bloquea el cobro.
- El host inyecta `wallet`, `store` (idempotencia) y `retry` por props.
  `referenceId` es global: reusarlo con otros datos lanza `IdempotencyError`.
- Antes del título se renderiza `<ZeniEnvironmentBadge />`: en `testnet`
  muestra aviso visible para que nunca se confunda con dinero real.

### Hook de cobro

```tsx
import { useZeniCharge } from "@zenipay/react";

const { status, result, error, environment, isTestnet, charge, reset } =
  useZeniCharge(zeni, "ord_12345", { wallet });
```

`status`: `IDLE | LOADING | READY | PENDING_SIGNATURE | SUCCESS | FAILED`.
Los errores son tipados (`ZeniError` de `@zenipay/core`).

## QR de cobro (sin wallet conectada)

```tsx
import { ZeniQRHost } from "@zenipay/react";

<ZeniQRHost zeni={zeni} amount="49.00" currency="ETH" network="base" />;
```

Genera el código EIP-681 copiable para que el pagador lo escanee o lo pegue
en su billetera. El hook equivalente es `useZeniPaymentRequest(zeni, params)`
(`status`, `request`, `error`, `copy()`). El QR por sí solo **no** confirma
el pago: verificá on-chain en el servidor con `zeni.verifyPayment()` de core
antes de entregar el pedido.

## Familias no-EVM

Los adaptadores Solana / Tron / Bitcoin on-chain / Lightning viven en el
core, con subpaths tree-shakables (`@zenipay/core/solana`, `/tron`,
`/bitcoin`, `/lightning`): Solana y Tron los firma la wallet del usuario
(Phantom, TronLink — vía adapter del host), Bitcoin se cobra por QR BIP21, y
Lightning cobra contra el nodo/LNbits del host (sin executor no hay
Lightning). Los componentes de esta librería cubren el flujo EVM; para las
demás familias usá los adaptadores del core directamente.

## Límites (alcance actual)

- **Suscripciones**: no están en 0.2.x (planeadas para v1.2.0, solo EVM/stablecoins).
- **Webhooks**: no están en 0.2.x; la verificación es pull-based con
  `verifyPayment()`.
- El pagador paga el gas/fee de su red. Sin custodia, sin claves en el SDK.

## Licencia

MIT — ver [LICENSE](https://github.com/nicoalama/zenipay/blob/main/LICENSE).
