// Request guards shared by the Edge Functions. Pure (standard Request/Response, no Deno APIs) so
// they are unit-testable with Vitest.
import type { RateLimiter } from './rate-limit.ts'

export interface HandlerDeps {
  env: (name: string) => string | undefined
  fetch: typeof fetch
  limiter: RateLimiter
  now: () => number
  /** Receives fixed messages and status codes only: never posting, resume, or model text. */
  log: (message: string, status?: number) => void
}

/** The origins named in the `ALLOWED_ORIGINS` secret (comma-separated); empty means any origin. */
export function allowedOrigins(env: HandlerDeps['env']): string[] {
  return (env('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  return {
    // With an allowlist, only those origins are echoed back; without one, any origin (local development).
    'Access-Control-Allow-Origin': allowed.length ? (origin && allowed.includes(origin) ? origin : 'null') : '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

/** The request body as text, or null if it is larger than `maxBytes` (checked before and after reading). */
export async function readLimitedBody(req: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(req.headers.get('content-length') ?? '0')
  if (declared > maxBytes) return null
  const raw = await req.text()
  return new TextEncoder().encode(raw).length > maxBytes ? null : raw
}

/** A rate limit from a secret such as `FEEDBACK_RATE_LIMIT`, or the default if unset or invalid. */
export function limitFromEnv(value: string | undefined, fallback: number): number {
  const limit = Number(value ?? fallback)
  return Number.isFinite(limit) && limit > 0 ? limit : fallback
}
