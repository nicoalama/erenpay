import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ZeniEnvironmentBadge } from "../ZeniEnvironmentBadge";

afterEach(cleanup);

describe("ZeniEnvironmentBadge", () => {
  it("marca dev como ambiente de prueba riesgoso", () => {
    const { container } = render(<ZeniEnvironmentBadge environment="dev" />);

    const badge = container.querySelector("[data-zeni-environment]");
    expect(badge?.getAttribute("data-zeni-environment")).toBe("dev");
    expect(badge?.getAttribute("data-zeni-risk")).toBe("true");
    expect(screen.getByText("DEV MODE · Transacciones de prueba")).toBeTruthy();
    expect(screen.getByText("⚠")).toBeTruthy();
  });

  it("marca testnet como ambiente de prueba", () => {
    const { container } = render(<ZeniEnvironmentBadge environment="testnet" />);

    const badge = container.querySelector("[data-zeni-environment]");
    expect(badge?.getAttribute("data-zeni-risk")).toBe("true");
    expect(screen.getByText("TESTNET · Transacciones de prueba")).toBeTruthy();
  });

  it("deja producción en un tono neutro y sin ícono de riesgo", () => {
    const { container } = render(<ZeniEnvironmentBadge environment="prod" />);

    const badge = container.querySelector("[data-zeni-environment]");
    expect(badge?.getAttribute("data-zeni-risk")).toBe("false");
    expect(screen.getByText("Producción")).toBeTruthy();
    expect(screen.queryByText("⚠")).toBeNull();
  });

  it("respeta isTestnet explícito y las etiquetas del host", () => {
    const { container } = render(
      <ZeniEnvironmentBadge
        environment="prod"
        isTestnet
        labels={{ prod: "Staging" }}
      />,
    );

    const badge = container.querySelector("[data-zeni-environment]");
    expect(badge?.getAttribute("data-zeni-risk")).toBe("true");
    expect(screen.getByText("Staging")).toBeTruthy();
  });

  it("coincide con el snapshot de dev", () => {
    const { container } = render(<ZeniEnvironmentBadge environment="dev" />);
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("coincide con el snapshot de producción", () => {
    const { container } = render(<ZeniEnvironmentBadge environment="prod" />);
    expect(container.innerHTML).toMatchSnapshot();
  });
});
