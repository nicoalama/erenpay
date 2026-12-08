import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveConfigFromEnv } from "../config/env";
import type {
  VerificationStore,
  VerifyPaymentParams,
  ZeniConfig,
  ZeniRpcClient,
  ZeniTokenInfo,
  ZeniVerificationAuditEvent,
} from "../types";
import {
  InvalidReferenceError,
  InvalidTransactionHashError,
  InvalidVerificationParamsError,
  MissingTokenError,
  UnsupportedCurrencyError,
} from "../payments/errors";
import { verifyPayment } from "../payments/verify";
import {
  InMemoryVerificationStore,
  sameVerificationMeta,
} from "../payments/verificationStore";
import { createJsonRpcClient } from "../payments/rpc";

const WALLET = "0x1111111111111111111111111111111111111111" as const;
const TOKEN = "0x2222222222222222222222222222222222222222" as const;
const OTHER = "0x3333333333333333333333333333333333333333" as const;
const FROM = "0x4444444444444444444444444444444444444444" as const;
const HASH = `0x${"a".repeat(64)}` as const;
const HASH_2 = `0x${"b".repeat(64)}` as const;
const CHAIN_ID = 84532;
const BLOCK = 100;
const AMOUNT_BASE = 49_000_000_000_000_000_000n;
const USDC: ZeniTokenInfo = { address: TOKEN, decimals: 6 };

function makeConfig(): ZeniConfig {
  return resolveConfigFromEnv({
    ZENIPAY_ENV: "testnet",
    ZENIPAY_BASE_ENABLED: "true",
    ZENIPAY_BASE_WALLET: WALLET,
    ZENIPAY_BASE_RPC_URL: "https://rpc.example.com",
    ZENIPAY_BASE_CURRENCIES: "USDC,ETH",
  }).config;
}

function hex(value: bigint | number): string {
  return `0x${value.toString(16)}`;
}

function transferInput(recipient: `0x${string}`, amount: bigint): `0x${string}` {
  return `0xa9059cbb${recipient.slice(2).toLowerCase().padStart(64, "0")}${amount
    .toString(16)
    .padStart(64, "0")}` as `0x${string}`;
}

interface RpcOverrides {
  readonly chainId?: unknown;
  readonly blockNumber?: unknown;
  readonly transaction?: unknown;
  readonly receipt?: unknown;
  readonly block?: unknown;
}

function makeRpc(overrides: RpcOverrides = {}): ZeniRpcClient {
  const responses: Record<string, unknown> = {
    eth_chainId: overrides.chainId ?? hex(CHAIN_ID),
    eth_blockNumber: overrides.blockNumber ?? hex(BLOCK),
    eth_getTransactionByHash:
      overrides.transaction === undefined
        ? { from: FROM, to: WALLET, value: hex(AMOUNT_BASE), input: "0x" }
        : overrides.transaction,
    eth_getTransactionReceipt:
      overrides.receipt === undefined
        ? { status: "0x1", blockNumber: hex(BLOCK - 1) }
        : overrides.receipt,
    eth_getBlockByNumber: overrides.block ?? { timestamp: "0x66000000" },
  };
  return {
    request: vi.fn(async (method: string) => responses[method]),
  };
}

function baseParams(overrides: Partial<VerifyPaymentParams> = {}): VerifyPaymentParams {
  return {
    transactionHash: HASH,
    expectedAmount: "49.00",
    referenceId: "pay_1",
    network: "base",
    ...overrides,
  };
}

function verify(
  rpc: ZeniRpcClient,
  params: VerifyPaymentParams = baseParams(),
  options: {
    store?: VerificationStore;
    onAudit?: (event: ZeniVerificationAuditEvent) => void;
    now?: () => number;
  } = {},
) {
  return verifyPayment(makeConfig(), params, {
    rpc,
    store: options.store ?? new InMemoryVerificationStore(),
    retry: { retries: 0 },
    ...(options.onAudit !== undefined ? { onAudit: options.onAudit } : {}),
    ...(options.now !== undefined ? { now: options.now } : {}),
  });
}

