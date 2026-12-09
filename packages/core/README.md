# @erenpay/core

Non-custodial crypto payment engine embeddable in React/Next.js apps.
The host app defines amount, network and asset; ErenPay executes or prepares
the transfer **without custody and without a central server**. Critical
configuration is read from **environment variables** (`ERENPAY_*`): no
hot-swappable admin config, and no keys inside the SDK.

> Philosophy: payments open to any crypto/network the host configures via
> `.env`. Stablecoins are the likely use case, not the niche. Subscriptions —
> when they arrive — stay limited to EVM stablecoins.

- Repository: https://github.com/nicoalama/erenpay
- Web documentation: https://erenpay.vercel.app/docs
- License: MIT · Node.js 18+

## Installation

```bash
npm install @erenpay/core
# npm install @erenpay/react   # optional: React hooks and components
```

## Quickstart (EVM)

```env
ERENPAY_ENV=testnet
ERENPAY_BASE_ENABLED=true
ERENPAY_BASE_WALLET=0xYourReceivingWallet
```

```ts
import { createErenPay } from "@erenpay/core";

const eren = createErenPay();
console.log(eren.environment); // "testnet" | "prod"

const payment = await eren.charge(
  { amount: "49.00", currency: "USDC", network: "base", referenceId: "ord_12345" },
  { wallet }, // ErenWallet adapted by the host (MetaMask, WalletConnect, etc.)
);
```

- The network's native currency (ETH, POL, BNB…) needs no `token`.
- Any ERC-20/BEP-20 is supplied by the host per charge:
  `token: { address: "0x…", decimals: 6 }`. **Decimals are never assumed**
  (USDC on BSC uses 18, not 6). USDC verified on-chain on Sepolia and
  Base Sepolia ships as a registry default; everywhere else, pass the token
  explicitly.
- Network and balance are validated before signing
  (`checkPaymentReadiness()` → `READY | CHAIN_MISMATCH | INSUFFICIENT_FUNDS`).
- Typed errors (`ErenError` with `code`, `type` and `retryable`):
  `UserRejectionError`, `InsufficientFundsError`, `ChainMismatchError`,
  `MissingTokenError`, `UnsupportedCurrencyError`, `IdempotencyError`,
  `NetworkError`, `TransactionError`, among others.

### Idempotency

Every `referenceId` is **global**: it is recorded before sending, repeating
the same charge returns the previous result without signing again, and
reusing it with a different amount/network/token throws `IdempotencyError`.
For production, the host injects its own `ReferenceStore` (a database with a
unique constraint, or Redis `SET NX`); the SDK ships `InMemoryReferenceStore`
for a single process.

### QR without a connected wallet

```ts
const request = eren.generatePaymentRequest({
  amount: "49.00", currency: "ETH", network: "base",
});
request.uri; // EIP-681: ethereum:<wallet>@<chainId>?value=<wei>
```

### On-chain verification (on the host's server)

```ts
const verification = await eren.verifyPayment({
  transactionHash: "0x…",
  expectedAmount: "49.00",
  referenceId: "ord_12345",
  network: "base",
  minConfirmations: 3,
});
// VALID | PENDING | FAILED | INVALID | DUPLICATE_REF
```

Never trust what the client reports: verify destination, exact amount,
token and confirmations against the chain before delivering the order.

## Supported networks

Always start on **testnet** (`ERENPAY_ENV=testnet`).

| Family | Networks | Testnet | How it is paid | Verification |
|---|---|---|---|---|
| EVM | Ethereum, Base, Polygon, BSC | Sepolia · Base Sepolia · Amoy · Chapel | The user's wallet signs (`0x…`) | `verifyPayment()` |
| Solana | mainnet-beta | devnet | **The user's wallet signs** (Phantom/Solflare via the host's adapter); SOL or any configured SPL | Signature + parsed transfer (`confirmed`/`finalized`) |
| Tron | mainnet | Nile | The user's wallet signs (host's TronLink/TronWeb); TRX or any TRC-20. No gas: energy/bandwidth (`feeLimitSun`) | txid + block + `receipt` against the node |
| Bitcoin on-chain | mainnet | testnet | BIP21 QR — the payer pays from their own wallet; the SDK signs nothing | txid against an Esplora API (destination, sats, confirmations) |
| Lightning | — | — | BOLT11 invoice created by the **host's executor** (their node/LNbits). Without an executor, explicit error: never simulated | Settled invoice, by **net** credited amount |

Tree-shakable subpaths per family (you only ship the weight you import):

```ts
import { createSolanaAdapter } from "@erenpay/core/solana";
import { createTronAdapter, createTronGridClient } from "@erenpay/core/tron";
import { createBitcoinAdapter, createEsploraClient } from "@erenpay/core/bitcoin";
import { createLightningAdapter, createLnbitsExecutor } from "@erenpay/core/lightning";
```

