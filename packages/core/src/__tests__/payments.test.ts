import { describe, expect, it, vi } from "vitest";
import { resolveConfigFromEnv } from "../config/env";
import type {
  ReferenceMeta,
  ZeniConfig,
  ZeniTokenInfo,
  ZeniWallet,
} from "../types";
import { formatAmount, parseAmount } from "../payments/amount";
import {
  buildEip681Uri,
  buildPaymentRequest,
  encodeErc20Transfer,
} from "../payments/request";
import {
  InMemoryReferenceStore,
  sameReferenceMeta,
} from "../payments/idempotency";
import { withBackoff } from "../payments/retry";
import {
  ChainMismatchError,
  IdempotencyError,
  InsufficientFundsError,
  InvalidAmountError,
  InvalidReferenceError,
  InvalidTokenError,
  NetworkError,
  MissingTokenError,
  TransactionError,
  UnknownWalletError,
  UnsupportedCurrencyError,
  UserRejectionError,
  mapWalletError,
} from "../payments/errors";
import {
  checkPaymentReadiness,
  executeCharge,
  generatePaymentRequest,
  preparePayment,
} from "../payments/charge";

const WALLET = "0x1111111111111111111111111111111111111111" as const;
const TOKEN = "0x2222222222222222222222222222222222222222" as const;
const HASH = `0x${"b".repeat(64)}` as const;

function makeConfig(overrides: Record<string, string> = {}): ZeniConfig {
  return resolveConfigFromEnv({
    ZENIPAY_ENV: "testnet",
    ZENIPAY_BASE_ENABLED: "true",
    ZENIPAY_BASE_WALLET: WALLET,
    ZENIPAY_BASE_RPC_URL: "https://rpc.example.com",
    ZENIPAY_BASE_CURRENCIES: "USDC,ETH",
    ...overrides,
  }).config;
}

const USDC: ZeniTokenInfo = { address: TOKEN, decimals: 6 };

function makeWallet(overrides: Partial<ZeniWallet> = {}): ZeniWallet {
  return {
    getChainId: vi.fn(async () => 84532),
    sendTransaction: vi.fn(async () => HASH),
    getBalance: vi.fn(async () => 100_000_000_000_000_000_000n),
    getTokenBalance: vi.fn(async () => 100_000_000n),
    ...overrides,
  };
}

function nativeParams(referenceId: string) {
  return { amount: "49.00", currency: "ETH", network: "base", referenceId } as const;
}

function tokenParams(referenceId: string) {
  return {
    amount: "12.50",
    currency: "USDC",
    network: "base",
    referenceId,
    token: USDC,
  } as const;
}

describe("parseAmount / formatAmount", () => {
  it("convierte montos humanos sin punto flotante", () => {
    expect(parseAmount("49.00", 18)).toBe(49_000_000_000_000_000_000n);
    expect(parseAmount("12.5", 6)).toBe(12_500_000n);
    expect(parseAmount("1", 0)).toBe(1n);
    expect(formatAmount(49_000_000_000_000_000_000n, 18)).toBe("49");
    expect(formatAmount(1_250_000n, 6)).toBe("1.25");
  });

  it("rechaza montos inválidos o con demasiados decimales", () => {
    expect(() => parseAmount("-1", 18)).toThrowError(InvalidAmountError);
    expect(() => parseAmount("1e18", 18)).toThrowError(InvalidAmountError);
    expect(() => parseAmount("1.1234567", 6)).toThrowError(InvalidAmountError);
    expect(() => parseAmount("0", 18)).toThrowError(InvalidAmountError);
    expect(() => parseAmount("1", 37)).toThrowError(InvalidAmountError);
  });
});

