import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfigError, UserRejectionError } from "@zenipay/core";
import type { ChargeOptions, ChargeParams, ChargeResult, ZeniPay, ZeniWallet } from "@zenipay/core";
import { useZeniCharge } from "../useZeniCharge";

const HASH = `0x${"c".repeat(64)}` as const;
const RESULT: ChargeResult = {
  status: "SUCCESS",
  referenceId: "ord_hook",
  hash: HASH,
  chainId: 84532,
  currency: "ETH",
  amount: "49",
};

function makeWallet(): ZeniWallet {
  return {
    getChainId: vi.fn(async () => 84532),
    sendTransaction: vi.fn(async () => HASH),
  };
}

function makeZeni(charge = vi.fn(async () => RESULT)): ZeniPay {
  return {
    environment: "dev",
    isTestnet: true,
    config: { chains: {} },
    safeMode: false,
    getConfig: vi.fn(),
    getChain: vi.fn(),
    checkPaymentReadiness: vi.fn(),
    suggestChainSwitch: vi.fn(),
    charge,
  } as unknown as ZeniPay;
}

const INPUT = { amount: "49.00", currency: "ETH", network: "base" } as const;

describe("useZeniCharge", () => {
  it("monta en IDLE y ejecuta el cobro con el referenceId del hook", async () => {
    const charge = vi.fn(async (_params: ChargeParams, _options: ChargeOptions) => RESULT);
    const zeni = makeZeni(charge);
    const wallet = makeWallet();
    const { result } = renderHook(() => useZeniCharge(zeni, "ord_hook", { wallet }));

    expect(result.current.status).toBe("IDLE");
    expect(result.current.configured).toBe(true);
    expect(result.current.environment).toBe("dev");
    expect(result.current.isTestnet).toBe(true);

    await act(async () => {
      await result.current.charge(INPUT);
    });

    expect(charge).toHaveBeenCalledWith(
      { ...INPUT, referenceId: "ord_hook" },
      expect.objectContaining({ wallet }),
    );
    expect(result.current.status).toBe("SUCCESS");
    expect(result.current.result).toEqual(RESULT);
    expect(result.current.error).toBeUndefined();
  });

  it("refleja los estados del core mientras firma", async () => {
    const charge = vi.fn(async (_params: ChargeParams, options: ChargeOptions) => {
      options.onStatus?.("READY");
      options.onStatus?.("PENDING_SIGNATURE");
      return RESULT;
    });
    const { result } = renderHook(() =>
      useZeniCharge(makeZeni(charge), "ord_states", { wallet: makeWallet() }),
    );

    await act(async () => {
      await result.current.charge(INPUT);
    });

    expect(result.current.status).toBe("SUCCESS");
  });

  it("traduce y expone errores tipados", async () => {
    const failure = new UserRejectionError();
    const charge = vi.fn(async () => {
      throw failure;
    });
    const { result } = renderHook(() =>
      useZeniCharge(makeZeni(charge), "ord_error", { wallet: makeWallet() }),
    );

    await act(async () => {
      await expect(result.current.charge(INPUT)).rejects.toBe(failure);
    });

    expect(result.current.status).toBe("FAILED");
    expect(result.current.error).toBe(failure);
  });

  it("no rompe el render sin SDK y falla con ConfigError al cobrar", async () => {
    const { result } = renderHook(() => useZeniCharge(null, "ord_null"));

    expect(result.current.status).toBe("IDLE");
    expect(result.current.configured).toBe(false);
    expect(result.current.environment).toBeNull();
    expect(result.current.isTestnet).toBe(false);

    await act(async () => {
      await expect(result.current.charge(INPUT)).rejects.toBeInstanceOf(ConfigError);
    });
    expect(result.current.status).toBe("FAILED");
  });

  it("falla con ConfigError si no hay wallet", async () => {
    const { result } = renderHook(() => useZeniCharge(makeZeni(), "ord_wallet"));

    await act(async () => {
      await expect(result.current.charge(INPUT)).rejects.toBeInstanceOf(ConfigError);
    });
    expect(result.current.status).toBe("FAILED");
  });

  it("reset() vuelve a IDLE", async () => {
    const { result } = renderHook(() =>
      useZeniCharge(makeZeni(), "ord_reset", { wallet: makeWallet() }),
    );

    await act(async () => {
      await result.current.charge(INPUT);
    });
    act(() => {
      result.current.reset();
    });
    await waitFor(() => expect(result.current.status).toBe("IDLE"));
    expect(result.current.result).toBeUndefined();
  });
});
