# Guía de integración: de 0 a cobrar en 5 minutos

ZeniPay es un motor de cobros cripto **non-custodial** para apps React/Next.js.
La app host define el monto y ZeniPay prepara la transacción; la wallet del
pagador firma y envía los fondos directo a la wallet receptora. No hay custodia,
no hay servidor central y no hay panel de administración.

Toda la configuración se define con **variables de entorno** (`ZENIPAY_*`) y se
lee una sola vez al inicializar. Cambiar una variable requiere **redeploy** o
reinicio del proceso.

---

## 0. Requisitos

- Node.js 18 o superior.
- pnpm, npm o yarn.
- Una wallet con fondos de prueba en una testnet (Base Sepolia, Sepolia o
  Polygon Amoy).
- Un RPC HTTPS para la red elegida. Si no definís uno, el SDK usa el RPC
  público por defecto de esa red.

---

## 1. Instalar

Dentro de este monorepo usá los paquetes locales:

```bash
pnpm add @zenipay/core@workspace:* @zenipay/react@workspace:*
```

Cuando los paquetes estén publicados en npm:

```bash
npm install @zenipay/core @zenipay/react
```

`@zenipay/core` contiene el core (configuración, cobro, QR y verificación).
`@zenipay/react` contiene los hooks y componentes (`useZeniCharge`,
`<ZeniCheckout />`, `<ZeniQRHost />` y el badge de ambiente).

---

## 2. Configurar las Env Vars

Creá un `.env.local` en la raíz de tu app Next.js:

```env
# testnet | prod
ZENIPAY_ENV=testnet

# Red que se usa cuando el host no especifica otra.
ZENIPAY_DEFAULT_CHAIN=base

# Base Sepolia en testnet; Base mainnet en prod.
ZENIPAY_BASE_ENABLED=true
ZENIPAY_BASE_WALLET=0xTuWalletReceptoraDePrueba
ZENIPAY_BASE_RPC_URL=https://sepolia.base.org
ZENIPAY_BASE_CURRENCIES=USDC,ETH
```

### Variables principales

| Variable | Obligatoria | Qué define |
| --- | --- | --- |
| `ZENIPAY_ENV` | Sí | `testnet` o `prod`. Cambia las redes y activa el badge de prueba. |
| `ZENIPAY_DEFAULT_CHAIN` | No | Red usada si el checkout no recibe `network`. |
| `ZENIPAY_<RED>_ENABLED` | Sí, por red | `true` para habilitar Ethereum, Base o Polygon. |
| `ZENIPAY_<RED>_WALLET` | Sí, si la red está habilitada | Wallet que recibe los fondos. |
| `ZENIPAY_<RED>_RPC_URL` | No | RPC HTTPS propio. Si falta, se usa el público por defecto. |
| `ZENIPAY_<RED>_CURRENCIES` | No | Lista separada por comas, por ejemplo `USDC,ETH`. |

Reemplazá `<RED>` por `ETHEREUM`, `BASE` o `POLYGON`.

> **Importante:** estas variables no son secretos, pero tampoco las publiques de
> más. Nunca pongas claves privadas, seed phrases ni API keys privadas en
> `ZENIPAY_*`. La wallet configurada es solo una dirección receptora.

### Next.js: exponer las variables al cliente

El SDK lee `process.env.ZENIPAY_*` en el navegador. Next.js no expone esas
variables al cliente por defecto, así que inlinalas en `next.config.mjs`:

```js
// next.config.mjs
const zeniEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => key.startsWith("ZENIPAY_")),
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Los paquetes del monorepo se compilan junto con la app.
  transpilePackages: ["@zenipay/core", "@zenipay/react"],
  // Inlina las ZENIPAY_* en el bundle del cliente en tiempo de build.
  env: zeniEnv,
};

export default nextConfig;
```

Con esto, las variables quedan **horneadas en el build**. Si cambiás una, hacé
un nuevo deploy; no alcanza con reiniciar el navegador.