```ts
const solana = createSolanaAdapter(solanaConfig, rpc);
await solana.charge({ amount: "10", currency: "USDC", tokenMint }, phantomAdapter);

const tron = createTronAdapter(tronConfig, createTronGridClient(nodeUrl));
await tron.charge({ amount: "5", currency: "USDT", tokenAddress }, tronLinkAdapter);

const bitcoin = createBitcoinAdapter(bitcoinConfig, createEsploraClient(explorerApiUrl));
bitcoin.createPaymentRequest({ amount: "0.001" }); // BIP21 QR

const lightning = createLightningAdapter(
  lightningConfig,
  createLnbitsExecutor({ baseUrl, invoiceKey }), // the host's LNbits
);
await lightning.createPaymentRequest({ amount: "0.001", memo: "Order 123" });
```

## Environment variables

One `ERENPAY_<NETWORK>_*` block per network/family. General rule: per
enabled network, `_ENABLED` + `_WALLET` are required (except Lightning,
`_ENABLED` only); the endpoint and `_CURRENCIES` are optional. Everything
else — the signing wallet, token mint/contract and decimals, the LNbits
executor — lives in code or in the charge, **never in `.env`** (and no
private key, ever).

| Variable | Required | Notes |
|---|---|---|
| `ERENPAY_ENV` | **Yes, always** | `testnet` or `prod`; selects the environment for **all** families (there is no per-network switch) |
| `ERENPAY_DEFAULT_CHAIN` | No | Default EVM network when a charge does not specify one; must be enabled |
| `ERENPAY_<NETWORK>_ENABLED` | To use the network | `true`/`false`. `createErenPay()` requires at least one enabled EVM network |
| `ERENPAY_<NETWORK>_WALLET` | Yes, if enabled (except Lightning) | Public receiving address: EVM `0x…`, Solana base58, Tron `T…`, Bitcoin |
| `ERENPAY_<NETWORK>_RPC_URL` | No | Your own endpoint; if omitted, the network's public default is used (development only) |
| `ERENPAY_<NETWORK>_CURRENCIES` | No | Comma-separated list; per-network defaults if omitted |

The endpoint name changes per family: `_RPC_URL` on EVM and Solana,
`ERENPAY_TRON_NODE_URL` on Tron, `ERENPAY_BITCOIN_EXPLORER_API_URL` on
Bitcoin. Lightning carries no wallet in `.env`: only
`ERENPAY_LIGHTNING_ENABLED` (plus optional `_CURRENCIES`) and the executor
injected in code.

```env
# Solana (testnet = devnet)
ERENPAY_SOLANA_ENABLED=true
ERENPAY_SOLANA_WALLET=YourPublicBase58Address
ERENPAY_SOLANA_RPC_URL=https://api.devnet.solana.com
ERENPAY_SOLANA_CURRENCIES=SOL,USDC

# Tron (testnet = Nile)
ERENPAY_TRON_ENABLED=true
ERENPAY_TRON_WALLET=YourT...Address
ERENPAY_TRON_NODE_URL=https://nile.trongrid.io
ERENPAY_TRON_CURRENCIES=TRX,USDT

# Bitcoin (testnet)
ERENPAY_BITCOIN_ENABLED=true
ERENPAY_BITCOIN_WALLET=bc1...
ERENPAY_BITCOIN_EXPLORER_API_URL=https://blockstream.info/testnet/api

# Lightning (no wallet in .env: charges against the host's node/LNbits)
ERENPAY_LIGHTNING_ENABLED=true
ERENPAY_LIGHTNING_CURRENCIES=BTC
```

See the full commented block in
[`packages/core/.env.example`](https://github.com/nicoalama/erenpay/blob/main/packages/core/.env.example)
and the step-by-step guide in
[`docs/multichain-enablement.md`](https://github.com/nicoalama/erenpay/blob/main/docs/multichain-enablement.md).

## Limits (current scope)

- **One-off payments**: every enabled network, any asset the host configures.
  The payer always pays the gas/fee in the network's native currency.
- **Subscriptions**: not in 0.2.x. Planned for v1.2.0, EVM stablecoins only.
- **Webhooks**: not in 0.2.x. Verification is pull-based
  (`verifyPayment`); the design (indexer + signed webhooks) is in progress
  and its implementation is tracked separately.
- No bridge and no swap: every payment settles on its own network.
- **Non-custodial, always**: ErenPay never stores keys or funds. On
  Lightning it charges against the host's node and settlement is verified
  against that same executor.

## Development (monorepo)

```bash
pnpm install
pnpm build && pnpm typecheck && pnpm test
```

## License

MIT — see [LICENSE](https://github.com/nicoalama/erenpay/blob/main/LICENSE).
