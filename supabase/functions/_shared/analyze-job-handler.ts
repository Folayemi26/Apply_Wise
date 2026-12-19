// Request handling for the `analyze-job` Edge Function. Pure (standard Request/Response and injected
// dependencies, no Deno APIs) so every check is unit-testable with Vitest. It has the same guards as
// `resume-feedback`: origin allowlist, rate limit, body size limit, strict validation, and a timeout.
import { AnalyzeJobRequestSchema, MAX_ANALYZE_BODY_BYTES } from './contract.ts'
import { allowedOrigins, corsHeaders, type HandlerDeps, readLimitedBody } from './http.ts'
import { buildResponsesRequest, DEFAULT_OPENAI_MODEL, parseResponsesOutput } from './openai.ts'
import { clientKey } from './rate-limit.ts'

export const OPENAI_TIMEOUT_MS = 45_000

export async function handleAnalyzeJob(req: Request, deps: HandlerDeps): Promise<Response> {
  const origin = req.headers.get('origin')
  const allowed = allowedOrigins(deps.env)
  const headers = corsHeaders(origin, allowed)
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } })

  if (allowed.length && (!origin || !allowed.includes(origin))) return json({ error: 'Origin not allowed' }, 403)
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  if (!deps.limiter.take(clientKey(req.headers), deps.now())) return json({ error: 'Too many requests' }, 429)

  const apiKey = deps.env('OPENAI_API_KEY')
  if (!apiKey) {
    deps.log('OPENAI_API_KEY is not configured')
    return json({ error: 'AI is not configured' }, 500)
  }

  const raw = await readLimitedBody(req, MAX_ANALYZE_BODY_BYTES)
  if (raw === null) return json({ error: 'Request too large' }, 413)
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ error: 'Request body must be JSON' }, 400)
  }
  const parsed = AnalyzeJobRequestSchema.safeParse(body)
  // Issue paths only: messages could echo submitted text.
  if (!parsed.success) return json({ error: 'Invalid request', paths: parsed.error.issues.map((issue) => issue.path.join('.')) }, 400)

  let response: Response
  try {
    response = await deps.fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildResponsesRequest(parsed.data, deps.env('OPENAI_MODEL') ?? DEFAULT_OPENAI_MODEL)),
      signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
    })
  } catch {
    deps.log('OpenAI request did not complete')
    return json({ error: 'AI provider unavailable' }, 504)
  }
  if (!response.ok) {
    // Status only: the posting text is never written to logs.
    deps.log('OpenAI request failed', response.status)
    return json({ error: 'AI provider request failed' }, 502)
  }

  try {
    return json(parseResponsesOutput(await response.json()))
  } catch {
    deps.log('Invalid AI output')
    return json({ error: 'AI returned an invalid analysis' }, 502)
  }
}
