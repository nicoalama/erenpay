import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetConfigCache } from "zenipay";
import { createMockVerifier } from "../mockVerify";

const HASH = `0x${"a".repeat(64)}` as const;
const HASH_2 = `0x${"b".repeat(64)}` as const;
const WALLET = "0x1111111111111111111111111111111111111111";
const CHAIN_ID = 84532;

function setEnv(): void {
  process.env.ZENIPAY_ENV = "dev";
  process.env.ZENIPAY_BASE_ENABLED = "true";
  process.env.ZENIPAY_BASE_WALLET = WALLET;
  process.env.ZENIPAY_BASE_RPC_URL = "https://sepolia.base.org";
  process.env.ZENIPAY_BASE_CURRENCIES = "USDC,ETH";
  resetConfigCache();
}

beforeEach(setEnv);

afterEach(() => {
  for (const key of [
    "ZENIPAY_ENV",
    "ZENIPAY_BASE_ENABLED",
    "ZENIPAY_BASE_WALLET",
    "ZENIPAY_BASE_RPC_URL",
    "ZENIPAY_BASE_CURRENCIES",
  ]) {
    delete process.env[key];
  }
  resetConfigCache();
});

describe("mockVerifyZeniPayment", () => {
  it("valida un pago en Base Sepolia sin tocar la cadena", async () => {
    const verify = createMockVerifier();
    const result = await verify({
      transactionHash: HASH,
      expectedAmount: "0.001",
      referenceId: "ord_1",
      network: "base",
    });

    expect(result).toMatchObject({
      status: "VALID",
      reason: "CONFIRMED",
      referenceId: "ord_1",
      transactionHash: HASH,
      network: "base",
      chainId: CHAIN_ID,
      currency: "ETH",
      amount: "0.001",
      amountBaseUnits: 1_000_000_000_000_000n,
      confirmations: 1,
    });
  });

  it("simula los estados PENDING, FAILED e INVALID", async () => {
    const verify = createMockVerifier();
    const base = {
      transactionHash: HASH,
      expectedAmount: "0.001",
      referenceId: "ord_1",
      network: "base" as const,
    };

    await expect(verify({ ...base, scenario: "pending" })).resolves.toMatchObject({
      status: "PENDING",
      reason: "PENDING_NOT_FOUND",
      confirmations: 0,
    });
    await expect(verify({ ...base, scenario: "failed" })).resolves.toMatchObject({
      status: "FAILED",
      reason: "REVERTED",
    });
    await expect(verify({ ...base, scenario: "invalid-amount" })).resolves.toMatchObject({
      status: "INVALID",
      reason: "INVALID_AMOUNT",
    });
  });

  it("es idempotente por referenceId y por hash", async () => {
    const verify = createMockVerifier();
    const base = {
      transactionHash: HASH,
      expectedAmount: "0.001",
      referenceId: "ord_1",
      network: "base" as const,
    };

    expect((await verify(base)).status).toBe("VALID");
    expect((await verify(base)).status).toBe("VALID");

    const sameReference = await verify({ ...base, transactionHash: HASH_2 });
    expect(sameReference).toMatchObject({
      status: "DUPLICATE_REF",
      reason: "REFERENCE_REUSED",
    });

    const sameTransaction = await verify({ ...base, referenceId: "ord_2" });
    expect(sameTransaction).toMatchObject({
      status: "DUPLICATE_REF",
      reason: "TRANSACTION_REUSED",
    });
  });

  it("permite forzar un referenceId duplicado para la demo", async () => {
    const verify = createMockVerifier();
    const result = await verify({
      transactionHash: HASH,
      expectedAmount: "0.001",
      referenceId: "ord_1",
      network: "base",
      scenario: "duplicate-reference",
    });

    expect(result).toMatchObject({
      status: "DUPLICATE_REF",
      reason: "REFERENCE_REUSED",
    });
  });

  it("rechaza hash, referenceId, red o monto inválidos", async () => {
    const verify = createMockVerifier();

    await expect(
      verify({
        transactionHash: "0x123" as `0x${string}`,
        expectedAmount: "0.001",
        referenceId: "ord_1",
        network: "base",
      }),
    ).rejects.toThrowError(/hash/);

    await expect(
      verify({
        transactionHash: HASH,
        expectedAmount: "0.001",
        referenceId: "   ",
        network: "base",
      }),
    ).rejects.toThrowError(/referenceId/);

    await expect(
      verify({
        transactionHash: HASH,
        expectedAmount: "0.001",
        referenceId: "ord_1",
        network: "polygon" as const,
      }),
    ).rejects.toThrowError(/no está habilitada/);

    await expect(
      verify({
        transactionHash: HASH,
        expectedAmount: "-1",
        referenceId: "ord_1",
        network: "base",
      }),
    ).rejects.toThrowError(/Monto inválido/);
  });
});
