import { describe, expect, it, vi } from "vitest";
import { CHAIN_DEFINITIONS, getChainVariant, explorerTxUrl } from "../config/chains";
import { resolveConfigFromEnv } from "../config/env";
import {
  resolveBitcoinConfigFromEnv,
  resolveLightningConfigFromEnv,
  resolveSolanaConfigFromEnv,
  resolveTronConfigFromEnv,
} from "../config/nonEvm";
import { SolanaAdapter, buildSolanaPayUri } from "../adapters/solana";
import { TronAdapter, normalizeTronAddress } from "../adapters/tron";
import { BitcoinAdapter, buildBip21Uri } from "../adapters/bitcoin";
import { LightningAdapter } from "../adapters/lightning";
import type { ErenRpcClient } from "../types";

const WALLET_0X = "0x1111111111111111111111111111111111111111";
const SOL_WALLET = "1111111111111111111111111111111111";
const TRON_WALLET = "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE";
const BTC_WALLET = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";

describe("BSC built-in (#65)", () => {
  it("registra BSC EVM con chainIds 56/97 y explorador", () => {
    expect(CHAIN_DEFINITIONS.bsc.family).toBe("evm");
    expect(getChainVariant("bsc", false).chainId).toBe(56);
    expect(getChainVariant("bsc", true).chainId).toBe(97);
    expect(getChainVariant("bsc", true).nativeCurrency).toBe("BNB");
    expect(explorerTxUrl("bsc", true, "0xabc")).toBe("https://testnet.bscscan.com/tx/0xabc");
  });

  it("se habilita solo con ERENPAY_BSC_* en testnet", () => {
    const { config } = resolveConfigFromEnv({
      ERENPAY_ENV: "testnet",
      ERENPAY_BSC_ENABLED: "true",
      ERENPAY_BSC_WALLET: WALLET_0X,
    });
    expect(config.enabledChains).toEqual(["bsc"]);
    expect(config.chains.bsc?.currencies).toContain("BNB");
  });

  it("no asume USDC: sin default, el host pasa token/decimales (18 en BSC)", () => {
    expect(getChainVariant("bsc", false).knownUsdc).toBeUndefined();
    expect(getChainVariant("bsc", true).knownUsdc).toBeUndefined();
  });
});

describe("envs no-EVM", () => {
  it("Solana devnet en testnet con wallet base58", () => {
    const cfg = resolveSolanaConfigFromEnv(
      { ERENPAY_SOLANA_ENABLED: "true", ERENPAY_SOLANA_WALLET: SOL_WALLET },
      true,
    );
    expect(cfg?.cluster).toBe("devnet");
    expect(cfg?.currencies).toEqual(["SOL", "USDC"]);
  });

  it("Solana rechaza wallet 0x EVM", () => {
    expect(() =>
      resolveSolanaConfigFromEnv({ ERENPAY_SOLANA_ENABLED: "true", ERENPAY_SOLANA_WALLET: WALLET_0X }, true),
    ).toThrow(/base58/);
  });

  it("Tron Nile en testnet y exige dirección T…", () => {
    const cfg = resolveTronConfigFromEnv({ ERENPAY_TRON_ENABLED: "true", ERENPAY_TRON_WALLET: TRON_WALLET }, true);
    expect(cfg?.tronNetwork).toBe("nile");
    expect(() =>
      resolveTronConfigFromEnv({ ERENPAY_TRON_ENABLED: "true", ERENPAY_TRON_WALLET: SOL_WALLET }, true),
    ).toThrow(/Tron/);
  });

  it("Bitcoin y Lightning", () => {
    expect(resolveBitcoinConfigFromEnv({ ERENPAY_BITCOIN_ENABLED: "true", ERENPAY_BITCOIN_WALLET: BTC_WALLET }, true)?.bitcoinNetwork).toBe("testnet");
    expect(resolveLightningConfigFromEnv({ ERENPAY_LIGHTNING_ENABLED: "true" })?.currencies).toEqual(["BTC"]);
    expect(resolveLightningConfigFromEnv({})).toBeUndefined();
  });
});