Para cargar un archivo de entorno concreto en desarrollo podés usar
`dotenv-cli`:

```json
{
  "scripts": {
    "dev": "dotenv -e .env.test -- next dev",
    "build": "dotenv -e .env.test -- next build"
  }
}
```

---

## 3. Inicializar el SDK

Creá un módulo que inicialice el SDK una sola vez:

```ts
// lib/zeni.ts
import { createZeniPay } from "@zenipay/core";

let cached: ReturnType<typeof createZeniPay> | null = null;

export function getZeni() {
  if (cached === null) {
    cached = createZeniPay({
      logger: { warn: (message) => console.warn(message) },
    });
  }
  return cached;
}
```

`createZeniPay()` valida las variables al arrancar. Si falta una variable
crítica lanza `ConfigNotFoundError` o `ConfigInvalidError` con el nombre exacto
de la variable; si una red no está habilitada, `getChain()` lanza
`ConfigNotFoundError`.

En un componente cliente podés capturar ese error para mostrar una pantalla de
configuración en lugar de romper el render:

```tsx
const [zeni, setZeni] = useState<ReturnType<typeof createZeniPay> | null>(null);
const [configError, setConfigError] = useState<string | null>(null);

useEffect(() => {
  try {
    setZeni(getZeni());
  } catch (error) {
    setConfigError(error instanceof Error ? error.message : "Configuración inválida");
  }
}, []);
```

---

## 4. Mostrar el checkout

`<ZeniCheckout />` consume `useZeniCharge` y muestra los estados
`INITIALIZING`, `CONNECT_WALLET`, `READY`, `CHARGE_PENDING`, `SUCCESS` y
`ERROR`. También muestra el badge de ambiente antes del título.

La wallet se inyecta como un objeto `ZeniWallet`. El SDK no incluye un adaptador
de MetaMask/WalletConnect todavía; podés pasar el tuyo. Ejemplo mínimo con un
proveedor inyectado (MetaMask u otro EIP-1193):

```tsx
// components/InjectedWallet.ts
import type { ZeniWallet } from "@zenipay/core";

type EthereumProvider = {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
};

export function createInjectedWallet(provider: EthereumProvider): ZeniWallet {
  return {
    async getChainId() {
      return Number(await provider.request({ method: "eth_chainId" }));
    },
    async getBalance() {
      const value = (await provider.request({ method: "eth_getBalance", params: ["latest"] })) as string;
      return BigInt(value);
    },
    async sendTransaction(tx) {
      return (await provider.request({
        method: "eth_sendTransaction",
        params: [
          {
            to: tx.to,
            value: `0x${tx.value.toString(16)}`,
            ...(tx.data !== undefined ? { data: tx.data } : {}),
          },
        ],
      })) as `0x${string}`;
    },
  };
}
```

Y el checkout:

```tsx
// app/checkout/page.tsx
"use client";

import { useMemo, useState } from "react";
import { ZeniCheckout } from "@zenipay/react";
import { getZeni } from "@/lib/zeni";
import { createInjectedWallet } from "@/components/InjectedWallet";

export default function CheckoutPage() {
  const [zeni] = useState(() => {
    try {
      return getZeni();
    } catch {
      return null;
    }
  });
  const referenceId = useMemo(() => `ord_${crypto.randomUUID()}`, []);
  const wallet = useMemo(
    () => (window.ethereum ? createInjectedWallet(window.ethereum) : undefined),
    [],
  );

  if (zeni === null) {
    return <p>ZeniPay no está configurado. Revisá las variables ZENIPAY_*.</p>;
  }

  return (
    <ZeniCheckout
      zeni={zeni}
      referenceId={referenceId}
      amount="0.001"
      currency="ETH"
      network="base"
      {...(wallet !== undefined ? { wallet } : {})}
      onSuccess={(result) => console.log("Pago enviado:", result.hash)}
      onError={(error) => console.error(error.code, error.message)}
    />
  );
}
```

