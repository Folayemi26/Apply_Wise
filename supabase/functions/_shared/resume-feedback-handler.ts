// Request handling for the `resume-feedback` Edge Function. Pure (standard Request/Response and
// injected dependencies, no Deno APIs) so every check is unit-testable with Vitest.
import { type RateLimiter, clientKey } from './rate-limit.ts'
import {
  type AiResumeFeedback,
  AiResumeFeedbackSchema,
  aiResumeFeedbackJsonSchema,
  buildFeedbackUserPrompt,
  FEEDBACK_SYSTEM_PROMPT,
  MAX_FEEDBACK_BODY_BYTES,
  type ResumeFeedbackRequest,
  ResumeFeedbackRequestSchema,
} from './resume-feedback-contract.ts'

export const DEFAULT_FEEDBACK_MODEL = 'gpt-4.1-mini'
export const OPENAI_TIMEOUT_MS = 45_000

export interface FeedbackHandlerDeps {
  env: (name: string) => string | undefined
  fetch: typeof fetch
  limiter: RateLimiter
  now: () => number
  /** Receives fixed messages and status codes only: never resume, posting, or model text. */
  log: (message: string, status?: number) => void
}

export class RefusalError extends Error {}

export function buildFeedbackResponsesRequest(input: ResumeFeedbackRequest, model: string) {
  return {
    model,
    instructions: FEEDBACK_SYSTEM_PROMPT,
    input: buildFeedbackUserPrompt(input),
    // Asks OpenAI not to keep the response for later retrieval. It doesn't change the provider's own
    // data-retention policy, which still applies.
    store: false,
    max_output_tokens: 2_500,
    text: { format: { type: 'json_schema', name: 'resume_feedback', strict: true, schema: aiResumeFeedbackJsonSchema() } },
  }
}

type ResponsesContent = { type: string; text?: string; refusal?: string }
type ResponsesOutput = { type: string; content?: ResponsesContent[] }

/** Pulls the structured feedback out of a raw Responses API payload and validates it. */
export function parseFeedbackOutput(payload: unknown): AiResumeFeedback {
  const output = (payload as { output?: ResponsesOutput[] } | null)?.output ?? []
  for (const item of output) {
    if (item.type !== 'message') continue
    for (const part of item.content ?? []) {
      if (part.type === 'refusal') throw new RefusalError('refused')
      if (part.type === 'output_text' && part.text) return AiResumeFeedbackSchema.parse(JSON.parse(part.text))
    }
  }
  throw new Error('no output text')
}

function allowedOrigins(deps: FeedbackHandlerDeps): string[] {
  return (deps.env('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  return {
    // With an allowlist, only those origins are echoed back; without one, any origin (local development).
    'Access-Control-Allow-Origin': allowed.length ? (origin && allowed.includes(origin) ? origin : 'null') : '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

export async function handleResumeFeedback(req: Request, deps: FeedbackHandlerDeps): Promise<Response> {
  const origin = req.headers.get('origin')
  const allowed = allowedOrigins(deps)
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

  const declared = Number(req.headers.get('content-length') ?? '0')
  if (declared > MAX_FEEDBACK_BODY_BYTES) return json({ error: 'Request too large' }, 413)
  const raw = await req.text()
  if (new TextEncoder().encode(raw).length > MAX_FEEDBACK_BODY_BYTES) return json({ error: 'Request too large' }, 413)

  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ error: 'Request body must be JSON' }, 400)
  }
  const parsed = ResumeFeedbackRequestSchema.safeParse(body)
  // Issue paths only: messages could echo submitted text.
  if (!parsed.success) return json({ error: 'Invalid request', paths: parsed.error.issues.map((issue) => issue.path.join('.')) }, 400)

  let response: Response
  try {
    response = await deps.fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildFeedbackResponsesRequest(parsed.data, deps.env('OPENAI_MODEL') ?? DEFAULT_FEEDBACK_MODEL)),
      signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
    })
  } catch {
    deps.log('OpenAI request did not complete')
    return json({ error: 'AI provider unavailable' }, 504)
  }
  if (!response.ok) {
    deps.log('OpenAI request failed', response.status)
    return json({ error: 'AI provider request failed' }, 502)
  }

  try {
    return json(parseFeedbackOutput(await response.json()))
  } catch (error) {
    if (error instanceof RefusalError) {
      deps.log('OpenAI refused')
      return json({ error: 'AI declined' }, 422)
    }
    deps.log('Invalid AI output')
    return json({ error: 'AI returned invalid feedback' }, 502)
  }
}
