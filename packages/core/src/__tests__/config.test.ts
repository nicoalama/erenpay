import { describe, expect, it, beforeEach } from "vitest";
import {
  getConfig,
  getConfigWarnings,
  resetConfigCache,
  resolveConfigFromEnv,
} from "../config/env";
import { ConfigInvalidError, ConfigNotFoundError } from "../config/errors";

const WALLET = "0x1111111111111111111111111111111111111111";
const OTHER_WALLET = "0x2222222222222222222222222222222222222222";

function baseEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    ZENIPAY_ENV: "testnet",
    ZENIPAY_BASE_ENABLED: "true",
    ZENIPAY_BASE_WALLET: WALLET,
    ...overrides,
  };
}

beforeEach(() => {
  resetConfigCache();
});

describe("resolveConfigFromEnv: entorno", () => {
  it("resuelve testnet con las redes de testnet", () => {
    const { config, warnings } = resolveConfigFromEnv(baseEnv());

    expect(config.environment).toBe("testnet");
    expect(config.isTestnet).toBe(true);
    expect(config.enabledChains).toEqual(["base"]);
    expect(config.defaultChain).toBe("base");

    const base = config.chains.base;
    expect(base).toBeDefined();
    expect(base?.name).toBe("Base Sepolia");
    expect(base?.chainId).toBe(84532);
    expect(base?.wallet).toBe(WALLET);
    expect(base?.rpcUrl).toBe("https://sepolia.base.org");
    expect(base?.currencies).toEqual(["USDC", "ETH"]);

    expect(warnings.map((warning) => warning.code)).toEqual([
      "RPC_FALLBACK",
      "CURRENCIES_FALLBACK",
    ]);
  });

  it("resuelve prod con las redes mainnet", () => {
    const { config } = resolveConfigFromEnv(baseEnv({ ZENIPAY_ENV: "prod" }));

    expect(config.environment).toBe("prod");
    expect(config.isTestnet).toBe(false);

    const base = config.chains.base;
    expect(base?.name).toBe("Base");
    expect(base?.chainId).toBe(8453);
    expect(base?.rpcUrl).toBe("https://mainnet.base.org");
  });

  it("trata testnet como entorno de prueba", () => {
    const { config } = resolveConfigFromEnv(baseEnv({ ZENIPAY_ENV: "testnet" }));

    expect(config.environment).toBe("testnet");
    expect(config.isTestnet).toBe(true);
    expect(config.chains.base?.chainId).toBe(84532);
  });

  it("nunca usa mainnet cuando el entorno es dev", () => {
    const { config } = resolveConfigFromEnv(baseEnv({ ZENIPAY_ENV: "testnet" }));
    expect(config.chains.base?.chainId).not.toBe(8453);
  });

  it("acepta mayúsculas en ZENIPAY_ENV", () => {
    const { config } = resolveConfigFromEnv(baseEnv({ ZENIPAY_ENV: " PROD " }));
    expect(config.environment).toBe("prod");
  });
});

describe("resolveConfigFromEnv: variables obligatorias", () => {
  it("falla si falta ZENIPAY_ENV", () => {
    expect(() => resolveConfigFromEnv({ ZENIPAY_BASE_ENABLED: "true", ZENIPAY_BASE_WALLET: WALLET }))
      .toThrowError(ConfigNotFoundError);

    try {
      resolveConfigFromEnv({ ZENIPAY_BASE_ENABLED: "true", ZENIPAY_BASE_WALLET: WALLET });
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigNotFoundError);
      expect((error as ConfigNotFoundError).code).toBe("CONFIG_MISSING");
      expect((error as ConfigNotFoundError).variable).toBe("ZENIPAY_ENV");
    }
  });

  it("falla si ZENIPAY_ENV es inválido", () => {
    try {
      resolveConfigFromEnv(baseEnv({ ZENIPAY_ENV: "staging" }));
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigInvalidError);
      expect((error as ConfigInvalidError).variable).toBe("ZENIPAY_ENV");
    }
  });

  it("falla si no hay ninguna red habilitada", () => {
    try {
      resolveConfigFromEnv({ ZENIPAY_ENV: "testnet" });
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigNotFoundError);
      expect((error as ConfigNotFoundError).issues).toEqual([
        "ZENIPAY_ETHEREUM_ENABLED",
        "ZENIPAY_BASE_ENABLED",
        "ZENIPAY_POLYGON_ENABLED",
        "ZENIPAY_BSC_ENABLED",
      ]);
    }
  });

  it("falla si una red habilitada no tiene wallet", () => {
    try {
      resolveConfigFromEnv({ ZENIPAY_ENV: "testnet", ZENIPAY_BASE_ENABLED: "true" });
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigNotFoundError);
      expect((error as ConfigNotFoundError).variable).toBe("ZENIPAY_BASE_WALLET");
      expect((error as ConfigNotFoundError).message).toContain("ZENIPAY_BASE_WALLET");
    }
  });

  it("considera una wallet vacía como ausente", () => {
    expect(() =>
      resolveConfigFromEnv(baseEnv({ ZENIPAY_BASE_WALLET: "   " })),
    ).toThrowError(ConfigNotFoundError);
  });

  it("rechaza una wallet con formato inválido", () => {
    try {
      resolveConfigFromEnv(baseEnv({ ZENIPAY_BASE_WALLET: "0x1234" }));
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigInvalidError);
      expect((error as ConfigInvalidError).variable).toBe("ZENIPAY_BASE_WALLET");
    }
  });

  it("rechaza un valor inválido en _ENABLED", () => {
    try {
      resolveConfigFromEnv(baseEnv({ ZENIPAY_BASE_ENABLED: "yes" }));
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigInvalidError);
      expect((error as ConfigInvalidError).variable).toBe("ZENIPAY_BASE_ENABLED");
    }
  });
});

