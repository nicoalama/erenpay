import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ErenEnvironmentBadge } from "../ErenEnvironmentBadge";

afterEach(cleanup);

describe("ErenEnvironmentBadge", () => {
  it("marca dev como ambiente de prueba riesgoso", () => {
    const { container } = render(<ErenEnvironmentBadge environment="dev" />);

    const badge = container.querySelector("[data-eren-environment]");
    expect(badge?.getAttribute("data-eren-environment")).toBe("dev");
    expect(badge?.getAttribute("data-eren-risk")).toBe("true");
    expect(screen.getByText("DEV MODE · Transacciones de prueba")).toBeTruthy();
    expect(screen.getByText("⚠")).toBeTruthy();
  });

  it("marca testnet como ambiente de prueba", () => {
    const { container } = render(<ErenEnvironmentBadge environment="testnet" />);

    const badge = container.querySelector("[data-eren-environment]");
    expect(badge?.getAttribute("data-eren-risk")).toBe("true");
    expect(screen.getByText("TESTNET · Transacciones de prueba")).toBeTruthy();
  });

  it("deja producción en un tono neutro y sin ícono de riesgo", () => {
    const { container } = render(<ErenEnvironmentBadge environment="prod" />);

    const badge = container.querySelector("[data-eren-environment]");
    expect(badge?.getAttribute("data-eren-risk")).toBe("false");
    expect(screen.getByText("Producción")).toBeTruthy();
    expect(screen.queryByText("⚠")).toBeNull();
  });

  it("respeta isTestnet explícito y las etiquetas del host", () => {
    const { container } = render(
      <ErenEnvironmentBadge
        environment="prod"
        isTestnet
        labels={{ prod: "Staging" }}
      />,
    );

    const badge = container.querySelector("[data-eren-environment]");
    expect(badge?.getAttribute("data-eren-risk")).toBe("true");
    expect(screen.getByText("Staging")).toBeTruthy();
  });

  it("coincide con el snapshot de dev", () => {
    const { container } = render(<ErenEnvironmentBadge environment="dev" />);
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("coincide con el snapshot de producción", () => {
    const { container } = render(<ErenEnvironmentBadge environment="prod" />);
    expect(container.innerHTML).toMatchSnapshot();
  });
});