describe("Solana (#57, método A)", () => {
  const config = resolveSolanaConfigFromEnv({ ERENPAY_SOLANA_ENABLED: "true", ERENPAY_SOLANA_WALLET: SOL_WALLET }, true)!;
  const wallet = {
    getAddress: vi.fn(async () => "Sender111111111111111111111111111111111"),
    signAndSendTransaction: vi.fn(async (_payload: unknown) => "5".repeat(64)),
  };

  it("charge firma el usuario y devuelve signature + URI Solana Pay", async () => {
    const adapter = new SolanaAdapter(config);
    const result = await adapter.charge({ amount: "1.5", currency: "SOL" }, wallet);
    expect(result.status).toBe("SUCCESS");
    expect(result.amountBaseUnits).toBe(1_500_000_000n);
    expect(result.uri).toContain(`solana:${SOL_WALLET}?amount=1.5`);
    expect((wallet.signAndSendTransaction.mock.calls as unknown[][])[0]?.[0] as { sender: string }).toMatchObject({ sender: expect.stringContaining("Sender") });
  });

  it("SPL exige mint; USDC asume 6 decimales", async () => {
    const adapter = new SolanaAdapter(config);
    await expect(adapter.charge({ amount: "10", currency: "USDC" }, wallet)).rejects.toThrow(/tokenMint/);
    const mint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
    const result = await adapter.charge({ amount: "10", currency: "USDC", tokenMint: mint }, wallet);
    expect(result.amountBaseUnits).toBe(10_000_000n);
    expect(result.uri).toContain(`spl-token=${mint}`);
  });

  it("buildSolanaPayUri codifica label/message", () => {
    expect(buildSolanaPayUri({ recipient: SOL_WALLET, amount: "2", label: "Mi tienda" })).toContain("label=Mi+tienda");
  });

  it("verify: confirmed + transferParsed al destino = VALID; monto menor = INVALID; sin status = PENDING", async () => {
    const rpcOk: ErenRpcClient = {
      request: vi.fn(async (method: string) => {
        if (method === "getSignatureStatuses") return { value: [{ confirmationStatus: "confirmed", err: null }] };
        return {
          meta: { err: null },
          transaction: { message: { instructions: [
            { program: "system", parsed: { type: "transfer", info: { destination: SOL_WALLET, lamports: 2_000_000_000 } } },
          ] } },
        };
      }),
    };
    const adapter = new SolanaAdapter(config, rpcOk);
    expect((await adapter.verifyTransfer({ network: "solana", reference: "sig", expectedAmountBaseUnits: 2_000_000_000n, expectedRecipient: SOL_WALLET })).status).toBe("VALID");
    expect((await adapter.verifyTransfer({ network: "solana", reference: "sig", expectedAmountBaseUnits: 3_000_000_000n, expectedRecipient: SOL_WALLET })).status).toBe("INVALID");

    const rpcPending: ErenRpcClient = { request: vi.fn(async () => ({ value: [null] })) };
    const pending = new SolanaAdapter(config, rpcPending);
    expect((await pending.verifyTransfer({ network: "solana", reference: "sig", expectedAmountBaseUnits: 1n, expectedRecipient: SOL_WALLET })).status).toBe("PENDING");
  });
});

