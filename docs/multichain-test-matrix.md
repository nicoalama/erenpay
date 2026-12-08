# Matriz de pruebas multichain — v1.1.0 (#63)

Estrategia por familia:

- **EVM (Ethereum, Base, Polygon)**: unitarias con RPC y wallet mockeados
  (sin fondos) + integración manual en testnet con la wallet del dueño.
- **Solana (#57)**: unitarias con executor mockeado cuando exista el
  adaptador; integración en devnet. Bloqueado por decisión de diseño.
- **Bitcoin/Lightning (#58)**: mock del executor del host; signet o nodo de
  test del host para integración. Bloqueado por decisión de diseño.

Niveles: `U` = unitaria automatizada · `M` = manual en testnet (fondos de
prueba del dueño) · `P` = pendiente, gated por el diseño del adaptador.

| ID | Issue | Caso | Nivel | Dónde / estado |
|----|-------|------|-------|----------------|
| R-01 | #54 | Registro: chainId, explorer tx/address y nombre por red y entorno | U | `chains.test.ts` — cubierto |
| R-02 | #54 | Confirmaciones mínimas por defecto (eth prod 2, polygon prod 3, resto 1) | U | `chains.test.ts` + `verify.test.ts` (Polygon prod E2E) — cubierto |
| R-03 | #54 | `getKnownUsdc`: default solo donde existe; Amoy sin default | U | `chains.test.ts` — cubierto |
| U-01 | #56 | `parseAmount`/`formatAmount` en 18/6/0 decimales sin flotante; rechazo de inválidos | U | `payments.test.ts` — cubierto |
| U-02 | #56 | URI EIP-681 nativa y ERC-20; rechazo fuera de uint256 | U | `payments.test.ts` — cubierto |
| U-03 | #56 | Builder ERC-20 `transfer(address,uint256)`; rechazo de direcciones inválidas | U | `payments.test.ts` — cubierto |
| C-01 | #55 | Habilitada sin wallet / wallet vacía o inválida / `_ENABLED` inválido => fail-fast | U | `config.test.ts` — cubierto |
| C-02 | #55 | Default chain deshabilitada => error; primera red habilitada como default | U | `config.test.ts` — cubierto |
| C-03 | #55 | `.env` del MVP sin cambios sigue resolviendo (Sepolia) | U | `config.test.ts` — cubierto |
| C-04 | #55 | RPC inválido rechazado; RPC/monedas personalizados respetados | U | `config.test.ts` — cubierto |
| P-01 | #56 | `preparePayment`: USDC sin token usa el default verificado (Base Sepolia, Base prod, Polygon prod) | U | `payments.test.ts` — cubierto |
| P-02 | #56 | `preparePayment`: Polygon Amoy sin token => `MissingTokenError` | U | `payments.test.ts` — cubierto |
| P-03 | #56 | `charge`: red incorrecta y saldo insuficiente bloquean antes de firmar | U | `payments.test.ts`, `createZeniPay.test.ts` — cubierto |
| P-04 | #56 | `charge` nativo y ERC-20 registran resultado; hash inválido rechazado | U | `payments.test.ts` — cubierto |
| V-01 | #59 | `verifyPayment`: éxito nativo y ERC-20 por calldata; monto/destinatario exactos | U | `verify.test.ts` — cubierto |
| V-02 | #59 | Confirmaciones insuficientes => `PENDING`; alcanzadas => `VALID` (Polygon prod: 2 vs 3) | U | `verify.test.ts` — cubierto |
| V-03 | #59 | Tx inexistente/sin recibo => `PENDING`; tx revertida => `FAILED` | U | `verify.test.ts` — cubierto |
| V-04 | #59 | `eth_chainId` distinto al configurado => rechazo; errores RPC => `NetworkError` | U | `verify.test.ts` — cubierto |
| V-05 | #59 | Pago más viejo que `maxAgeSeconds` rechazado; validación de params antes del RPC | U | `verify.test.ts` — cubierto |
| I-01 | #60 | Mismo `referenceId`, misma red: segundo intento devuelve el previo / en proceso | U | `payments.test.ts` — cubierto |
| I-02 | #60 | Mismo `referenceId`, otra red/monto/token => rechazo (alcance **global**, decisión #60) | U | `payments.test.ts` — cubierto |
| I-03 | #60 | Crash entre envío y registro: el claim previo bloquea el doble cobro | U | `payments.test.ts` (store) — cubierto por diseño de claim |
| I-04 | #60 | `verifyPayment` idempotente por `referenceId` y por hash | U | `verify.test.ts` — cubierto |
| S-01 | #57 | Decimals SPL (6/9), URI Solana Pay, verify por firma/mint | P | Gated: no existe executor Solana en el SDK |
| B-01 | #58 | Montos en sats, URI BIP-21 / invoice Lightning, verify por txid/invoice | P | Gated: no existe executor BTC/LN en el SDK |
| W-01 | #62 | Playground: selector solo con redes habilitadas; QR/balances/verify siguen la red | M | Manual — verificado con Sepolia; repetir al habilitar Base/Polygon |
| W-02 | #62 | Lint + typecheck + build de la web | U | CI local del repo web — cubierto en cada commit |
| T-01 | — | Integración Sepolia: pago USDC real y detección on-chain | M | Hecho en fase 1 (playground) |
| T-02 | — | Integración Base Sepolia: pago USDC real | M | Pendiente: wallet/fondos del dueño |
| T-03 | — | Integración Polygon Amoy (token explícito) y validación del default Polygon mainnet | M | Pendiente: wallet/fondos del dueño; hasta entonces el default mainnet es una aserción del dueño, no una verificación |

> Nota sobre I-02: el texto original de #63 decía "misma referencia otra
> red (independiente)". La decisión de #60 fijó alcance **global** (un
> `referenceId` no se reusa en ninguna red); la matriz refleja la decisión.

## Definition of Done del milestone v1.1.0

- [x] `tsc --noEmit` en el core
- [x] Suite unitaria verde (84 tests)
- [ ] Build tree-shakable por adaptador (#61; hoy solo existe el adaptador EVM)
- [x] Playground por red habilitada (Sepolia; resto al habilitarlas, W-01)
- [ ] Integración testnet Base Sepolia / Amoy (T-02, T-03 — fondos del dueño)
- [ ] Validación on-chain del default USDC Polygon mainnet (T-03)
- [x] Sin regresión del MVP: la suite previa sigue verde (C-03)