describe("resolveConfigFromEnv: valores opcionales", () => {
  it("respeta RPC y monedas personalizados sin advertencias", () => {
    const { config, warnings } = resolveConfigFromEnv(
      baseEnv({
        ZENIPAY_BASE_RPC_URL: "https://rpc.example.com",
        ZENIPAY_BASE_CURRENCIES: "USDC, DAI, USDC",
      }),
    );

    expect(warnings).toEqual([]);
    expect(config.chains.base?.rpcUrl).toBe("https://rpc.example.com");
    expect(config.chains.base?.currencies).toEqual(["USDC", "DAI"]);
  });

  it("rechaza un RPC inválido", () => {
    try {
      resolveConfigFromEnv(baseEnv({ ZENIPAY_BASE_RPC_URL: "no-es-una-url" }));
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigInvalidError);
      expect((error as ConfigInvalidError).variable).toBe("ZENIPAY_BASE_RPC_URL");
    }
  });

  it("usa la primera red habilitada como default", () => {
    const { config } = resolveConfigFromEnv(
      baseEnv({
        ZENIPAY_ETHEREUM_ENABLED: "true",
        ZENIPAY_ETHEREUM_WALLET: OTHER_WALLET,
      }),
    );

    expect(config.enabledChains).toEqual(["ethereum", "base"]);
    expect(config.defaultChain).toBe("ethereum");
  });

  it("respeta ZENIPAY_DEFAULT_CHAIN si está habilitada", () => {
    const { config } = resolveConfigFromEnv(
      baseEnv({
        ZENIPAY_ETHEREUM_ENABLED: "true",
        ZENIPAY_ETHEREUM_WALLET: OTHER_WALLET,
        ZENIPAY_DEFAULT_CHAIN: "base",
      }),
    );

    expect(config.defaultChain).toBe("base");
  });

  it("rechaza un default que no está habilitado", () => {
    try {
      resolveConfigFromEnv(baseEnv({ ZENIPAY_DEFAULT_CHAIN: "polygon" }));
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigInvalidError);
      expect((error as ConfigInvalidError).variable).toBe("ZENIPAY_DEFAULT_CHAIN");
    }
  });
});

describe("resolveConfigFromEnv: inmutabilidad", () => {
  it("devuelve objetos congelados", () => {
    const { config } = resolveConfigFromEnv(baseEnv());

    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.chains)).toBe(true);
    expect(Object.isFrozen(config.chains.base)).toBe(true);
    expect(Object.isFrozen(config.chains.base?.currencies)).toBe(true);
    expect(Object.isFrozen(config.enabledChains)).toBe(true);
  });
});

describe("getConfig: caché y advertencias", () => {
  it("cachea la configuración hasta resetConfigCache()", () => {
    const first = getConfig({
      env: baseEnv({ ZENIPAY_ENV: "testnet" }),
      force: true,
    });
    expect(first.environment).toBe("testnet");

    const cached = getConfig({ env: baseEnv({ ZENIPAY_ENV: "prod" }) });
    expect(cached).toBe(first);
    expect(cached.environment).toBe("testnet");

    resetConfigCache();

    const reread = getConfig({ env: baseEnv({ ZENIPAY_ENV: "prod" }) });
    expect(reread.environment).toBe("prod");
  });

  it("expone las advertencias de la última resolución", () => {
    getConfig({ env: baseEnv(), force: true });
    const warnings = getConfigWarnings();

    expect(warnings).toHaveLength(2);
    expect(warnings[0]?.variable).toBe("ZENIPAY_BASE_RPC_URL");
    expect(warnings[1]?.variable).toBe("ZENIPAY_BASE_CURRENCIES");
  });

  it("limpia las advertencias al resetear la caché", () => {
    getConfig({ env: baseEnv(), force: true });
    resetConfigCache();
    expect(getConfigWarnings()).toEqual([]);
  });
});
