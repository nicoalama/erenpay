import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfigError, InvalidAmountError } from "@erenpay/core";
import type { PaymentRequestParams, ErenPay, ErenPaymentRequest } from "@erenpay/core";
import { useErenPaymentRequest } from "../useErenPaymentRequest";

const WALLET = "0x1111111111111111111111111111111111111111" as const;
const TOKEN = "0x2222222222222222222222222222222222222222" as const;

const REQUEST: ErenPaymentRequest = {
  uri: `ethereum:${WALLET}@84532?value=49000000000000000000`,
  network: "base",
  chainId: 84532,
  currency: "ETH",
  amount: "49",
  amountBaseUnits: 49_000_000_000_000_000_000n,
  recipient: WALLET,
};

function makeEren(
  generatePaymentRequest = vi.fn((_params: PaymentRequestParams) => REQUEST),
): ErenPay {
  return {
    environment: "dev",
    isTestnet: true,
    config: { chains: {} },
    safeMode: false,
    getConfig: vi.fn(),
    getChain: vi.fn(),
    checkPaymentReadiness: vi.fn(),
    suggestChainSwitch: vi.fn(),
    generatePaymentRequest,
    charge: vi.fn(),
  } as unknown as ErenPay;
}

const PARAMS: PaymentRequestParams = {
  amount: "49.00",
  currency: "ETH",
  network: "base",
};

afterEach(cleanup);

describe("useErenPaymentRequest", () => {
  it("genera el pedido listo para el QR", () => {
    const generate = vi.fn((_params: PaymentRequestParams) => REQUEST);
    const { result } = renderHook(() =>
      useErenPaymentRequest(makeEren(generate), PARAMS),
    );

    expect(result.current.status).toBe("READY");
    expect(result.current.configured).toBe(true);
    expect(result.current.request).toEqual(REQUEST);
    expect(generate).toHaveBeenCalledWith(PARAMS);
  });

  it("monta sin SDK y no rompe el render", () => {
    const { result } = renderHook(() => useErenPaymentRequest(null, PARAMS));

    expect(result.current.status).toBe("INITIALIZING");
    expect(result.current.configured).toBe(false);
    expect(result.current.request).toBeUndefined();
  });

  it("expone los errores tipados del core", () => {
    const failure = new InvalidAmountError("Monto inválido.");
    const generate = vi.fn(() => {
      throw failure;
    });
    const { result } = renderHook(() =>
      useErenPaymentRequest(makeEren(generate), PARAMS),
    );

    expect(result.current.status).toBe("ERROR");
    expect(result.current.error).toBe(failure);
  });

  it("envuelve errores inesperados en ConfigError", () => {
    const generate = vi.fn(() => {
      throw new Error("boom");
    });
    const { result } = renderHook(() =>
      useErenPaymentRequest(makeEren(generate), PARAMS),
    );

    expect(result.current.error).toBeInstanceOf(ConfigError);
    expect(result.current.error?.message).toBe("boom");
  });

  it("copia la URI al portapapeles", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const { result } = renderHook(() =>
      useErenPaymentRequest(makeEren(), PARAMS),
    );

    let copied = false;
    await act(async () => {
      copied = await result.current.copy();
    });

    expect(copied).toBe(true);
    expect(writeText).toHaveBeenCalledWith(REQUEST.uri);
  });

  it("devuelve false al copiar sin pedido o sin portapapeles", async () => {
    const { result } = renderHook(() => useErenPaymentRequest(null, PARAMS));
    await expect(result.current.copy()).resolves.toBe(false);

    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    const ready = renderHook(() => useErenPaymentRequest(makeEren(), PARAMS));
    await expect(ready.result.current.copy()).resolves.toBe(false);
  });

  it("regenera el pedido cuando cambia un parámetro", () => {
    const generate = vi.fn((_params: PaymentRequestParams) => REQUEST);
    const eren = makeEren(generate);
    const { rerender } = renderHook(
      ({ params }: { params: PaymentRequestParams }) =>
        useErenPaymentRequest(eren, params),
      { initialProps: { params: PARAMS } },
    );

    rerender({ params: { ...PARAMS, amount: "50" } });

    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1]?.[0]).toEqual({ ...PARAMS, amount: "50" });
  });

  it("genera el pedido ERC-20 con el token", () => {
    const generate = vi.fn((_params: PaymentRequestParams) => REQUEST);
    renderHook(() =>
      useErenPaymentRequest(makeEren(generate), {
        amount: "12.50",
        currency: "USDC",
        network: "base",
        token: { address: TOKEN, decimals: 6 },
      }),
    );

    expect(generate).toHaveBeenCalledWith({
      amount: "12.50",
      currency: "USDC",
      network: "base",
      token: { address: TOKEN, decimals: 6 },
    });
  });
});
