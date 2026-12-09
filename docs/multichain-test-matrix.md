# Matriz de pruebas multichain — v1.1.0 (#63)

**Alcance vigente: solo testnet** (decisión del dueño). Las variantes prod
del registro existen pero están dormidas: sin defaults de token y fuera de
esta matriz hasta la fase de lanzamiento.

El documento tiene dos capas:

1. **Trazabilidad técnica** (unitarias con RPC/wallet mockeados): qué caso
   de cada issue de diseño ya está cubierto por código y dónde vive.
2. **Suite funcional QA** (abajo): casos ejecutables de punta a punta sobre
   el playground/SDK en testnets reales, con precondiciones, pasos y
   resultado esperado — el set de pruebas a nivel funcional.

## 1. Trazabilidad técnica (unitarias)

| ID | Issue | Caso | Dónde / estado |
|----|-------|------|----------------|
| R-01 | #54 | Registro testnet: chainId, explorer tx/address, nombre (Sepolia 11155111, Base Sepolia 84532, Amoy 80002) | `chains.test.ts` — cubierto |
| R-02 | #54 | Confirmaciones por defecto en testnet = 1 (override con `minConfirmations`) | `chains.test.ts`, `verify.test.ts` — cubierto |
| R-03 | #54 | USDC por defecto solo donde está verificado: Sepolia y Base Sepolia; Amoy y todo prod sin default | `chains.test.ts` — cubierto |
| U-01 | #56 | `parseAmount`/`formatAmount` en 18/6/0 decimales sin flotante; rechazo de inválidos | `payments.test.ts` — cubierto |
| U-02 | #56 | URI EIP-681 nativa y ERC-20; rechazo fuera de uint256 | `payments.test.ts` — cubierto |
| U-03 | #56 | Builder ERC-20 `transfer(address,uint256)`; rechazo de direcciones inválidas | `payments.test.ts` — cubierto |
| C-01 | #55 | Sin wallet => red fuera; wallet presente invalida => fail-fast; `_ENABLED` legacy ignorado | `config.test.ts` — cubierto |
| C-02 | #55 | Default chain deshabilitada => error; primera red habilitada como default | `config.test.ts` — cubierto |
| C-03 | #55 | `.env` del MVP sin cambios sigue resolviendo (Sepolia) | `config.test.ts` — cubierto |
| P-01 | #56 | `preparePayment`: USDC sin token usa el default de Sepolia/Base Sepolia | `payments.test.ts` — cubierto |
| P-02 | #56 | `preparePayment`: Polygon Amoy sin token => `MissingTokenError` | `payments.test.ts` — cubierto |
| P-03 | #56 | `charge`: red incorrecta y saldo insuficiente bloquean antes de firmar | `payments.test.ts` — cubierto |
| V-01 | #59 | `verifyPayment`: éxito nativo y ERC-20 (incl. Amoy con token explícito); monto/destinatario exactos | `verify.test.ts` — cubierto |
| V-02 | #59 | Confirmaciones insuficientes => `PENDING`; tx inexistente => `PENDING`; revertida => `FAILED` | `verify.test.ts` — cubierto |
| V-03 | #59 | `eth_chainId` distinto => rechazo; errores RPC => `NetworkError`; `maxAgeSeconds` | `verify.test.ts` — cubierto |
| I-01 | #60 | Mismo `referenceId`: segundo intento no cobra dos veces; en proceso => rechazo | `payments.test.ts` — cubierto |
| I-02 | #60 | Mismo `referenceId` con otra red/monto/token => rechazo (alcance **global**, decisión #60) | `payments.test.ts` — cubierto |
| I-04 | #60 | `verifyPayment` idempotente por `referenceId` y por hash | `verify.test.ts` — cubierto |
| S-01 | #57 | Decimals SPL (6/9), URI Solana Pay, verify por firma/mint | Pendiente gated: sin executor Solana |
| B-01 | #58 | Montos en sats, URI BIP-21 / Lightning, verify por txid/invoice | Pendiente gated: sin executor BTC/LN |
| W-02 | #62 | Lint + typecheck + build de la web | Cubierto en cada commit |

> Nota I-02: el texto original de #63 decía "otra red (independiente)".
> Manda la decisión de #60: alcance **global**.

## 2. Suite funcional QA (ejecutable en testnet)

Precondición general: playground desplegado; wallet pagadora con fondos
testnet (ETH/POL para gas + USDC) y wallet receptora configurada por
env vars. Evidencia por caso: captura o link al explorador de la tx.

