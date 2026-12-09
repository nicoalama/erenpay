import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InvalidAmountError } from "@erenpay/core";
import type { PaymentRequestParams, ErenPay, ErenPaymentRequest } from "@erenpay/core";
import { ErenQRHost } from "../ErenQRHost";

const WALLET = "0x1111111111111111111111111111111111111111" as const;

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

const baseProps = {
  amount: "49.00",
  currency: "ETH",
  network: "base",
} as const;

afterEach(cleanup);

describe("ErenQRHost", () => {
  it("renderiza el QR, el monto y la URI copiable", () => {
    const { container } = render(<ErenQRHost {...baseProps} eren={makeEren()} />);

    const section = container.querySelector("[data-eren-state]");
    expect(section?.getAttribute("data-eren-state")).toBe("READY");
    expect(container.querySelector("[data-eren-environment]")?.getAttribute("data-eren-risk")).toBe(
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
    render(<ErenQRHost {...baseProps} eren={makeEren()} onCopy={onCopy} />);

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
    render(<ErenQRHost {...baseProps} eren={makeEren()} />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));

    await waitFor(() =>
      expect(screen.getByText(/No se pudo copiar/)).toBeTruthy(),
    );
  });

  it("monta sin SDK sin lanzar errores", () => {
    render(<ErenQRHost {...baseProps} eren={null} />);

    expect(screen.getByText("Generando el código de pago…")).toBeTruthy();
  });

  it("muestra el error tipado si el pedido es inválido", () => {
    const generate = vi.fn(() => {
      throw new InvalidAmountError("Monto inválido: \"0\".");
    });
    render(<ErenQRHost {...baseProps} eren={makeEren(generate)} />);

    expect(screen.getByRole("alert").textContent).toContain("Monto inválido");
    expect(screen.getByText(/EREN-007_INVALID_AMOUNT/)).toBeTruthy();
  });
});