describe("buildPaymentRequest", () => {
  const chain = makeConfig().chains.base!;

  it("arma una transferencia nativa directa a la wallet receptora", () => {
    expect(buildPaymentRequest({ chain, amountBaseUnits: 5n })).toEqual({
      to: WALLET,
      value: 5n,
    });
  });

  it("arma el calldata ERC-20 transfer(address,uint256)", () => {
    const calldata = encodeErc20Transfer(WALLET, 12_500_000n);
    expect(calldata.slice(0, 10)).toBe("0xa9059cbb");
    expect(calldata.slice(10, 74)).toBe(WALLET.slice(2).toLowerCase().padStart(64, "0"));
    expect(calldata.slice(74)).toBe(12_500_000n.toString(16).padStart(64, "0"));

    expect(buildPaymentRequest({ chain, amountBaseUnits: 12_500_000n, token: USDC })).toEqual({
      to: TOKEN,
      value: 0n,
      data: calldata,
    });
  });

  it("rechaza direcciones de token inválidas", () => {
    expect(() => encodeErc20Transfer("0x123" as `0x${string}`, 1n)).toThrowError(
      InvalidTokenError,
    );
  });
});

describe("mapWalletError", () => {
  it("traduce rechazo del usuario, saldo y red", () => {
    expect(mapWalletError({ code: 4001, message: "User rejected the request" })).toBeInstanceOf(
      UserRejectionError,
    );
    expect(mapWalletError(new Error("insufficient funds for gas"))).toBeInstanceOf(
      InsufficientFundsError,
    );
    expect(mapWalletError(new Error("fetch failed"))).toBeInstanceOf(NetworkError);
    expect(mapWalletError(new Error("algo raro"))).toBeInstanceOf(UnknownWalletError);
  });

  it("devuelve el mismo error si ya es ZeniError", () => {
    const error = new UserRejectionError();
    expect(mapWalletError(error)).toBe(error);
  });
});

describe("withBackoff", () => {
  it("reintenta errores transitorios con backoff exponencial", async () => {
    const delays: number[] = [];
    let attempts = 0;
    const result = await withBackoff(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new NetworkError();
        }
        return "ok";
      },
      {
        retries: 3,
        baseDelayMs: 10,
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
    );

    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    expect(delays).toEqual([10, 20]);
  });

  it("no reintenta errores no retryables", async () => {
    const operation = vi.fn(async () => {
      throw new UserRejectionError();
    });
    await expect(withBackoff(operation, { retries: 3, sleep: async () => {} })).rejects.toBeInstanceOf(
      UserRejectionError,
    );
    expect(operation).toHaveBeenCalledTimes(1);
  });
});

describe("InMemoryReferenceStore", () => {
  const meta: ReferenceMeta = { amount: "49", currency: "ETH", chainId: 84532, network: "base" };

  it("solo una llamada gana el claim", async () => {
    const store = new InMemoryReferenceStore();
    const first = await store.claim("ord_1", meta);
    const second = await store.claim("ord_1", meta);

    expect(first.claimed).toBe(true);
    expect(second.claimed).toBe(false);
    expect(second.record.status).toBe("PROCESSING");
  });

  it("completa, falla y expira registros", async () => {
    let now = 1_000;
    const store = new InMemoryReferenceStore({ ttlMs: 100, now: () => now });

    await store.claim("ord_2", meta);
    const completed = await store.complete("ord_2", HASH);
    expect(completed.status).toBe("COMPLETED");
    expect(completed.hash).toBe(HASH);

    await store.claim("ord_3", meta);
    const failed = await store.fail("ord_3", "boom");
    expect(failed.status).toBe("FAILED");
    expect(failed.failure).toBe("boom");

    now += 101;
    expect(await store.get("ord_2")).toBeUndefined();
  });

  it("compara metadata incluyendo token", () => {
    expect(sameReferenceMeta(meta, { ...meta })).toBe(true);
    expect(sameReferenceMeta(meta, { ...meta, token: TOKEN })).toBe(false);
    expect(sameReferenceMeta(meta, { ...meta, amount: "50" })).toBe(false);
  });
});

