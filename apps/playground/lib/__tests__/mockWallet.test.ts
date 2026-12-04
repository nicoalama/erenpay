import { describe, expect, it } from "vitest";
import { UserRejectionError } from "zenipay";
import { MOCK_BALANCE, MOCK_HASH, createMockWallet } from "../mockWallet";

describe("createMockWallet", () => {
  it("devuelve la red y el saldo configurados", async () => {
    const wallet = createMockWallet({ chainId: 84532 });

    await expect(wallet.getChainId()).resolves.toBe(84532);
    await expect(wallet.getBalance?.()).resolves.toBe(MOCK_BALANCE);
    await expect(wallet.getTokenBalance?.("0x0000000000000000000000000000000000000000")).resolves.toBe(
      MOCK_BALANCE,
    );
  });

  it("envía un hash fijo sin tocar la cadena", async () => {
    const wallet = createMockWallet({ chainId: 84532 });

    await expect(
      wallet.sendTransaction({
        to: "0x1111111111111111111111111111111111111111",
        value: 1_000_000_000_000_000n,
      }),
    ).resolves.toBe(MOCK_HASH);
  });

  it("simula el rechazo del usuario con un error tipado", async () => {
    const wallet = createMockWallet({ chainId: 84532, reject: true });

    await expect(
      wallet.sendTransaction({
        to: "0x1111111111111111111111111111111111111111",
        value: 1_000_000_000_000_000n,
      }),
    ).rejects.toBeInstanceOf(UserRejectionError);
  });
});
