# @erenpay/react

React hooks and components on top of [`@erenpay/core`](https://www.npmjs.com/package/@erenpay/core):
wallet-signature checkout, a payment QR that needs nothing connected, and a
mandatory environment badge. **Non-custodial**: the transfer goes straight
from the payer's wallet to the receiving wallet the host configured in `.env`.

- Repository: https://github.com/nicoalama/erenpay
- Web documentation: https://erenpay.vercel.app/docs
- License: MIT · React 18+ · Node.js 18+

## Installation

```bash
npm install @erenpay/core @erenpay/react
```

## Configuration (handled by core, via `.env`)

```env
ERENPAY_ENV=testnet
ERENPAY_BASE_WALLET=0xYourReceivingWallet
```

`ERENPAY_ENV` (`testnet` | `prod`) is always required and applies to every
family. Per enabled network, `_WALLET` is required — its presence enables
the network (except Lightning, enabled by declaring
`ERENPAY_LIGHTNING_CURRENCIES`); endpoint and `_CURRENCIES` are optional. The
full table per family (EVM, Solana, Tron, Bitcoin, Lightning) is in the
[`@erenpay/core`](https://www.npmjs.com/package/@erenpay/core#environment-variables)
README. Always start on **testnet**.

## Checkout

```tsx
import { createErenPay } from "@erenpay/core";
import { ErenCheckout } from "@erenpay/react";

const eren = createErenPay();

<ErenCheckout
  eren={eren}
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
- `eren` may be `null` while loading: the component shows the initializing
  state without breaking the render. Without a wallet, checkout is blocked.
- The host injects `wallet`, `store` (idempotency) and `retry` via props.
  `referenceId` is global: reusing it with different data throws
  `IdempotencyError`.
- `<ErenEnvironmentBadge />` renders above the title: on `testnet` it shows
  a visible warning so it is never confused with real money.

### Charge hook

```tsx
import { useErenCharge } from "@erenpay/react";

const { status, result, error, environment, isTestnet, charge, reset } =
  useErenCharge(eren, "ord_12345", { wallet });
```

`status`: `IDLE | LOADING | READY | PENDING_SIGNATURE | SUCCESS | FAILED`.
Errors are typed (`ErenError` from `@erenpay/core`).

## Payment QR (no connected wallet)

```tsx
import { ErenQRHost } from "@erenpay/react";

<ErenQRHost eren={eren} amount="49.00" currency="ETH" network="base" />;
```

Generates the copyable EIP-681 code for the payer to scan or paste into
their wallet. The equivalent hook is `useErenPaymentRequest(eren, params)`
(`status`, `request`, `error`, `copy()`). The QR alone does **not** confirm
the payment: verify on-chain on your server with core's `eren.verifyPayment()`
before delivering the order.

## Non-EVM families

The Solana / Tron / Bitcoin on-chain / Lightning adapters live in core, with
tree-shakable subpaths (`@erenpay/core/solana`, `/tron`, `/bitcoin`,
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

MIT — see [LICENSE](https://github.com/nicoalama/erenpay/blob/main/LICENSE).
