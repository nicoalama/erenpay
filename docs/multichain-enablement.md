# Guía de habilitación multichain — v1.1.0 (#64)

**Fase actual: solo testnet.** Las variantes prod del registro están
dormidas (sin defaults de token) hasta la fase de lanzamiento. Todo lo de
esta guía aplica a testnets: Sepolia (11155111), Base Sepolia (84532) y
Polygon Amoy (80002).

## Qué se puede pagar y qué no

| Capacidad | Alcance |
|---|---|
| Pagos únicos (charge / QR / verify) | Toda red EVM habilitada por env vars (ethereum, base, polygon) |
| Suscripciones recurrentes | **v1.2.0, solo EVM/ERC-20** (free tier; el cron lo autogestiona el host) |
| Solana / Bitcoin / Lightning | Fuera de v1.1.0 hasta cerrar #57/#58 (requieren executor del host) |
| Conversión entre redes | No hay bridge ni swap: cada pago se liquida en su red |

El pagador siempre paga el gas en la moneda nativa de la red (ETH/POL).
ErenPay es **no custodial**: nunca guarda claves. Wallet, RPC y fondos los
aporta siempre el host por variables de entorno.

## Habilitar una red (paso a paso)

1. **Definir la wallet receptora** de esa red (dirección pública; la clave
   privada nunca se comparte con el SDK).
2. **Setear las env vars** de la red (tabla siguiente) en el servidor.
3. **Fondear la wallet pagadora de prueba** en esa testnet: moneda nativa
   para gas + USDC. (Para solo recibir, alcanza con la dirección.)
4. **(Solo Polygon Amoy) Pasar el token USDC explícito**: address +
   decimals 6. Verificá el contrato antes de usarlo: `symbol()` debe
   responder `USDC` y `decimals()` debe ser `6`.
5. **Redeployar** y validar con la suite funcional F-02/F-14/F-15 de
   `docs/multichain-test-matrix.md`.

## Variables de entorno por red

Prefijo por red: `ERENPAY_ETHEREUM`, `ERENPAY_BASE`, `ERENPAY_POLYGON`.

| Variable | Obligatoria | Notas |
|---|---|---|
| `ERENPAY_<RED>_ENABLED` | Sí, para usar la red | `true`/`false`; otro valor => error de configuración |
| `ERENPAY_<RED>_WALLET` | Sí, si está habilitada | Dirección receptora; ausente o inválida => fail-fast al arrancar |
| `ERENPAY_<RED>_RPC_URL` | No | Default público por red; usar uno dedicado (con API key) fuera de desarrollo local. La credencial nunca llega al browser |
| `ERENPAY_<RED>_CURRENCIES` | No | Lista separada por comas; defaults por red si se omite |
| `ERENPAY_DEFAULT_CHAIN` | No | Default: la primera red habilitada |

USDC por defecto (sin pasar `token`): **Sepolia** y **Base Sepolia** ya
lo traen (contratos verificados on-chain). **Polygon Amoy no**: el host
siempre pasa `token: { address, decimals: 6 }` en el SDK, y en nuestro
playground se configura con `NEXT_PUBLIC_ERENPAY_POLYGON_USDC_TOKEN`.

## Límites y notas operativas

- **Idempotencia global**: un `referenceId` no se reusa en ninguna red
  (decisión #60). Para un fallback entre redes, generar un ID nuevo.
- **Confirmaciones testnet**: 1 por defecto en las tres redes; se puede
  exigir más con `minConfirmations` en `verifyPayment`.
- **RPC públicos**: los defaults son de desarrollo (rate-limited). Para
  trabajo continuo, configurar un RPC dedicado por red.
- **Badge de entorno**: en testnet la UI muestra siempre el badge
  "Testnet" para que nunca se confunda con dinero real.

## Familias no-EVM y BSC (v1.1.0, orden del dueño)

| Familia | Redes | Firma | Verificación | `.env` |
|---|---|---|---|---|
| EVM | Ethereum, Base, Polygon, **BSC** (56/97) | Wallet del usuario (`0x…`) | `verifyPayment()` (charge/verify unificados) | `ERENPAY_<RED>_*` como siempre |
| Solana | devnet/mainnet-beta | **Wallet del usuario** (Phantom/Solflare vía adapter del host, método A, #57) | Firma + estado `confirmed` (o `finalized`) + transferencia parseada a destino/monto | `ERENPAY_SOLANA_ENABLED/WALLET/RPC_URL/CURRENCIES` |
| Tron | Nile/mainnet | **Wallet del usuario** (TronLink/TronWeb del host, #66) | txid + info de bloque: destino, monto, `receipt=SUCCESS`, confirmaciones | `ERENPAY_TRON_ENABLED/WALLET/NODE_URL/CURRENCIES` |
| Bitcoin | testnet/mainnet | Wallet externa del pagador (QR BIP21); el SDK no firma | txid contra API Esplora: vout al destino, monto en sats, confirmaciones | `ERENPAY_BITCOIN_ENABLED/WALLET/EXPLORER_API_URL/CURRENCIES` |
| Lightning | — | **Executor del host** (LND/LNbits): crea la invoice BOLT11 | Invoice liquidada + monto **neto** (msat→sats) contra el executor | `ERENPAY_LIGHTNING_ENABLED/CURRENCIES` + executor inyectado en código |

Claves de custodia, una frase por familia: Solana/Tron — ErenPay nunca tiene la clave, firma la wallet del usuario. Bitcoin — el pagador firma en su wallet, ErenPay solo genera el pedido y verifica. Lightning — **ErenPay no custodia fondos ni claves: cobra contra el nodo del host y la liquidación se verifica contra ese mismo executor; sin executor no hay Lightning.**

Uso mínimo no-EVM (subpaths tree-shakables `@erenpay/core/solana`, `/tron`, `/bitcoin`, `/lightning`):

```ts
const solana = createSolanaAdapter(solanaConfig, rpc);
await solana.charge({ amount: "10", currency: "USDC", tokenMint: MINT }, phantomAdapter);
const tron = createTronAdapter(tronConfig, tronGridClient);
await tron.charge({ amount: "5", currency: "USDT", tokenAddress: USDT_TRON }, tronLinkAdapter);
const bitcoin = createBitcoinAdapter(bitcoinConfig, esploraClient);
const req = bitcoin.createPaymentRequest({ amount: "0.001" }); // QR BIP21
const lightning = createLightningAdapter(lightningConfig, createLnbitsExecutor({ baseUrl, invoiceKey }));
await lightning.createPaymentRequest({ amount: "0.001", memo: "Orden 123" });
```

Suscripciones (v1.2.0) siguen solo EVM/stablecoins: ninguna familia de esta tabla promete cobros recurrentes.