**Qué mirar:**
- El badge debe decir `TESTNET` o `DEV MODE` en entornos de prueba.
- Sin wallet, el checkout queda en `CONNECT_WALLET`.
- Con la red incorrecta, el SDK lanza `ChainMismatchError` antes de firmar.
- Con saldo insuficiente, lanza `InsufficientFundsError`.
- Si el usuario rechaza la firma, lanza `UserRejectionError`.

El error siempre trae un `code` estable (`ZENI-002_USER_REJECTED`,
`ZENI-003_INSUFFICIENT_FUNDS`, etc.) para que el host muestre ayuda específica.

---

## 5. Cobrar por QR (sin wallet conectada)

`<ZeniQRHost />` genera una URI EIP-681 y un QR. No necesita wallet, ni que la
app esté abierta en el dispositivo del pagador. También ofrece un botón para
copiar el código.

```tsx
import { ZeniQRHost } from "@zenipay/react";

<ZeniQRHost
  zeni={zeni}
  amount="12.50"
  currency="USDC"
  network="base"
  token={{ address: "0xTokenUSDC", decimals: 6 }}
/>;
```

- Pago nativo: `ethereum:<wallet>@<chainId>?value=<wei>`
- ERC-20: `ethereum:<token>@<chainId>/transfer?address=<wallet>&uint256=<monto>`

El QR **solo prepara el pedido**. No confirma el pago. La confirmación se hace
en el servidor con `verifyPayment()` (sección 7).

---

## Gas: quién lo paga

El pagador paga siempre el fee de red (gas) en la moneda nativa (ETH en Ethereum/Base, POL en
Polygon). ZeniPay no patrocina transacciones: no hay paymaster ni modo relayer. `charge()` le
pide a la wallet conectada que firme y envíe, y esa wallet cubre el fee. Es responsabilidad de
la app que integra asegurarse de que la wallet del pagador tenga saldo nativo suficiente para el
gas antes de pedirle que pague, y explicárselo al cliente. Esto no afecta la validación de monto
exacto: el gas se paga aparte en moneda nativa, así que el monto en token llega exacto.

---

## 6. Probar un cobro en testnet

1. Conseguí ETH de prueba en Base Sepolia (faucet de Base o Alchemy).
2. Configurá `ZENIPAY_ENV=testnet` y `ZENIPAY_BASE_ENABLED=true`.
3. Arrancá la app con `pnpm dev` o `npm run dev`.
4. Abrí la página de checkout.
5. Verificá que el badge diga `TESTNET`.
6. Pagá un monto pequeño y firmá en la wallet.
7. Al terminar, guardá el `hash` que devuelve `onSuccess`.

Si el cobro falla, revisá esta tabla:

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| `Falta la variable de entorno ZENIPAY_ENV` | No se cargó el `.env` | Copiá `.env.example` a `.env.local` y reiniciá. |
| `La red X no está habilitada` | Falta `_ENABLED=true` o `_WALLET` | Completá ambas variables y redeploy. |
| `ChainMismatchError` | La wallet está en otra red | Cambiá la red en la wallet o usá `suggestChainSwitch()`. |
| `InsufficientFundsError` | Saldo menor al monto + gas | Pedí más fondos de prueba. |
| `UserRejectionError` | El usuario canceló la firma | Mostrá un botón de reintento. |
| El QR no aparece | Monto, red o token inválidos | Revisá que el token tenga `address` y `decimals`. |

---

## 7. Verificar el pago en el servidor

Nunca confíes en el monto, la dirección o el estado que reporta el cliente.
En tu backend, después de recibir el hash, llamá a `verifyPayment()`:

```ts
// app/api/verify/route.ts (server-side)
import { createZeniPay, InMemoryVerificationStore } from "@zenipay/core";

const zeni = createZeniPay();
const store = new InMemoryVerificationStore(); // solo demo

export async function POST(request: Request) {
  const body = await request.json();

  const result = await zeni.verifyPayment(
    {
      transactionHash: body.transactionHash,
      expectedAmount: body.expectedAmount,
      referenceId: body.referenceId,
      network: body.network,
      minConfirmations: 1,
      maxAgeSeconds: 60 * 60,
    },
    { store, onAudit: (event) => console.log("audit", event) },
  );

  if (result.status === "VALID") {
    // Entregar el pedido una sola vez.
  }

  return Response.json(result);
}
```

