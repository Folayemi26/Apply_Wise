// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { handleAnalyzeJob } from './analyze-job-handler.ts'
import { type AnalyzeJobRequest, AnalyzeJobRequestSchema, MAX_ANALYZE_BODY_BYTES, MAX_BLOCK_CHARS, MAX_BLOCKS } from './contract.ts'
import type { HandlerDeps } from './http.ts'
import { sampleAnalysis } from './openai.test.ts'
import { RateLimiter } from './rate-limit.ts'

const POSTING_LINE = 'Northwind builds warehouse robots for regional grocers.'

const request: AnalyzeJobRequest = {
  job: { title: 'Software Engineering Intern', company: 'Northwind Robotics', location: 'Boston, MA' },
  blocks: [{ text: POSTING_LINE, section: 'About' }],
  formQuestions: ['Will you require sponsorship?'],
}

const openAiReply = (content: unknown) =>
  new Response(JSON.stringify({ output: [{ type: 'message', content: [content] }] }), { status: 200 })

function deps(overrides: Partial<HandlerDeps> & { envVars?: Record<string, string> } = {}) {
  const { envVars = { OPENAI_API_KEY: 'sk-test' }, ...rest } = overrides
  const log = vi.fn()
  const fetchMock = vi.fn(async () => openAiReply({ type: 'output_text', text: JSON.stringify(sampleAnalysis) }))
  const all: HandlerDeps = {
    env: (name) => envVars[name],
    fetch: fetchMock as unknown as typeof fetch,
    limiter: new RateLimiter(100, 60_000),
    now: () => 0,
    log,
    ...rest,
  }
  return { deps: all, log, fetchMock }
}

const post = (body: string | object, headers: Record<string, string> = {}) =>
  new Request('https://x.supabase.co/functions/v1/analyze-job', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

async function call(req: Request, d = deps()) {
  const response = await handleAnalyzeJob(req, d.deps)
  return { status: response.status, json: await response.json().catch(() => null), headers: response.headers, ...d }
}

describe('handleAnalyzeJob', () => {
  it('returns the validated analysis and sends OpenAI a strict, non-stored request with a timeout', async () => {
    const result = await call(post(request))
    expect(result.status).toBe(200)
    expect(result.json).toEqual(sampleAnalysis)
    const [url, init] = result.fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.openai.com/v1/responses')
    const sent = JSON.parse(String(init.body))
    expect(sent.store).toBe(false)
    expect(sent.text.format.strict).toBe(true)
    expect(init.headers).toMatchObject({ Authorization: 'Bearer sk-test' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('answers preflight and rejects other methods', async () => {
    expect((await call(new Request('https://x/f', { method: 'OPTIONS' }))).status).toBe(200)
    expect((await call(new Request('https://x/f', { method: 'GET' }))).status).toBe(405)
  })

  it('enforces the origin allowlist when one is set', async () => {
    const envVars = { OPENAI_API_KEY: 'sk', ALLOWED_ORIGINS: 'chrome-extension://abc' }
    const evil = await call(post(request, { origin: 'https://evil.example' }), deps({ envVars }))
    expect(evil.status).toBe(403)
    expect(evil.fetchMock).not.toHaveBeenCalled()
    expect((await call(post(request), deps({ envVars }))).status).toBe(403)
    const allowed = await call(post(request, { origin: 'chrome-extension://abc' }), deps({ envVars }))
    expect(allowed.status).toBe(200)
    expect(allowed.headers.get('access-control-allow-origin')).toBe('chrome-extension://abc')
  })

  it('rate-limits each client', async () => {
    const d = deps({ limiter: new RateLimiter(2, 60_000) })
    expect((await call(post(request), d)).status).toBe(200)
    expect((await call(post(request), d)).status).toBe(200)
    expect((await call(post(request), d)).status).toBe(429)
    expect((await call(post(request, { 'x-forwarded-for': '198.51.100.1' }), d)).status).toBe(200)
    expect(d.fetchMock).toHaveBeenCalledTimes(3)
  })

  it('never calls OpenAI without a configured key', async () => {
    const result = await call(post(request), deps({ envVars: {} }))
    expect(result.status).toBe(500)
    expect(result.fetchMock).not.toHaveBeenCalled()
  })

  it('accepts the largest valid posting but rejects oversized bodies by header and by actual size', async () => {
    const largest: AnalyzeJobRequest = {
      job: { title: 't'.repeat(300), company: 'c'.repeat(200), location: 'l'.repeat(200) },
      blocks: Array.from({ length: MAX_BLOCKS }, () => ({ text: 'x'.repeat(MAX_BLOCK_CHARS), section: 's'.repeat(200) })),
      formQuestions: Array.from({ length: 80 }, () => 'q'.repeat(500)),
    }
    expect(AnalyzeJobRequestSchema.safeParse(largest).success).toBe(true)
    expect((await call(post(largest))).status).toBe(200)

    expect((await call(post(request, { 'content-length': String(MAX_ANALYZE_BODY_BYTES + 1) }))).status).toBe(413)
    const padded = await call(post(JSON.stringify(request) + ' '.repeat(MAX_ANALYZE_BODY_BYTES)))
    expect(padded.status).toBe(413)
    expect(padded.fetchMock).not.toHaveBeenCalled()
  })

  it('rejects invalid JSON and invalid structure without echoing submitted text', async () => {
    expect((await call(post('{not json'))).status).toBe(400)
    const cases: unknown[] = [
      { ...request, profile: { gpa: 3.6 } },
      { ...request, job: { ...request.job, email: 'me@example.com' } },
      { ...request, blocks: [{ ...request.blocks[0], answer: 'yes' }] },
      { ...request, blocks: [{ text: POSTING_LINE + 'x'.repeat(MAX_BLOCK_CHARS), section: null }] },
      { ...request, blocks: Array(MAX_BLOCKS + 1).fill(request.blocks[0]) },
      { ...request, job: undefined },
    ]
    for (const body of cases) {
      const result = await call(post(body as object))
      expect(result.status).toBe(400)
      expect(JSON.stringify(result.json)).not.toContain('warehouse robots')
      expect(result.fetchMock).not.toHaveBeenCalled()
    }
  })

  it('maps bad output, refusals, provider errors, and timeouts, without logging any text', async () => {
    const reply = (value: Response | Promise<never>) => deps({ fetch: vi.fn(async () => value) as unknown as typeof fetch })
    const refusal = await call(post(request), reply(openAiReply({ type: 'refusal', refusal: POSTING_LINE })))
    expect(refusal.status).toBe(502)
    const invalid = await call(post(request), reply(openAiReply({ type: 'output_text', text: '{"summary": 1}' })))
    expect(invalid.status).toBe(502)
    const failed = await call(post(request), reply(new Response('nope', { status: 500 })))
    expect(failed.status).toBe(502)
    const timeout = await call(post(request), deps({ fetch: vi.fn(async () => Promise.reject(new Error(POSTING_LINE))) as unknown as typeof fetch }))
    expect(timeout.status).toBe(504)
    for (const { log, json } of [refusal, invalid, failed, timeout]) {
      expect(log).toHaveBeenCalled()
      expect(JSON.stringify(log.mock.calls)).not.toContain('warehouse robots')
      expect(JSON.stringify(json)).not.toContain('warehouse robots')
    }
  })
})