| ID | Caso | Precondición | Pasos | Resultado esperado |
|----|------|--------------|-------|--------------------|
| F-01 | Selector de red por habilitación | Solo `ERENPAY_ETHEREUM_WALLET` definida (sin flag) | Abrir `/playground` y mirar el panel de configuración | El selector lista únicamente Sepolia (11155111); ninguna red deshabilitada aparece |
| F-02 | Habilitar Base Sepolia | `ERENPAY_BASE_WALLET` definida, redeploy | Abrir playground, seleccionar Base Sepolia | Aparece "Base Sepolia · 84532"; status bar, balances y explorador pasan a Base |
| F-03 | Pago QR exitoso en Sepolia | Wallet con USDC Sepolia + ETH | Modo QR-only: escanear con wallet móvil y pagar el monto exacto | El balance USDC receptor sube exactamente el monto; link válido a `sepolia.etherscan.io` |
| F-04 | Checkout completo con detección | Ídem F-03 | Modo checkout: pagar → esperar | Flujo LOADING→…→CONFIRMED en la consola; se muestra "View transaction" con hash real |
| F-05 | Verify de pago válido | Hash de un pago confirmado (F-03/F-04) | Modo verify: pegar el hash | Filas Mined/Token/Recipient/Amount en verde; confirmaciones ≥ 1; log `verify: VALID` |
| F-06 | Verify con monto distinto | Hash de pago por otro monto | Pegar el hash con monto esperado distinto en el playground | Fila "Amount exact" en rojo; log `verify: check failed rows` |
| F-07 | Verify con hash inexistente | Hash aleatorio bien formado | Pegar el hash y verificar | "Not on {red} yet"; no se marca válido |
| F-08 | Red incorrecta en wallet | Wallet conectada en otra red | Intentar `charge` por SDK/playground | Bloqueado antes de firmar con error de red incorrecta; nada enviado on-chain |
| F-09 | Saldo insuficiente | Wallet sin USDC (o sin ETH para gas) | Intentar pagar | Bloqueado antes de firmar informando saldo insuficiente (token y/o nativo) |
| F-10 | `referenceId` duplicado | Pago ya completado con un ID | Repetir `charge` con el mismo ID y monto | No se genera un segundo cobro; devuelve el resultado previo |
| F-11 | `referenceId` reusado con otros datos | Ídem F-10 | Repetir con distinto monto o distinta red | Rechazado (alcance global #60); ningún cobro nuevo |
| F-12 | Red no habilitada por config | Base deshabilitada | `charge`/`verifyPayment` con `network: "base"` vía SDK | Error de configuración; la red no existe para el SDK |
| F-13 | Badge y entorno testnet | `ERENPAY_ENV=testnet` | Abrir home y playground | Badge "Testnet" visible; status bar muestra `testnet` (nunca prod en esta fase) |
| F-14 | Amoy sin token configurado | `ERENPAY_POLYGON_WALLET` definida, sin `NEXT_PUBLIC_ERENPAY_POLYGON_USDC_TOKEN` | Seleccionar Polygon Amoy en modo QR | No se genera QR; aviso indicando la variable faltante |
| F-15 | Amoy con token explícito | `NEXT_PUBLIC_ERENPAY_POLYGON_USDC_TOKEN` seteado (contrato USDC de Amoy) | Seleccionar Amoy, pagar con wallet fondeada en Amoy | QR EIP-681 válido contra ese contrato; detección y balance funcionan igual que F-03 |
| F-16 | Límites visibles de alcance | — | Revisar playground y `/docs/networks` | Texto claro: pagos únicos en toda red habilitada; suscripciones (v1.2.0) solo EVM/ERC-20; el pagador paga el gas |

Prioridad: F-03, F-04, F-05, F-10 y F-11 son bloqueantes (dinero e
idempotencia). F-02, F-14 y F-15 se ejecutan al habilitar Base/Amoy.

## Definition of Done del milestone v1.1.0

- [x] `tsc --noEmit` en el core
- [x] Suite unitaria verde (84 tests, solo testnet)
- [x] Suite funcional QA definida (sección 2)
- [ ] Build tree-shakable por adaptador (#61; hoy solo existe EVM)
- [ ] Ejecución F-02 (Base Sepolia) y F-14/F-15 (Amoy) con fondos del dueño
- [x] Sin regresión del MVP: suite previa verde (C-03)
