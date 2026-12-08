import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createZeniPay } from "../createZeniPay";
import { getConfig, resetConfigCache } from "../config/env";
import { ConfigNotFoundError } from "../config/errors";
import { ChainMismatchError, InsufficientFundsError } from "../payments/errors";
import type { ZeniWallet } from "../types";

const WALLET = "0x1111111111111111111111111111111111111111";
const HASH = `0x${"a".repeat(64)}` as const;

function makeWallet(overrides: Partial<ZeniWallet> = {}): ZeniWallet {
  return {
    getChainId: vi.fn(async () => 84532),
    sendTransaction: vi.fn(async () => HASH),
    getBalance: vi.fn(async () => 100_000_000_000_000_000_000n),
    ...overrides,
  };
}

const MANAGED_KEYS = [
  "ZENIPAY_ENV",
  "ZENIPAY_DEFAULT_CHAIN",
  "ZENIPAY_ETHEREUM_ENABLED",
  "ZENIPAY_ETHEREUM_WALLET",
  "ZENIPAY_ETHEREUM_RPC_URL",
  "ZENIPAY_ETHEREUM_CURRENCIES",
  "ZENIPAY_BASE_ENABLED",
  "ZENIPAY_BASE_WALLET",
  "ZENIPAY_BASE_RPC_URL",
  "ZENIPAY_BASE_CURRENCIES",
  "ZENIPAY_POLYGON_ENABLED",
  "ZENIPAY_POLYGON_WALLET",
  "ZENIPAY_POLYGON_RPC_URL",
  "ZENIPAY_POLYGON_CURRENCIES",
] as const;

function setEnv(values: Record<string, string>): void {
  for (const key of MANAGED_KEYS) {
    delete process.env[key];
  }
  for (const [key, value] of Object.entries(values)) {
    process.env[key] = value;
  }
}

beforeEach(() => {
  resetConfigCache();
});

afterEach(() => {
  for (const key of MANAGED_KEYS) {
    delete process.env[key];
  }
  resetConfigCache();
});

