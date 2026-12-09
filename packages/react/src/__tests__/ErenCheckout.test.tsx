import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserRejectionError } from "@erenpay/core";
import type { ChargeParams, ChargeResult, ErenPay, ErenWallet } from "@erenpay/core";
import { ErenCheckout } from "../ErenCheckout";

const HASH = `0x${"d".repeat(64)}` as const;
const TOKEN = "0x2222222222222222222222222222222222222222" as const;
const RESULT: ChargeResult = {
  status: "SUCCESS",
  referenceId: "ord_checkout",
  hash: HASH,
  chainId: 84532,
  currency: "USDC",
  amount: "12.5",
};

function makeWallet(): ErenWallet {
  return {
    getChainId: vi.fn(async () => 84532),
    sendTransaction: vi.fn(async () => HASH),
  };
}

function makeEren(charge = vi.fn(async () => RESULT)): ErenPay {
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
  } as unknown as ErenPay;
}

const baseProps = {
  referenceId: "ord_checkout",
  amount: "12.50",
  currency: "USDC",
  network: "base",
  token: { address: TOKEN, decimals: 6 },
} as const;

describe("ErenCheckout", () => {
  it("pide conectar la wallet y bloquea el cobro", () => {
    render(<ErenCheckout {...baseProps} eren={makeEren()} />);

    expect(screen.getByText("Conectá tu wallet para pagar.")).toBeTruthy();
    const button = screen.getByRole("button", { name: "Pagar" });
    expect(button).toHaveProperty("disabled", true);
  });

  it("monta sin SDK sin lanzar errores", () => {
    render(<ErenCheckout {...baseProps} eren={null} />);

    expect(screen.getByText("Inicializando ErenPay…")).toBeTruthy();
  });

  it("muestra el badge de ambiente antes del título", () => {
    const { container } = render(<ErenCheckout {...baseProps} eren={makeEren()} />);

    const badge = container.querySelector("[data-eren-environment]");
    expect(badge?.getAttribute("data-eren-environment")).toBe("dev");
    expect(badge?.getAttribute("data-eren-risk")).toBe("true");
    expect(badge?.nextElementSibling?.tagName).toBe("H2");
  });

  it("no muestra badge sin SDK", () => {
    const { container } = render(<ErenCheckout {...baseProps} eren={null} />);
    expect(container.querySelector("[data-eren-environment]")).toBeNull();
  });

  it("cobra, muestra el éxito y avisa al host", async () => {
    const charge = vi.fn(async (params: ChargeParams) => {
      expect(params).toEqual({ ...baseProps, token: { address: TOKEN, decimals: 6 } });
      return RESULT;
    });
    const onSuccess = vi.fn();
    const { container } = render(
      <ErenCheckout
        {...baseProps}
        eren={makeEren(charge)}
        wallet={makeWallet()}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pagar 12.50 USDC" }));

    await waitFor(() => expect(screen.getByText("Pago exitoso")).toBeTruthy());
    expect(screen.getByText(HASH)).toBeTruthy();
    expect(onSuccess).toHaveBeenCalledWith(RESULT);
    expect(container.querySelector("section")?.getAttribute("data-eren-state")).toBe("SUCCESS");
  });

  it("muestra el código y mensaje del error tipado", async () => {
    const failure = new UserRejectionError();
    const charge = vi.fn(async () => {
      throw failure;
    });
    const onError = vi.fn();
    render(
      <ErenCheckout
        {...baseProps}
        eren={makeEren(charge)}
        wallet={makeWallet()}
        onError={onError}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pagar 12.50 USDC" }));

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByText("EREN-002_USER_REJECTED")).toBeTruthy();
    expect(screen.getByText(failure.message)).toBeTruthy();
    expect(onError).toHaveBeenCalledWith(failure);
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});
