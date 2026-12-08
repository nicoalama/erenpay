# @zenipay/react

React hooks and components on top of [`@zenipay/core`](https://www.npmjs.com/package/@zenipay/core):
wallet-signature checkout, a payment QR that needs nothing connected, and a
mandatory environment badge. **Non-custodial**: the transfer goes straight
from the payer's wallet to the receiving wallet the host configured in `.env`.

- Repository: https://github.com/nicoalama/zenipay
- Web documentation: https://zenipay.vercel.app/docs
- License: MIT · React 18+ · Node.js 18+

## Installation

```bash
npm install @zenipay/core @zenipay/react
```

## Configuration (handled by core, via `.env`)

```env
ZENIPAY_ENV=testnet
ZENIPAY_BASE_ENABLED=true
ZENIPAY_BASE_WALLET=0xYourReceivingWallet
```

`ZENIPAY_ENV` (`testnet` | `prod`) is always required and applies to every
family. Per enabled network, `_ENABLED` + `_WALLET` are required (except
Lightning, `_ENABLED` only); endpoint and `_CURRENCIES` are optional. The
full table per family (EVM, Solana, Tron, Bitcoin, Lightning) is in the
[`@zenipay/core`](https://www.npmjs.com/package/@zenipay/core#environment-variables)
README. Always start on **testnet**.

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
  onSuccess={(payment) => console.log(payment.hash)}
/>;
```

- `network`: `"ethereum" | "base" | "polygon" | "bsc"`.
- ERC-20/BEP-20: pass `token={{ address, decimals }}` (decimals are never
  assumed; USDC on BSC uses 18). The native currency needs no `token`.
- `zeni` may be `null` while loading: the component shows the initializing
  state without breaking the render. Without a wallet, checkout is blocked.
- The host injects `wallet`, `store` (idempotency) and `retry` via props.
  `referenceId` is global: reusing it with different data throws
  `IdempotencyError`.
- `<ZeniEnvironmentBadge />` renders above the title: on `testnet` it shows
  a visible warning so it is never confused with real money.

### Charge hook

```tsx
import { useZeniCharge } from "@zenipay/react";

const { status, result, error, environment, isTestnet, charge, reset } =
  useZeniCharge(zeni, "ord_12345", { wallet });
```

`status`: `IDLE | LOADING | READY | PENDING_SIGNATURE | SUCCESS | FAILED`.
Errors are typed (`ZeniError` from `@zenipay/core`).

## Payment QR (no connected wallet)

```tsx
import { ZeniQRHost } from "@zenipay/react";

<ZeniQRHost zeni={zeni} amount="49.00" currency="ETH" network="base" />;
```

Generates the copyable EIP-681 code for the payer to scan or paste into
their wallet. The equivalent hook is `useZeniPaymentRequest(zeni, params)`
(`status`, `request`, `error`, `copy()`). The QR alone does **not** confirm
the payment: verify on-chain on your server with core's `zeni.verifyPayment()`
before delivering the order.

## Non-EVM families

The Solana / Tron / Bitcoin on-chain / Lightning adapters live in core, with
tree-shakable subpaths (`@zenipay/core/solana`, `/tron`, `/bitcoin`,
`/lightning`): Solana and Tron are signed by the user's wallet (Phantom,
TronLink — via the host's adapter), Bitcoin is charged via BIP21 QR, and
Lightning charges against the host's node/LNbits (no executor, no Lightning).
This package's components cover the EVM flow; for the other families, use
core's adapters directly.

## Limits (current scope)

- **Subscriptions**: not in 0.2.x (planned for v1.2.0, EVM stablecoins only).
- **Webhooks**: not in 0.2.x; verification is pull-based with
  `verifyPayment()`.
- The payer pays their network's gas/fee. No custody, no keys in the SDK.

## License

MIT — see [LICENSE](https://github.com/nicoalama/zenipay/blob/main/LICENSE).