describe("createZeniPay", () => {
  it("inicializa solo con Env Vars y expone la configuración validada", () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
      ZENIPAY_BASE_RPC_URL: "https://rpc.example.com",
      ZENIPAY_BASE_CURRENCIES: "USDC",
    });

    const warn = vi.fn();
    const zeni = createZeniPay({ logger: { warn } });

    expect(zeni.environment).toBe("testnet");
    expect(zeni.isTestnet).toBe(true);
    expect(zeni.safeMode).toBe(false);
    expect(zeni.config.chains.base?.rpcUrl).toBe("https://rpc.example.com");
    expect(zeni.getChain("base").chainId).toBe(84532);
    expect(warn).not.toHaveBeenCalled();
  });

  it("activa SAFE_MODE y emite advertencias cuando usa valores por defecto", () => {
    setEnv({
      ZENIPAY_ENV: "prod",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });

    const onWarning = vi.fn();
    const warn = vi.fn();
    const zeni = createZeniPay({ onWarning, logger: { warn } });

    expect(zeni.safeMode).toBe(true);
    expect(onWarning).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();
  });

  it("no arranca si falta una variable crítica", () => {
    setEnv({ ZENIPAY_ENV: "testnet", ZENIPAY_BASE_ENABLED: "true" });

    expect(() => createZeniPay({ logger: { warn: vi.fn() } })).toThrowError(
      ConfigNotFoundError,
    );
  });

  it("lanza al pedir una red no habilitada", () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });

    const zeni = createZeniPay({ logger: { warn: vi.fn() } });
    expect(() => zeni.getChain("ethereum")).toThrowError(ConfigNotFoundError);
  });

  it("reutiliza la configuración cacheada entre inicializaciones", () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });
    const first = createZeniPay({ logger: { warn: vi.fn() } });

    setEnv({
      ZENIPAY_ENV: "prod",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });
    const second = createZeniPay({ logger: { warn: vi.fn() } });

    expect(getConfig()).toBe(first.getConfig());
    expect(second.environment).toBe("testnet");
    expect(second.getChain("base").chainId).toBe(84532);
  });

  it("charge() envía una transferencia nativa y devuelve el resultado", async () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });
    const zeni = createZeniPay({ logger: { warn: vi.fn() } });
    const wallet = makeWallet();

    const result = await zeni.charge(
      {
        amount: "49.00",
        currency: "ETH",
        network: "base",
        referenceId: "ord_12345",
      },
      { wallet },
    );

    expect(result).toEqual({
      status: "SUCCESS",
      referenceId: "ord_12345",
      hash: HASH,
      chainId: 84532,
      currency: "ETH",
      amount: "49",
    });
    expect(wallet.sendTransaction).toHaveBeenCalledWith({
      to: WALLET,
      value: 49_000_000_000_000_000_000n,
    });
  });

  it("checkPaymentReadiness() reporta red incorrecta y saldo insuficiente", async () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });
    const zeni = createZeniPay({ logger: { warn: vi.fn() } });
    const params = {
      amount: "49.00",
      currency: "ETH",
      network: "base",
      referenceId: "ord_ready",
    } as const;

    const mismatch = await zeni.checkPaymentReadiness(params, {
      wallet: makeWallet({ getChainId: vi.fn(async () => 1) }),
    });
    expect(mismatch.status).toBe("CHAIN_MISMATCH");

    const poor = await zeni.checkPaymentReadiness(params, {
      wallet: makeWallet({ getBalance: vi.fn(async () => 1n) }),
    });
    expect(poor.status).toBe("INSUFFICIENT_FUNDS");
    expect(poor.balance).toBe(1n);

    const ready = await zeni.checkPaymentReadiness(params, { wallet: makeWallet() });
    expect(ready.status).toBe("READY");
  });

  it("charge() bloquea red incorrecta y saldo insuficiente antes de firmar", async () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });
    const zeni = createZeniPay({ logger: { warn: vi.fn() } });
    const params = {
      amount: "49.00",
      currency: "ETH",
      network: "base",
      referenceId: "ord_blocked",
    } as const;

    const wrongChain = makeWallet({ getChainId: vi.fn(async () => 1) });
    await expect(zeni.charge(params, { wallet: wrongChain })).rejects.toBeInstanceOf(
      ChainMismatchError,
    );
    expect(wrongChain.sendTransaction).not.toHaveBeenCalled();

    const poor = makeWallet({ getBalance: vi.fn(async () => 1n) });
    await expect(zeni.charge(params, { wallet: poor })).rejects.toBeInstanceOf(
      InsufficientFundsError,
    );
    expect(poor.sendTransaction).not.toHaveBeenCalled();
  });

  it("generatePaymentRequest() crea el pedido QR sin wallet", () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });
    const zeni = createZeniPay({ logger: { warn: vi.fn() } });

    const request = zeni.generatePaymentRequest({
      amount: "49.00",
      currency: "ETH",
      network: "base",
    });

    expect(request.uri).toBe(`ethereum:${WALLET}@84532?value=49000000000000000000`);
    expect(request.network).toBe("base");
  });

  it("verifyPayment() valida contra la cadena y comparte idempotencia", async () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
    });
    const zeni = createZeniPay({ logger: { warn: vi.fn() } });
    const txHash = `0x${"e".repeat(64)}` as const;
    const responses: Record<string, unknown> = {
      eth_chainId: "0x14a34",
      eth_blockNumber: "0x64",
      eth_getTransactionByHash: {
        from: "0x4444444444444444444444444444444444444444",
        to: WALLET,
        value: `0x${(49_000_000_000_000_000_000n).toString(16)}`,
        input: "0x",
      },
      eth_getTransactionReceipt: { status: "0x1", blockNumber: "0x63" },
    };
    const rpc = {
      request: vi.fn(async (method: string) => responses[method]),
    };
    const params = {
      transactionHash: txHash,
      expectedAmount: "49.00",
      referenceId: "pay_verify",
      network: "base",
    } as const;

    const first = await zeni.verifyPayment(params, { rpc, retry: { retries: 0 } });
    expect(first).toMatchObject({ status: "VALID", reason: "CONFIRMED", chainId: 84532 });

    const repeated = await zeni.verifyPayment(params, { rpc, retry: { retries: 0 } });
    expect(repeated.status).toBe("VALID");
  });

  it("suggestChainSwitch() devuelve los datos de la red configurada", () => {
    setEnv({
      ZENIPAY_ENV: "testnet",
      ZENIPAY_BASE_ENABLED: "true",
      ZENIPAY_BASE_WALLET: WALLET,
      ZENIPAY_BASE_RPC_URL: "https://rpc.example.com",
    });
    const zeni = createZeniPay({ logger: { warn: vi.fn() } });

    expect(zeni.suggestChainSwitch("base")).toEqual({
      network: "base",
      chainId: 84532,
      name: "Base Sepolia",
      rpcUrl: "https://rpc.example.com",
      message: "Para cobrar en Base Sepolia (chainId 84532), cambiá la red de tu wallet a Base Sepolia.",
    });
  });
});