describe("preparePayment", () => {
  const config = makeConfig();

  it("valida moneda habilitada, token y referenceId", () => {
    expect(() =>
      preparePayment(config, { ...nativeParams("a"), currency: "DAI" }),
    ).toThrowError(UnsupportedCurrencyError);

    // USDC sin token explícito usa el USDC verificado de Base Sepolia.
    const withDefault = preparePayment(config, {
      ...tokenParams("b"),
      token: undefined as unknown as ZeniTokenInfo,
    });
    expect(withDefault.token?.address).toBe("0x036cbd53842c5426634e7929541ec2318f3dcf7e");

    // En prod, Base y Polygon resuelven su USDC por defecto sin token explícito.
    const prodConfig = makeConfig({
      ZENIPAY_ENV: "prod",
      ZENIPAY_POLYGON_ENABLED: "true",
      ZENIPAY_POLYGON_WALLET: WALLET,
      ZENIPAY_POLYGON_RPC_URL: "https://rpc.example.com",
      ZENIPAY_POLYGON_CURRENCIES: "USDC,POL",
    });
    const baseProd = preparePayment(prodConfig, {
      ...tokenParams("b4"),
      token: undefined as unknown as ZeniTokenInfo,
    });
    expect(baseProd.token?.address).toBe("0x833589fcd6edb6e08f4c7c32d4f71b54bda02913");
    const polygonProd = preparePayment(prodConfig, {
      ...tokenParams("b3"),
      network: "polygon",
      token: undefined as unknown as ZeniTokenInfo,
    });
    expect(polygonProd.token?.address).toBe("0x3c499c542cef5e3811e1192ce708dcc503016b4b");

    // En Polygon Amoy no hay USDC verificado: el token sigue siendo obligatorio.
    const polygonConfig = makeConfig({
      ZENIPAY_POLYGON_ENABLED: "true",
      ZENIPAY_POLYGON_WALLET: WALLET,
      ZENIPAY_POLYGON_RPC_URL: "https://rpc.example.com",
      ZENIPAY_POLYGON_CURRENCIES: "USDC,POL",
    });
    expect(() =>
      preparePayment(polygonConfig, {
        ...tokenParams("b2"),
        network: "polygon",
        token: undefined as unknown as ZeniTokenInfo,
      }),
    ).toThrowError(MissingTokenError);

    expect(() =>
      preparePayment(config, { ...nativeParams("c"), token: USDC }),
    ).toThrowError(InvalidTokenError);

    expect(() => preparePayment(config, { ...nativeParams("   ") })).toThrowError(
      InvalidReferenceError,
    );

    expect(() =>
      preparePayment(config, { ...nativeParams("d"), amount: "0" }),
    ).toThrowError(InvalidAmountError);

    expect(() =>
      preparePayment(config, { ...nativeParams("e"), network: "ethereum" }),
    ).toThrowError();
  });

  it("normaliza el monto y el token en la metadata de idempotencia", () => {
    const prepared = preparePayment(config, tokenParams("ord_meta"));
    expect(prepared.meta).toEqual({
      amount: "12.5",
      currency: "USDC",
      chainId: 84532,
      network: "base",
      token: TOKEN,
    });
    expect(prepared.request.to).toBe(TOKEN);
  });
});

describe("generatePaymentRequest", () => {
  const config = makeConfig();

  it("genera la URI EIP-681 nativa con el monto en wei", () => {
    const request = generatePaymentRequest(config, {
      amount: "49.00",
      currency: "ETH",
      network: "base",
    });

    expect(request.uri).toBe(`ethereum:${WALLET}@84532?value=49000000000000000000`);
    expect(request.recipient).toBe(WALLET);
    expect(request.chainId).toBe(84532);
    expect(request.amount).toBe("49");
    expect(request.amountBaseUnits).toBe(49_000_000_000_000_000_000n);
    expect(request.token).toBeUndefined();
  });

  it("genera la URI EIP-681 ERC-20 con transfer y uint256", () => {
    const request = generatePaymentRequest(config, {
      amount: "12.50",
      currency: "USDC",
      network: "base",
      token: USDC,
    });

    expect(request.uri).toBe(
      `ethereum:${TOKEN}@84532/transfer?address=${WALLET}&uint256=12500000`,
    );
    expect(request.token).toBe(TOKEN);
    expect(request.amount).toBe("12.5");
  });

  it("valida red, moneda, token y monto sin necesitar wallet", () => {
    expect(() =>
      generatePaymentRequest(config, { amount: "1", currency: "ETH", network: "ethereum" }),
    ).toThrowError();

    expect(() =>
      generatePaymentRequest(config, { amount: "1", currency: "DAI", network: "base" }),
    ).toThrowError(UnsupportedCurrencyError);

    expect(() =>
      generatePaymentRequest(config, {
        amount: "1",
        currency: "USDC",
        network: "base",
        token: { address: "0x123" as `0x${string}`, decimals: 6 },
      }),
    ).toThrowError(InvalidTokenError);

    expect(() =>
      generatePaymentRequest(config, { amount: "0", currency: "ETH", network: "base" }),
    ).toThrowError(InvalidAmountError);
  });

  it("buildEip681Uri rechaza montos fuera de uint256", () => {
    const chain = config.chains.base!;
    expect(() => buildEip681Uri({ chain, amountBaseUnits: 0n })).toThrowError(
      InvalidAmountError,
    );
    expect(() => buildEip681Uri({ chain, amountBaseUnits: 2n ** 256n })).toThrowError(
      InvalidAmountError,
    );
  });
});

