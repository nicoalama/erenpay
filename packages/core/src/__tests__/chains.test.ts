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
  it("expone explorador por red en testnet", () => {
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

  it("devuelve USDC por defecto solo donde existe en testnet", () => {
    expect(getKnownUsdc("ethereum", true)).toEqual({
      address: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      decimals: 6,
    });
    expect(getKnownUsdc("base", true)?.address).toBe(
      "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    );
    // Fase testnet: prod sin defaults. Polygon Amoy requiere token explícito.
    expect(getKnownUsdc("ethereum", false)).toBeUndefined();
    expect(getKnownUsdc("base", false)).toBeUndefined();
    expect(getKnownUsdc("polygon", false)).toBeUndefined();
    expect(getKnownUsdc("polygon", true)).toBeUndefined();
  });

  it("declara la familia evm en las tres redes del registro", () => {
    expect(CHAIN_DEFINITIONS.ethereum.family).toBe("evm");
    expect(CHAIN_DEFINITIONS.base.family).toBe("evm");
    expect(CHAIN_DEFINITIONS.polygon.family).toBe("evm");
  });

  it("resuelve la variante testnet según el entorno", () => {
    expect(getChainVariant("base", true).chainId).toBe(84532);
    expect(CHAIN_DEFINITIONS.polygon.testnet.chainId).toBe(80002);
  });

  it("define confirmaciones por defecto en testnet", () => {
    expect(getChainVariant("ethereum", true).defaultConfirmations).toBe(1);
    expect(getChainVariant("base", true).defaultConfirmations).toBe(1);
    expect(getChainVariant("polygon", true).defaultConfirmations).toBe(1);
  });
});
