import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InvalidAmountError } from "@zenipay/core";
import type { PaymentRequestParams, ZeniPay, ZeniPaymentRequest } from "@zenipay/core";
import { ZeniQRHost } from "../ZeniQRHost";

const WALLET = "0x1111111111111111111111111111111111111111" as const;

const REQUEST: ZeniPaymentRequest = {
  uri: `ethereum:${WALLET}@84532?value=49000000000000000000`,
  network: "base",
  chainId: 84532,
  currency: "ETH",
  amount: "49",
  amountBaseUnits: 49_000_000_000_000_000_000n,
  recipient: WALLET,
};

function makeZeni(
  generatePaymentRequest = vi.fn((_params: PaymentRequestParams) => REQUEST),
): ZeniPay {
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
  } as unknown as ZeniPay;
}

const baseProps = {
  amount: "49.00",
  currency: "ETH",
  network: "base",
} as const;

afterEach(cleanup);

describe("ZeniQRHost", () => {
  it("renderiza el QR, el monto y la URI copiable", () => {
    const { container } = render(<ZeniQRHost {...baseProps} zeni={makeZeni()} />);

    const section = container.querySelector("[data-zeni-state]");
    expect(section?.getAttribute("data-zeni-state")).toBe("READY");
    expect(container.querySelector("[data-zeni-environment]")?.getAttribute("data-zeni-risk")).toBe(
      "true",
    );
    expect(container.querySelector("svg")).toBeTruthy();
    expect(screen.getByText(/Total: 49 ETH/)).toBeTruthy();
    expect(screen.getByText(REQUEST.uri)).toBeTruthy();
    expect(
      screen.getByText(/Escaneá el QR con tu wallet o copiá el código/),
    ).toBeTruthy();
  });

  it("copia la URI y avisa al host", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const onCopy = vi.fn();
    render(<ZeniQRHost {...baseProps} zeni={makeZeni()} onCopy={onCopy} />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));

    await waitFor(() => expect(screen.getByText("Copiado")).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith(REQUEST.uri);
    expect(onCopy).toHaveBeenCalledWith(REQUEST.uri);
  });

  it("avisa si el navegador bloquea el portapapeles", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn(async () => Promise.reject(new Error("blocked"))) },
      configurable: true,
    });
    render(<ZeniQRHost {...baseProps} zeni={makeZeni()} />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));

    await waitFor(() =>
      expect(screen.getByText(/No se pudo copiar/)).toBeTruthy(),
    );
  });

  it("monta sin SDK sin lanzar errores", () => {
    render(<ZeniQRHost {...baseProps} zeni={null} />);

    expect(screen.getByText("Generando el código de pago…")).toBeTruthy();
  });

  it("muestra el error tipado si el pedido es inválido", () => {
    const generate = vi.fn(() => {
      throw new InvalidAmountError("Monto inválido: \"0\".");
    });
    render(<ZeniQRHost {...baseProps} zeni={makeZeni(generate)} />);

    expect(screen.getByRole("alert").textContent).toContain("Monto inválido");
    expect(screen.getByText(/ZENI-007_INVALID_AMOUNT/)).toBeTruthy();
  });
});