describe("checkPaymentReadiness", () => {
  const config = makeConfig();

  it("detecta red incorrecta antes de leer saldo", async () => {
    const wallet = makeWallet({ getChainId: vi.fn(async () => 1) });
    const readiness = await checkPaymentReadiness(config, nativeParams("r1"), { wallet });

    expect(readiness.status).toBe("CHAIN_MISMATCH");
    expect(readiness.expectedChainId).toBe(84532);
    expect(wallet.getBalance).not.toHaveBeenCalled();
  });

  it("detecta saldo insuficiente en nativo y en token", async () => {
    const native = await checkPaymentReadiness(config, nativeParams("r2"), {
      wallet: makeWallet({ getBalance: vi.fn(async () => 1n) }),
    });
    expect(native.status).toBe("INSUFFICIENT_FUNDS");

    const token = await checkPaymentReadiness(config, tokenParams("r3"), {
      wallet: makeWallet({ getTokenBalance: vi.fn(async () => 1n) }),
    });
    expect(token.status).toBe("INSUFFICIENT_FUNDS");
  });

  it("devuelve READY cuando red y saldo coinciden o no hay lectura de saldo", async () => {
    const ready = await checkPaymentReadiness(config, nativeParams("r4"), {
      wallet: makeWallet(),
    });
    expect(ready.status).toBe("READY");
    expect(ready.balance).toBe(100_000_000_000_000_000_000n);

    const noBalance = makeWallet();
    delete (noBalance as { getBalance?: unknown }).getBalance;
    const unknown = await checkPaymentReadiness(config, nativeParams("r5"), {
      wallet: noBalance,
    });
    expect(unknown.status).toBe("READY");
    expect(unknown.balance).toBeUndefined();
  });
});

