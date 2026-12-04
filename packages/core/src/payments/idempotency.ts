import type {
  ReferenceClaim,
  ReferenceMeta,
  ReferenceRecord,
  ReferenceStore,
} from "../types";

export const DEFAULT_REFERENCE_TTL_MS = 24 * 60 * 60 * 1_000;

export interface InMemoryReferenceStoreOptions {
  /** Tiempo de vida de cada registro. Por defecto, 24 horas. */
  readonly ttlMs?: number;
  /** Reloj inyectable para tests. */
  readonly now?: () => number;
}

/** Compara la metadata que identifica un cobro (monto, red y token). */
export function sameReferenceMeta(a: ReferenceMeta, b: ReferenceMeta): boolean {
  return (
    a.amount === b.amount &&
    a.currency === b.currency &&
    a.chainId === b.chainId &&
    a.network === b.network &&
    (a.token ?? undefined) === (b.token ?? undefined)
  );
}

/**
 * Implementación de referencia de `ReferenceStore` para un solo proceso.
 * `claim()` es atómico dentro del event loop: una sola llamada crea el registro
 * y el resto recibe `claimed: false` con el estado previo.
 *
 * En producción el host debe reemplazarlo por una base de datos con restricción
 * única o Redis `SET NX`; el contrato es el mismo.
 */
export class InMemoryReferenceStore implements ReferenceStore {
  private readonly records = new Map<string, ReferenceRecord>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(options: InMemoryReferenceStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_REFERENCE_TTL_MS;
    this.now = options.now ?? Date.now;
  }

  async claim(referenceId: string, meta: ReferenceMeta): Promise<ReferenceClaim> {
    const now = this.now();
    this.prune(now);

    const existing = this.records.get(referenceId);
    if (existing !== undefined) {
      return { claimed: false, record: existing };
    }

    const record: ReferenceRecord = {
      referenceId,
      status: "PROCESSING",
      ...meta,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + this.ttlMs,
    };
    this.records.set(referenceId, record);
    return { claimed: true, record };
  }

  async complete(referenceId: string, hash: `0x${string}`): Promise<ReferenceRecord> {
    const record = this.require(referenceId);
    const updated: ReferenceRecord = {
      ...record,
      status: "COMPLETED",
      hash,
      updatedAt: this.now(),
      expiresAt: this.now() + this.ttlMs,
    };
    delete (updated as { failure?: string }).failure;
    this.records.set(referenceId, updated);
    return updated;
  }

  async fail(referenceId: string, reason: string): Promise<ReferenceRecord> {
    const record = this.require(referenceId);
    const updated: ReferenceRecord = {
      ...record,
      status: "FAILED",
      failure: reason,
      updatedAt: this.now(),
      expiresAt: this.now() + this.ttlMs,
    };
    this.records.set(referenceId, updated);
    return updated;
  }

  async get(referenceId: string): Promise<ReferenceRecord | undefined> {
    const record = this.records.get(referenceId);
    if (record === undefined) {
      return undefined;
    }
    if (record.expiresAt <= this.now()) {
      this.records.delete(referenceId);
      return undefined;
    }
    return record;
  }

  /** Elimina registros expirados para acotar la memoria. */
  private prune(now: number): void {
    for (const [referenceId, record] of this.records) {
      if (record.expiresAt <= now) {
        this.records.delete(referenceId);
      }
    }
  }

  private require(referenceId: string): ReferenceRecord {
    const record = this.records.get(referenceId);
    if (record === undefined) {
      throw new Error(`No existe el registro de idempotencia "${referenceId}".`);
    }
    return record;
  }
}
