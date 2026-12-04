import type {
  VerificationClaim,
  VerificationMeta,
  VerificationRecord,
  VerificationStore,
} from "../types";

export const DEFAULT_VERIFICATION_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

export interface InMemoryVerificationStoreOptions {
  /** Tiempo de vida de cada verificación. Por defecto, 30 días. */
  readonly ttlMs?: number;
  /** Reloj inyectable para tests. */
  readonly now?: () => number;
}

/** Compara la identidad completa de un pago verificado. */
export function sameVerificationMeta(a: VerificationMeta, b: VerificationMeta): boolean {
  return (
    a.transactionHash.toLowerCase() === b.transactionHash.toLowerCase() &&
    a.chainId === b.chainId &&
    a.network === b.network &&
    a.currency === b.currency &&
    a.amount === b.amount &&
    (a.token?.toLowerCase() ?? undefined) === (b.token?.toLowerCase() ?? undefined)
  );
}

/**
 * Idempotencia de verificaciones para un solo proceso. `claim()` es atómico
 * dentro del event loop y registra tanto el `referenceId` como el hash, de modo
 * que ni un pago ni una referencia puedan contarse dos veces.
 *
 * En producción el host debe usar una base de datos con restricciones únicas
 * sobre `referenceId` y `(chainId, transactionHash)`.
 */
export class InMemoryVerificationStore implements VerificationStore {
  private readonly records = new Map<string, VerificationRecord>();
  private readonly transactions = new Map<string, string>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(options: InMemoryVerificationStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_VERIFICATION_TTL_MS;
    this.now = options.now ?? Date.now;
  }

  async claim(referenceId: string, meta: VerificationMeta): Promise<VerificationClaim> {
    const now = this.now();
    this.prune(now);

    const existing = this.records.get(referenceId);
    if (existing !== undefined) {
      return {
        status: sameVerificationMeta(existing, meta) ? "ALREADY_CLAIMED" : "REFERENCE_USED",
        record: existing,
      };
    }

    const transactionKey = this.transactionKey(meta);
    const usedBy = this.transactions.get(transactionKey);
    if (usedBy !== undefined) {
      const record = this.records.get(usedBy);
      return {
        status: "TRANSACTION_USED",
        ...(record !== undefined ? { record } : {}),
      };
    }

    const record: VerificationRecord = {
      referenceId,
      status: "VALID",
      ...meta,
      transactionHash: meta.transactionHash.toLowerCase() as `0x${string}`,
      verifiedAt: now,
      expiresAt: now + this.ttlMs,
    };
    this.records.set(referenceId, record);
    this.transactions.set(transactionKey, referenceId);
    return { status: "CLAIMED", record };
  }

  async get(referenceId: string): Promise<VerificationRecord | undefined> {
    const record = this.records.get(referenceId);
    if (record === undefined) {
      return undefined;
    }
    if (record.expiresAt <= this.now()) {
      this.records.delete(referenceId);
      this.transactions.delete(this.transactionKey(record));
      return undefined;
    }
    return record;
  }

  private transactionKey(meta: Pick<VerificationMeta, "chainId" | "transactionHash">): string {
    return `${meta.chainId}:${meta.transactionHash.toLowerCase()}`;
  }

  private prune(now: number): void {
    for (const [referenceId, record] of this.records) {
      if (record.expiresAt <= now) {
        this.records.delete(referenceId);
        this.transactions.delete(this.transactionKey(record));
      }
    }
  }
}