describe("executeCharge", () => {
  it("cobra en moneda nativa y registra el resultado", async () => {
    const config = makeConfig();
    const store = new InMemoryReferenceStore();
    const wallet = makeWallet();

    const result = await executeCharge({ config, store }, nativeParams("ord_native"), { wallet });

    expect(result).toEqual({
      status: "SUCCESS",
      referenceId: "ord_native",
      hash: HASH,
      chainId: 84532,
      currency: "ETH",
      amount: "49",
    });
    expect(wallet.sendTransaction).toHaveBeenCalledWith({
      to: WALLET,
      value: 49_000_000_000_000_000_000n,
    });
    expect((await store.get("ord_native"))?.status).toBe("COMPLETED");
  });

  it("cobra un ERC-20 con transfer()", async () => {
    const config = makeConfig();
    const wallet = makeWallet();

    await executeCharge({ config, store: new InMemoryReferenceStore() }, tokenParams("ord_token"), {
      wallet,
    });

    expect(wallet.sendTransaction).toHaveBeenCalledWith({
      to: TOKEN,
      value: 0n,
      data: encodeErc20Transfer(WALLET, 12_500_000n),
    });
    expect(wallet.getTokenBalance).toHaveBeenCalledWith(TOKEN);
  });

  it("no cobra dos veces el mismo referenceId y devuelve el resultado previo", async () => {
    const config = makeConfig();
    const store = new InMemoryReferenceStore();
    const wallet = makeWallet();

    const first = await executeCharge({ config, store }, nativeParams("ord_dup"), { wallet });
    const second = await executeCharge({ config, store }, nativeParams("ord_dup"), { wallet });

    expect(second).toEqual(first);
    expect(wallet.sendTransaction).toHaveBeenCalledTimes(1);
  });

  it("rechaza reutilizar un referenceId con otro monto, red o token", async () => {
    const config = makeConfig();
    const store = new InMemoryReferenceStore();
    const wallet = makeWallet();

    await executeCharge({ config, store }, nativeParams("ord_mismatch"), { wallet });

    await expect(
      executeCharge({ config, store }, { ...nativeParams("ord_mismatch"), amount: "50.00" }, { wallet }),
    ).rejects.toBeInstanceOf(IdempotencyError);
    expect(wallet.sendTransaction).toHaveBeenCalledTimes(1);
  });

  it("rechaza un referenceId que ya está en proceso", async () => {
    const config = makeConfig();
    const store = new InMemoryReferenceStore();
    const prepared = preparePayment(config, nativeParams("ord_busy"));
    await store.claim("ord_busy", prepared.meta);

    await expect(
      executeCharge({ config, store }, nativeParams("ord_busy"), { wallet: makeWallet() }),
    ).rejects.toBeInstanceOf(IdempotencyError);
  });

  it("bloquea red incorrecta y saldo insuficiente sin firmar ni registrar", async () => {
    const config = makeConfig();
    const store = new InMemoryReferenceStore();

    const wrongChain = makeWallet({ getChainId: vi.fn(async () => 1) });
    await expect(
      executeCharge({ config, store }, nativeParams("ord_chain"), { wallet: wrongChain }),
    ).rejects.toBeInstanceOf(ChainMismatchError);
    expect(wrongChain.sendTransaction).not.toHaveBeenCalled();
    expect(await store.get("ord_chain")).toBeUndefined();

    const poor = makeWallet({ getBalance: vi.fn(async () => 1n) });
    await expect(
      executeCharge({ config, store }, nativeParams("ord_poor"), { wallet: poor }),
    ).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(poor.sendTransaction).not.toHaveBeenCalled();
  });

  it("traduce y persiste el fallo de la wallet", async () => {
    const config = makeConfig();
    const store = new InMemoryReferenceStore();
    const wallet = makeWallet({
      sendTransaction: vi.fn(async () => {
        throw { code: 4001, message: "User rejected the request" };
      }),
    });

    await expect(
      executeCharge({ config, store }, nativeParams("ord_reject"), { wallet }),
    ).rejects.toBeInstanceOf(UserRejectionError);

    const record = await store.get("ord_reject");
    expect(record?.status).toBe("FAILED");
  });

  it("rechaza un hash inválido devuelto por la wallet", async () => {
    const config = makeConfig();
    const store = new InMemoryReferenceStore();
    const wallet = makeWallet({ sendTransaction: vi.fn(async () => "0x123" as `0x${string}`) });

    await expect(
      executeCharge({ config, store }, nativeParams("ord_hash"), { wallet }),
    ).rejects.toBeInstanceOf(TransactionError);
    expect((await store.get("ord_hash"))?.status).toBe("FAILED");
  });

  it("reintenta lecturas transitorias de red", async () => {
    const config = makeConfig();
    let attempts = 0;
    const wallet = makeWallet({
      getChainId: vi.fn(async () => {
        attempts += 1;
        if (attempts < 2) {
          throw new Error("fetch failed");
        }
        return 84532;
      }),
    });

    const result = await executeCharge({ config, store: new InMemoryReferenceStore() }, nativeParams("ord_retry"), {
      wallet,
      retry: { retries: 2, sleep: async () => {} },
    });

    expect(result.status).toBe("SUCCESS");
    expect(attempts).toBe(2);
  });
});