describe("verifyPayment", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("valida un pago nativo confirmado y audita el resultado", async () => {
    const onAudit = vi.fn();
    const result = await verify(makeRpc(), baseParams(), { onAudit });

    expect(result).toMatchObject({
      status: "VALID",
      reason: "CONFIRMED",
      referenceId: "pay_1",
      transactionHash: HASH,
      network: "base",
      chainId: CHAIN_ID,
      currency: "ETH",
      amount: "49",
      amountBaseUnits: AMOUNT_BASE,
      confirmations: 2,
      requiredConfirmations: 1,
      from: FROM,
      to: WALLET,
    });
    expect(onAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "ZENI_PAYMENT_VERIFICATION",
        status: "VALID",
        reason: "CONFIRMED",
        confirmations: 2,
      }),
    );
  });

  it("usa la moneda nativa por defecto y respeta currency/token explícitos", async () => {
    const native = await verify(makeRpc());
    expect(native.currency).toBe("ETH");

    const token = await verify(
      makeRpc({
        transaction: {
          from: FROM,
          to: TOKEN,
          value: "0x0",
          input: transferInput(WALLET, 12_500_000n),
        },
      }),
      baseParams({
        expectedAmount: "12.50",
        currency: "USDC",
        token: USDC,
      }),
    );
    expect(token.status).toBe("VALID");
    expect(token.currency).toBe("USDC");
    expect(token.token).toBe(TOKEN);
  });

  it("rechaza montos y destinatarios que no coinciden", async () => {
    const wrongAmount = await verify(
      makeRpc({
        transaction: {
          from: FROM,
          to: WALLET,
          value: hex(AMOUNT_BASE - 1n),
          input: "0x",
        },
      }),
    );
    expect(wrongAmount).toMatchObject({ status: "INVALID", reason: "INVALID_AMOUNT" });

    const wrongRecipient = await verify(
      makeRpc({
        transaction: { from: FROM, to: OTHER, value: hex(AMOUNT_BASE), input: "0x" },
      }),
    );
    expect(wrongRecipient).toMatchObject({
      status: "INVALID",
      reason: "INVALID_RECIPIENT",
    });
  });

  it("valida el remitente solo si expectedFrom está presente", async () => {
    const wrongSender = await verify(makeRpc(), baseParams({ expectedFrom: OTHER }));
    expect(wrongSender).toMatchObject({ status: "INVALID", reason: "INVALID_SENDER" });

    const okSender = await verify(makeRpc(), baseParams({ expectedFrom: FROM }));
    expect(okSender.status).toBe("VALID");
  });

  it("devuelve PENDING cuando la transacción no existe o no tiene recibo", async () => {
    const notFound = await verify(makeRpc({ transaction: null }));
    expect(notFound).toMatchObject({ status: "PENDING", reason: "PENDING_NOT_FOUND" });

    const notMined = await verify(makeRpc({ receipt: null }));
    expect(notMined).toMatchObject({
      status: "PENDING",
      reason: "PENDING_NOT_MINED",
      from: FROM,
      to: WALLET,
    });
  });

  it("devuelve PENDING si faltan confirmaciones", async () => {
    const pending = await verify(makeRpc(), baseParams({ minConfirmations: 5 }));
    expect(pending).toMatchObject({
      status: "PENDING",
      reason: "PENDING_CONFIRMATIONS",
      confirmations: 2,
      requiredConfirmations: 5,
    });
  });

  it("devuelve FAILED si la transacción revirtió", async () => {
    const failed = await verify(
      makeRpc({ receipt: { status: "0x0", blockNumber: hex(BLOCK - 1) } }),
    );
    expect(failed).toMatchObject({ status: "FAILED", reason: "REVERTED" });
  });

  it("detecta una red distinta a la configurada", async () => {
    const wrongNetwork = await verify(makeRpc({ chainId: hex(1) }));
    expect(wrongNetwork).toMatchObject({ status: "INVALID", reason: "INVALID_NETWORK" });
  });

  it("rechaza pagos más viejos que maxAgeSeconds", async () => {
    const now = () => 1_700_000_000_000;
    const blockTimestamp = Math.floor(now() / 1_000) - 3_600;
    const stale = await verify(
      makeRpc({ block: { timestamp: hex(blockTimestamp) } }),
      baseParams({ maxAgeSeconds: 60 }),
      { now },
    );
    expect(stale).toMatchObject({ status: "INVALID", reason: "STALE_TRANSACTION" });
  });

  it("valida transferencias ERC-20 por calldata", async () => {
    const params = baseParams({
      expectedAmount: "12.50",
      currency: "USDC",
      token: USDC,
    });

    const valid = await verify(
      makeRpc({
        transaction: {
          from: FROM,
          to: TOKEN,
          value: "0x0",
          input: transferInput(WALLET, 12_500_000n),
        },
      }),
      params,
    );
    expect(valid.status).toBe("VALID");
    expect(valid.amount).toBe("12.5");

    const wrongRecipient = await verify(
      makeRpc({
        transaction: {
          from: FROM,
          to: TOKEN,
          value: "0x0",
          input: transferInput(OTHER, 12_500_000n),
        },
      }),
      params,
    );
    expect(wrongRecipient).toMatchObject({
      status: "INVALID",
      reason: "INVALID_RECIPIENT",
    });

    const wrongAmount = await verify(
      makeRpc({
        transaction: {
          from: FROM,
          to: TOKEN,
          value: "0x0",
          input: transferInput(WALLET, 12_400_000n),
        },
      }),
      params,
    );
    expect(wrongAmount).toMatchObject({ status: "INVALID", reason: "INVALID_AMOUNT" });

    const wrongToken = await verify(
      makeRpc({
        transaction: {
          from: FROM,
          to: OTHER,
          value: "0x0",
          input: transferInput(WALLET, 12_500_000n),
        },
      }),
      params,
    );
    expect(wrongToken).toMatchObject({ status: "INVALID", reason: "INVALID_TOKEN" });
  });

  it("es idempotente por referenceId y por hash de transacción", async () => {
    const store = new InMemoryVerificationStore();

    const first = await verify(makeRpc(), baseParams(), { store });
    expect(first.status).toBe("VALID");

    const same = await verify(makeRpc(), baseParams(), { store });
    expect(same.status).toBe("VALID");

    const otherHash = await verify(
      makeRpc({
        transaction: {
          from: FROM,
          to: WALLET,
          value: hex(AMOUNT_BASE),
          input: "0x",
        },
      }),
      baseParams({ transactionHash: HASH_2 }),
      { store },
    );
    expect(otherHash).toMatchObject({
      status: "DUPLICATE_REF",
      reason: "REFERENCE_REUSED",
    });

    const reusedTx = await verify(makeRpc(), baseParams({ referenceId: "pay_2" }), { store });
    expect(reusedTx).toMatchObject({
      status: "DUPLICATE_REF",
      reason: "TRANSACTION_REUSED",
    });
  });

  it("valida los parámetros antes de tocar el RPC", async () => {
    const rpc = makeRpc();

    await expect(
      verifyPayment(makeConfig(), baseParams({ transactionHash: "0x123" as `0x${string}` }), {
        rpc,
        retry: { retries: 0 },
      }),
    ).rejects.toBeInstanceOf(InvalidTransactionHashError);

    await expect(
      verifyPayment(makeConfig(), baseParams({ minConfirmations: -1 }), {
        rpc,
        retry: { retries: 0 },
      }),
    ).rejects.toBeInstanceOf(InvalidVerificationParamsError);

    await expect(
      verifyPayment(makeConfig(), baseParams({ maxAgeSeconds: -1 }), {
        rpc,
        retry: { retries: 0 },
      }),
    ).rejects.toBeInstanceOf(InvalidVerificationParamsError);

    await expect(verify(makeRpc(), baseParams({ referenceId: "   " }))).rejects.toBeInstanceOf(
      InvalidReferenceError,
    );

    await expect(
      verify(makeRpc(), baseParams({ currency: "DAI" })),
    ).rejects.toBeInstanceOf(UnsupportedCurrencyError);

    // En Polygon Amoy no hay USDC verificado: el token sigue siendo obligatorio
    // y la validación ocurre antes de tocar el RPC.
    const polygonConfig = resolveConfigFromEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_POLYGON_ENABLED: "true",
      ZENIPAY_POLYGON_WALLET: WALLET,
      ZENIPAY_POLYGON_RPC_URL: "https://rpc.example.com",
      ZENIPAY_POLYGON_CURRENCIES: "USDC,POL",
    }).config;
    const polygonRpc = makeRpc();
    await expect(
      verifyPayment(polygonConfig, baseParams({ network: "polygon", currency: "USDC" }), {
        rpc: polygonRpc,
        retry: { retries: 0 },
      }),
    ).rejects.toBeInstanceOf(MissingTokenError);
    expect(polygonRpc.request).not.toHaveBeenCalled();

    expect(rpc.request).not.toHaveBeenCalled();
  });

  it("Polygon prod: usa el USDC por defecto y exige 3 confirmaciones", async () => {
    const config = resolveConfigFromEnv({
      ZENIPAY_ENV: "prod",
      ZENIPAY_POLYGON_ENABLED: "true",
      ZENIPAY_POLYGON_WALLET: WALLET,
      ZENIPAY_POLYGON_RPC_URL: "https://rpc.example.com",
      ZENIPAY_POLYGON_CURRENCIES: "USDC,POL",
    }).config;
    const polygonUsdc = "0x3c499c542cEF5E3811e1192ce708dCC503016b4b" as const;
    const run = (latestBlock: number, referenceId: string) =>
      verifyPayment(
        config,
        baseParams({
          network: "polygon",
          currency: "USDC",
          expectedAmount: "12.50",
          referenceId,
        }),
        {
          rpc: makeRpc({
            chainId: hex(137),
            blockNumber: hex(latestBlock),
            transaction: {
              from: FROM,
              to: polygonUsdc,
              value: "0x0",
              input: transferInput(WALLET, 12_500_000n),
            },
          }),
          store: new InMemoryVerificationStore(),
          retry: { retries: 0 },
        },
      );

    // Recibo en el bloque 99: con latest=100 hay 2 confirmaciones (< 3).
    expect((await run(100, "pay_poly_pending")).status).toBe("PENDING");
    expect((await run(101, "pay_poly_valid")).status).toBe("VALID");
  });

  it("propaga los errores de RPC como NetworkError", async () => {
    const rpc: ZeniRpcClient = {
      request: vi.fn(async () => {
        throw new Error("boom");
      }),
    };
    await expect(verify(rpc)).rejects.toThrowError(/No se pudo consultar eth_chainId/);
  });
});

