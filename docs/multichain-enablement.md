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
ZeniPay es **no custodial**: nunca guarda claves. Wallet, RPC y fondos los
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

Prefijo por red: `ZENIPAY_ETHEREUM`, `ZENIPAY_BASE`, `ZENIPAY_POLYGON`.

| Variable | Obligatoria | Notas |
|---|---|---|
| `ZENIPAY_<RED>_ENABLED` | Sí, para usar la red | `true`/`false`; otro valor => error de configuración |
| `ZENIPAY_<RED>_WALLET` | Sí, si está habilitada | Dirección receptora; ausente o inválida => fail-fast al arrancar |
| `ZENIPAY_<RED>_RPC_URL` | No | Default público por red; usar uno dedicado (con API key) fuera de desarrollo local. La credencial nunca llega al browser |
| `ZENIPAY_<RED>_CURRENCIES` | No | Lista separada por comas; defaults por red si se omite |
| `ZENIPAY_DEFAULT_CHAIN` | No | Default: la primera red habilitada |

USDC por defecto (sin pasar `token`): **Sepolia** y **Base Sepolia** ya
lo traen (contratos verificados on-chain). **Polygon Amoy no**: el host
siempre pasa `token: { address, decimals: 6 }` en el SDK, y en nuestro
playground se configura con `NEXT_PUBLIC_ZENIPAY_POLYGON_USDC_TOKEN`.

## Límites y notas operativas

- **Idempotencia global**: un `referenceId` no se reusa en ninguna red
  (decisión #60). Para un fallback entre redes, generar un ID nuevo.
- **Confirmaciones testnet**: 1 por defecto en las tres redes; se puede
  exigir más con `minConfirmations` en `verifyPayment`.
- **RPC públicos**: los defaults son de desarrollo (rate-limited). Para
  trabajo continuo, configurar un RPC dedicado por red.
- **Badge de entorno**: en testnet la UI muestra siempre el badge
  "Testnet" para que nunca se confunda con dinero real.
