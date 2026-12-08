import { describe, expect, it } from "vitest";
import {
  CHAIN_DEFINITIONS,
  explorerAddressUrl,
  explorerTxUrl,
  getChainVariant,
  getKnownUsdc,
} from "../config/chains";

const HASH = `0x${"a".repeat(64)}`;
const ADDRESS = "0x1111111111111111111111111111111111111111";

describe("registro de redes (multichain EVM)", () => {
  it("expone explorador por red y entorno", () => {
    expect(explorerTxUrl("ethereum", false, HASH)).toBe(`https://etherscan.io/tx/${HASH}`);
    expect(explorerTxUrl("ethereum", true, HASH)).toBe(
      `https://sepolia.etherscan.io/tx/${HASH}`,
    );
    expect(explorerTxUrl("base", true, HASH)).toBe(
      `https://sepolia.basescan.org/tx/${HASH}`,
    );
    expect(explorerAddressUrl("polygon", true, ADDRESS)).toBe(
      `https://amoy.polygonscan.com/address/${ADDRESS}`,
    );
  });

  it("devuelve USDC verificado solo donde existe", () => {
    expect(getKnownUsdc("ethereum", true)).toEqual({
      address: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      decimals: 6,
    });
    expect(getKnownUsdc("base", false)?.address).toBe(
      "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    );
    expect(getKnownUsdc("base", true)?.address).toBe(
      "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    );
    // Polygon mainnet: default asentado por decisión del dueño (verificación
    // on-chain pendiente). Amoy sigue sin default: token explícito obligatorio.
    expect(getKnownUsdc("polygon", false)?.address).toBe(
      "0x3c499c542cEF5E3811e1192ce708dCC503016b4b",
    );
    expect(getKnownUsdc("polygon", true)).toBeUndefined();
  });

  it("resuelve la variante según el entorno", () => {
    expect(getChainVariant("base", true).chainId).toBe(84532);
    expect(getChainVariant("base", false).chainId).toBe(8453);
    expect(CHAIN_DEFINITIONS.polygon.testnet.chainId).toBe(80002);
  });

  it("define confirmaciones por defecto por red", () => {
    expect(getChainVariant("ethereum", false).defaultConfirmations).toBe(2);
    expect(getChainVariant("ethereum", true).defaultConfirmations).toBe(1);
    expect(getChainVariant("base", false).defaultConfirmations).toBe(1);
    // Polygon PoS tiene reorgs frecuentes: default más conservador.
    expect(getChainVariant("polygon", false).defaultConfirmations).toBe(3);
    expect(getChainVariant("polygon", true).defaultConfirmations).toBe(1);
  });
});