describe("InMemoryVerificationStore", () => {
  it("distingue un claim nuevo, repetido y con datos distintos", async () => {
    const store = new InMemoryVerificationStore({ now: () => 1_000 });
    const meta = {
      transactionHash: HASH,
      chainId: CHAIN_ID,
      network: "base" as const,
      currency: "ETH",
      amount: "49",
    };

    await expect(store.claim("pay_1", meta)).resolves.toMatchObject({ status: "CLAIMED" });
    await expect(store.claim("pay_1", meta)).resolves.toMatchObject({
      status: "ALREADY_CLAIMED",
    });
    await expect(
      store.claim("pay_1", { ...meta, amount: "50" }),
    ).resolves.toMatchObject({ status: "REFERENCE_USED" });
    await expect(store.claim("pay_2", meta)).resolves.toMatchObject({
      status: "TRANSACTION_USED",
    });
  });

  it("expira registros y compara metadata normalizada", async () => {
    let now = 1_000;
    const store = new InMemoryVerificationStore({ ttlMs: 100, now: () => now });
    const meta = {
      transactionHash: HASH,
      chainId: CHAIN_ID,
      network: "base" as const,
      currency: "USDC",
      amount: "12.5",
      token: TOKEN,
    };

    await store.claim("pay_1", meta);
    await expect(store.get("pay_1")).resolves.toMatchObject({ referenceId: "pay_1" });

    now += 101;
    await expect(store.get("pay_1")).resolves.toBeUndefined();
    await expect(store.claim("pay_2", meta)).resolves.toMatchObject({ status: "CLAIMED" });

    expect(sameVerificationMeta(meta, { ...meta, transactionHash: HASH_2 })).toBe(false);
    expect(
      sameVerificationMeta(meta, {
        ...meta,
        transactionHash: HASH.toUpperCase().replace("0X", "0x") as `0x${string}`,
      }),
    ).toBe(true);
  });
});

describe("createJsonRpcClient", () => {
  it("envía JSON-RPC y devuelve el resultado", async () => {
    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x1" }), {
        status: 200,
      }),
    );
    const client = createJsonRpcClient({
      url: "https://rpc.example.com",
      fetch: fetcher as unknown as typeof fetch,
    });

    await expect(client.request("eth_chainId", [])).resolves.toBe("0x1");
    expect(fetcher).toHaveBeenCalledWith(
      "https://rpc.example.com",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("convierte errores HTTP y JSON-RPC en NetworkError", async () => {
    const httpError = createJsonRpcClient({
      url: "https://rpc.example.com",
      fetch: (async () => new Response("nope", { status: 502 })) as unknown as typeof fetch,
    });
    await expect(httpError.request("eth_chainId", [])).rejects.toThrowError(/HTTP 502/);

    const rpcError = createJsonRpcClient({
      url: "https://rpc.example.com",
      fetch: (async () =>
        new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { message: "boom" } }), {
          status: 200,
        })) as unknown as typeof fetch,
    });
    await expect(rpcError.request("eth_chainId", [])).rejects.toThrowError(/boom/);
  });
});