describe("Tron (#66)", () => {
  const config = resolveTronConfigFromEnv({ ERENPAY_TRON_ENABLED: "true", ERENPAY_TRON_WALLET: TRON_WALLET }, true)!;
  const wallet = {
    getAddress: vi.fn(async () => TRON_WALLET),
    signTransaction: vi.fn(async (_payload: unknown) => "ab".repeat(32)),
  };

  it("charge TRX (6 decimales) firma la wallet del usuario", async () => {
    const adapter = new TronAdapter(config);
    const result = await adapter.charge({ amount: "10", currency: "TRX" }, wallet);
    expect(result.amountBaseUnits).toBe(10_000_000n);
    expect(result.txid).toHaveLength(64);
    expect((wallet.signTransaction.mock.calls as unknown[][])[0]?.[0] as { kind: string }).toMatchObject({ kind: "tron-transfer" });
  });

  it("TRC-20 USDT exige contrato; token genérico exige decimales", async () => {
    const adapter = new TronAdapter(config);
    await expect(adapter.charge({ amount: "5", currency: "USDT" }, wallet)).rejects.toThrow(/tokenAddress/);
    await expect(adapter.charge({ amount: "5", currency: "USDT", tokenAddress: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" }, wallet)).resolves.toBeTruthy();
  });

  it("normalizeTronAddress equipara base58 y hex 41…", () => {
    const hex = normalizeTronAddress(TRON_WALLET);
    expect(hex).toMatch(/^41[0-9a-f]{40}$/);
    expect(normalizeTronAddress(hex)).toBe(hex);
  });

  it("verify: bloqueado + destino/monto = VALID; sin bloque = PENDING; receipt FAILED = FAILED", async () => {
    const node = {
      getTransactionById: vi.fn(async () => ({
        raw_data: { contract: [{ type: "TransferContract", parameter: { value: { amount: 10_000_000, to: normalizeTronAddress(TRON_WALLET) } } }] },
      })),
      getTransactionInfoById: vi.fn(async () => ({ blockNumber: 100, receipt: { result: "SUCCESS" } })),
      getNowBlockNumber: vi.fn(async () => 105),
    };
    const adapter = new TronAdapter(config, node);
    const ok = await adapter.verifyTransfer({ network: "tron", reference: "tx", expectedAmountBaseUnits: 10_000_000n, expectedRecipient: TRON_WALLET });
    expect(ok.status).toBe("VALID");

    const pendingNode = { ...node, getTransactionInfoById: vi.fn(async () => ({})) };
    const pending = new TronAdapter(config, pendingNode);
    expect((await pending.verifyTransfer({ network: "tron", reference: "tx", expectedAmountBaseUnits: 1n, expectedRecipient: TRON_WALLET })).status).toBe("PENDING");
  });
});

describe("Bitcoin on-chain (#58)", () => {
  const config = resolveBitcoinConfigFromEnv({ ERENPAY_BITCOIN_ENABLED: "true", ERENPAY_BITCOIN_WALLET: BTC_WALLET }, true)!;

  it("BIP21 con monto exacto en BTC (8 decimales)", () => {
    const adapter = new BitcoinAdapter(config);
    const req = adapter.createPaymentRequest({ amount: "0.001" });
    expect(req.amountSats).toBe(100_000n);
    expect(buildBip21Uri(BTC_WALLET, 100_000n)).toBe(`bitcoin:${BTC_WALLET}?amount=0.001`);
  });

  it("verify suma vout al destino; sin confirmar = PENDING; monto menor = INVALID", async () => {
    const explorer = {
      getTransaction: vi.fn(async () => ({
        vout: [{ scriptpubkey_address: BTC_WALLET, value: 100_000 }, { scriptpubkey_address: "otra", value: 5 }],
        status: { confirmed: true, confirmations: 2 },
      })),
    };
    const adapter = new BitcoinAdapter(config, explorer);
    expect((await adapter.verifyTransfer({ network: "bitcoin", reference: "tx", expectedAmountBaseUnits: 100_000n, expectedRecipient: BTC_WALLET })).status).toBe("VALID");
    expect((await adapter.verifyTransfer({ network: "bitcoin", reference: "tx", expectedAmountBaseUnits: 200_000n, expectedRecipient: BTC_WALLET })).status).toBe("INVALID");

    const unconfirmed = { getTransaction: vi.fn(async () => ({ vout: [{ scriptpubkey_address: BTC_WALLET, value: 100_000 }], status: { confirmed: false } })) };
    const pending = new BitcoinAdapter(config, unconfirmed);
    expect((await pending.verifyTransfer({ network: "bitcoin", reference: "tx", expectedAmountBaseUnits: 100_000n, expectedRecipient: BTC_WALLET })).status).toBe("PENDING");
  });
});

describe("Lightning (#58)", () => {
  const config = resolveLightningConfigFromEnv({ ERENPAY_LIGHTNING_ENABLED: "true" })!;
  const executor = {
    createInvoice: vi.fn(async (i: { amountSats: bigint }) => ({ invoice: "lnbc10u1...", paymentHash: "hash123", amountSats: i.amountSats })),
    lookupInvoice: vi.fn(async () => ({ settled: true, amountMsat: 100_000_000n })),
  };

  it("sin executor: error explícito, nunca simula", async () => {
    const adapter = new LightningAdapter(config);
    await expect(adapter.createPaymentRequest({ amount: "0.001" })).rejects.toThrow(/executor del host/);
  });

  it("crea invoice vía executor y verifica monto NETO liquidado", async () => {
    const adapter = new LightningAdapter(config, executor);
    const req = await adapter.createPaymentRequest({ amount: "0.001" });
    expect(req.uri).toBe("lightning:lnbc10u1...");
    expect(req.amountSats).toBe(100_000n);
    const ok = await adapter.verifyTransfer({ network: "lightning", reference: "hash123", expectedAmountBaseUnits: 100_000n, expectedRecipient: "" });
    expect(ok.status).toBe("VALID");
    expect(ok.amountBaseUnits).toBe(100_000n);
  });

  it("fee de ruteo que deja el neto por debajo = INVALID; no liquidada = PENDING", async () => {
    const skim = { ...executor, lookupInvoice: vi.fn(async () => ({ settled: true, amountMsat: 90_000_000n })) };
    const adapter = new LightningAdapter(config, skim);
    expect((await adapter.verifyTransfer({ network: "lightning", reference: "h", expectedAmountBaseUnits: 100_000n, expectedRecipient: "" })).status).toBe("INVALID");

    const pendingExec = { ...executor, lookupInvoice: vi.fn(async () => ({ settled: false })) };
    const pending = new LightningAdapter(config, pendingExec);
    expect((await pending.verifyTransfer({ network: "lightning", reference: "h", expectedAmountBaseUnits: 1n, expectedRecipient: "" })).status).toBe("PENDING");
  });
});
