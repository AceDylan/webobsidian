/**
 * Remembered idempotency keys (in memory, bounded, expiring) for the Agent API's
 * append: a retried or doubled request carrying the same `Idempotency-Key` must not
 * append twice. Process-local on purpose — no database; a restart forgets the keys,
 * which only matters for a retry that straddles the restart.
 */

/** Keys clients may send: 8–64 of A–Z a–z 0–9 _ -. Anything else counts as no key. */
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function cleanIdempotencyKey(value: unknown): string | null {
  return typeof value === 'string' && IDEMPOTENCY_KEY_RE.test(value) ? value : null;
}

export class IdempotencyCache {
  // Insertion order = age order (a re-remembered key moves to the end).
  private seen = new Map<string, number>();

  constructor(
    private readonly max = 2000,
    private readonly ttlMs = 60 * 60 * 1000,
    private readonly now: () => number = Date.now,
  ) {}

  has(key: string): boolean {
    const expires = this.seen.get(key);
    if (expires === undefined) return false;
    if (expires <= this.now()) {
      this.seen.delete(key);
      return false;
    }
    return true;
  }

  remember(key: string): void {
    this.seen.delete(key);
    this.seen.set(key, this.now() + this.ttlMs);
    this.prune();
  }

  get size(): number {
    return this.seen.size;
  }

  private prune(): void {
    const now = this.now();
    for (const [key, expires] of this.seen) {
      if (this.seen.size <= this.max && expires > now) break;
      this.seen.delete(key); // oldest first: expired, or over the cap
    }
  }
}