Estados posibles:

| Estado | Significado |
| --- | --- |
| `VALID` | Pago confirmado y datos correctos. |
| `PENDING` | La transacción no existe, no tiene recibo o le faltan confirmaciones. |
| `FAILED` | La transacción revirtió en la cadena. |
| `INVALID` | Red, monto, destinatario, remitente, token o antigüedad incorrectos. |
| `DUPLICATE_REF` | El `referenceId` o el hash ya se usaron con otros datos. |

> El `InMemoryVerificationStore` sirve para demos y tests. En producción usá un
> `VerificationStore` persistente con restricciones únicas sobre `referenceId` y
> `(chainId, transactionHash)`. Si no, un reinicio del proceso pierde la
> idempotencia.

---

## 8. Conceptos clave

### `referenceId`: idempotencia

Es el identificador único de tu pedido (`ord_12345`). Evita contar dos veces el
mismo pago y evita reutilizar una transacción para otro pedido. Generalo en tu
backend, no en el cliente, y guardalo junto al pedido.

### Configuración inmutable por deploy

Las `ZENIPAY_*` se leen al iniciar el proceso. Si cambiás una wallet, un RPC o
una red, hacé un nuevo deploy. Esto reduce la superficie de ataque y evita
cambios de destino sin revisión.

### Badge de ambiente

`<ZeniCheckout />` y `<ZeniQRHost />` muestran `<ZeniEnvironmentBadge />`:

- `testnet`: aviso con `⚠` y color de advertencia.
- `prod`: indicación neutra.

El badge no lee variables por su cuenta: usa el entorno ya validado por el SDK.
Su atributo `data-zeni-risk="true"` marca el entorno de prueba para estilos,
tests y automatización; no es un riesgo de seguridad real.

---

## 9. Deploy y variables de entorno

### Vercel

1. Project Settings → Environment Variables.
2. Cargá cada `ZENIPAY_*` para Production y/o Preview.
3. Hacé un nuevo deploy. Next inlina las variables en el build del cliente, así
   que un simple restart no alcanza.

### AWS

- **ECS/Fargate:** definí las variables en la task definition o en SSM
  Parameter Store / Secrets Manager.
- **Lambda:** definí las variables en la función o en SSM.
- **Amplify:** cargá las variables en App settings → Environment variables y
  redeployá.

En todos los casos, cambiá la variable y volvé a desplegar. No hay cambios en
caliente.

---

## 10. Checklist de seguridad

- [ ] La verificación del pago corre en el servidor, no en el cliente.
- [ ] Usás un `VerificationStore` persistente con restricciones únicas.
- [ ] El `referenceId` se genera y se guarda en tu backend.
- [ ] La configuración se gestiona solo por Env Vars y un nuevo deploy.
- [ ] Probaste primero en `dev`/`testnet` y viste el badge de advertencia.
- [ ] No pusiste claves privadas ni seed phrases en `ZENIPAY_*`.
- [ ] El RPC es HTTPS y, si es propio, tiene límites de uso.

---

## Archivos de ejemplo

- [`docs/examples/ExamplePage.tsx`](./examples/ExamplePage.tsx): página
  copiable con checkout, wallet inyectada y QR.
- [`docs/examples/.env.example`](./examples/.env.example): variables mínimas
  para testnet.

---

## ¿Y ahora?

- Si el cobro funciona en testnet, pasá a `prod` con las wallets reales y un
  RPC propio.
- Si querés cobrar sin conectar wallet, usá `<ZeniQRHost />` y verificá el pago
  en el servidor.
- Si necesitás MetaMask o WalletConnect empaquetados, seguí el issue #6 del
  roadmap.
