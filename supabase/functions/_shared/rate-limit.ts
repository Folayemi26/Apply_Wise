// Fixed-window rate limiter. Pure (no Deno APIs) so it is unit-testable.
//
// Limitation: an Edge Function instance keeps this in memory, so the limit applies per running
// instance, not across all of them. It stops a single client from hammering one instance; a durable,
// global limit would need shared storage (for example a database table).

export class RateLimiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>()

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000,
  ) {}

  /** Records a request for `key` and says whether it is allowed. */
  take(key: string, now: number): boolean {
    const entry = this.hits.get(key)
    if (!entry || now - entry.windowStart >= this.windowMs) {
      if (this.hits.size >= this.maxKeys) this.prune(now)
      this.hits.set(key, { windowStart: now, count: 1 })
      return true
    }
    if (entry.count >= this.limit) return false
    entry.count++
    return true
  }

  private prune(now: number) {
    for (const [key, entry] of this.hits) if (now - entry.windowStart >= this.windowMs) this.hits.delete(key)
    // Still full of active keys: drop the oldest rather than grow without bound.
    if (this.hits.size >= this.maxKeys) this.hits.delete(this.hits.keys().next().value!)
  }
}

/** The first address in `x-forwarded-for`, which the platform sets to the caller. */
export function clientKey(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip')?.trim() || 'unknown'
}
