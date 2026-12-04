import type { ZeniWallet } from "zenipay";
import { UserRejectionError } from "zenipay";

export const MOCK_HASH = `0x${"a".repeat(64)}` as const;
export const MOCK_BALANCE = 100_000_000_000_000_000_000n; // 100 ETH

export interface MockWalletOptions {
  readonly chainId: number;
  readonly balance?: bigint;
  readonly hash?: `0x${string}`;
  readonly reject?: boolean;
  readonly delayMs?: number;
}

/**
 * Wallet simulada para el playground. No firma ni envía nada a la cadena:
 * devuelve un hash fijo y, si se pide, simula un rechazo del usuario.
 */
export function createMockWallet(options: MockWalletOptions): ZeniWallet {
  const balance = options.balance ?? MOCK_BALANCE;
  const hash = options.hash ?? MOCK_HASH;

  return {
    async getChainId() {
      return options.chainId;
    },
    async getBalance() {
      return balance;
    },
    async getTokenBalance() {
      return balance;
    },
    async sendTransaction() {
      if (options.delayMs !== undefined && options.delayMs > 0) {
        await new Promise((resolve) => {
          setTimeout(resolve, options.delayMs);
        });
      }
      if (options.reject === true) {
        throw new UserRejectionError();
      }
      return hash;
    },
  };
}
