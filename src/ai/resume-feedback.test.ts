import {
  type AiResumeFeedback,
  MAX_POSTING_CHARS,
  MAX_RESUME_CHARS,
  MAX_RESUME_SECTION_CHARS,
  MAX_RESUME_SECTIONS,
  ResumeFeedbackRequestSchema,
} from '@shared/resume-feedback-contract.ts'
import { describe, expect, it, vi } from 'vitest'
import type { JobExtraction } from '@/domain/job'
import type { ResumeSection, ResumeSummary } from '@/domain/resume'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { feedbackAvailability, FeedbackSession, sameKey } from '@/services/resume-feedback'
import { loadFixture } from '@/test/fixtures'
import { buildFeedbackRequest, canRequestFeedback, parseFeedbackBody, redactResumeText, serializeFeedbackRequest } from './resume-feedback-request'
import { createFeedbackProvider, FeedbackError, type FeedbackProvider } from './resume-feedback-provider'
import { checkRewrite } from './rewrite-guard'
import { droppedRewriteCount, verifyFeedback } from './verify-feedback'

vi.mock('@/lib/env', () => ({ env: { supabaseUrl: 'https://test.supabase.co', supabaseAnonKey: 'anon', backendConfigured: true } }))

function greenhouse(): JobExtraction {
  const { href } = loadFixture('greenhouse-intern')
  return buildJobExtraction(capturePage(document, href, true))
}

const section = (kind: ResumeSection['kind'], heading: string | null, text: string): ResumeSection => ({ kind, heading, text })

const RESUME = {
  id: 'id-data',
  name: 'Data roles (private name)',
  fileName: 'avery-chen-resume.docx',
  contentHash: 'a'.repeat(64),
  sections: [
    section('contact', null, 'AVERY CHEN\navery.chen@example.com · (555) 010-2030 · linkedin.com/in/avery-chen'),
    section('experience', 'Experience', 'Data Analyst Intern, Contoso Health\nAutomated weekly dashboards in Python and SQL for a team of 12.'),
    section('projects', 'Projects', 'Portfolio at https://avery.example.dev/work and avery.dev/java. Contact avery@school.edu or 555-123-4567.'),
    section('skills', 'Skills', 'Python, SQL, ASP.NET, Git'),
  ],
} as unknown as ResumeSummary

const POSTING_QUOTE = 'Experience with Python, Java, or C++ through coursework or projects'
const DASHBOARDS = 'Automated weekly dashboards in Python and SQL for a team of 12.'

const reply = (partial: Partial<AiResumeFeedback>): AiResumeFeedback => ({ overview: 'Overview.', strengths: [], clarify: [], rewrites: [], ...partial })

describe('buildFeedbackRequest', () => {
  it('sends the posting and resume sections without contact details, names, files, or profile', () => {
    const request = buildFeedbackRequest(greenhouse(), RESUME)
    expect(ResumeFeedbackRequestSchema.safeParse(request).success).toBe(true)
    expect(Object.keys(request)).toEqual(['version', 'job', 'posting', 'resume'])
    expect(request.job).toEqual({ title: 'Software Engineering Intern, Summer 2027', company: 'Northwind Robotics' })
    expect(request.resume.sections.map((s) => s.kind)).toEqual(['experience', 'projects', 'skills'])
    const body = serializeFeedbackRequest(request)
    for (const secret of ['AVERY CHEN', 'avery.chen@example.com', '010-2030', 'linkedin.com', 'avery@school.edu', '555-123-4567', 'avery.example.dev', 'avery.dev', 'private name', '.docx', 'id-data']) {
      expect(body).not.toContain(secret)
    }
    expect(request.resume.sections[1]!.text).toBe('Portfolio at [removed] and [removed]. Contact [removed] or [removed].')
    expect(request.resume.removedItems).toBe(4)
    // A skill that looks like a link is kept.
    expect(request.resume.sections[2]!.text).toBe('Python, SQL, ASP.NET, Git')
  })

  it('redacts emails, phone numbers, and links, and counts them', () => {
    expect(redactResumeText('Email a.b+c@x.co.uk, call +1 (555) 123-4567, see www.site.com/a and github.com/me')).toEqual({
      text: 'Email [removed], call [removed], see [removed] and [removed]',
      removed: 4,
    })
    expect(redactResumeText('Built with Node.js and ASP.NET (2024-2025)')).toEqual({ text: 'Built with Node.js and ASP.NET (2024-2025)', removed: 0 })
  })

  it('caps section length, total size, and section count, and marks what was cut', () => {
    const long = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ')
    const many = Array.from({ length: 60 }, (_, i) => section('other', `Section ${i}`, long(400)))
    const request = buildFeedbackRequest(greenhouse(), { sections: [section('experience', 'Experience', long(2_000)), ...many] } as ResumeSummary)
    expect(ResumeFeedbackRequestSchema.safeParse(request).success).toBe(true)
    const first = request.resume.sections[0]!
    expect(first.truncated).toBe(true)
    expect(first.text.length).toBeLessThanOrEqual(MAX_RESUME_SECTION_CHARS)
    expect(first.text.endsWith(' ')).toBe(false)
    const total = request.resume.sections.reduce((sum, s) => sum + s.text.length, 0)
    expect(total).toBeLessThanOrEqual(MAX_RESUME_CHARS)
    expect(request.resume.sections.length).toBeLessThanOrEqual(MAX_RESUME_SECTIONS)
    expect(request.resume.sections.length + request.resume.omittedSections).toBe(61)
    expect(request.resume.omittedSections).toBeGreaterThan(0)
  })

  it('caps the posting and counts the blocks left out', () => {
    const job = greenhouse()
    const huge = { ...job, blocks: Array.from({ length: 300 }, (_, i) => ({ text: `Block ${i} `.repeat(100), kind: 'paragraph' as const, section: 'About' })) }
    const request = buildFeedbackRequest(huge, RESUME)
    expect(ResumeFeedbackRequestSchema.safeParse(request).success).toBe(true)
    expect(request.posting.blocks.reduce((sum, b) => sum + b.text.length, 0)).toBeLessThanOrEqual(MAX_POSTING_CHARS)
    expect(request.posting.blocks.length + request.posting.omittedBlocks).toBe(300)
  })

  it('reports nothing to send without resume text', () => {
    expect(canRequestFeedback(buildFeedbackRequest(greenhouse(), { sections: [section('contact', null, 'a@b.co')] } as ResumeSummary))).toBe(false)
  })

  it('round-trips the body the preview reads', () => {
    const request = buildFeedbackRequest(greenhouse(), RESUME)
    const body = serializeFeedbackRequest(request)
    expect(parseFeedbackBody(body)).toEqual(request)
    expect(serializeFeedbackRequest(parseFeedbackBody(body))).toBe(body)
  })
})

describe('checkRewrite', () => {
  const ok = (original: string, suggestion: string) => expect(checkRewrite(original, suggestion)).toEqual({ ok: true })
  const rejects = (original: string, suggestion: string, reason: string) => expect(checkRewrite(original, suggestion)).toEqual({ ok: false, reason })

  it('accepts rewordings that keep the facts', () => {
    ok(DASHBOARDS, 'Automated weekly Python and SQL dashboards for a team of 12.')
    ok('Made a website for the campus bus schedule using React.', 'Built a React website for the campus bus schedule.')
    ok('Wrote tests for the API.', 'Developed tests for the API')
  })

  it('rejects new numbers, amounts, and quantity words', () => {
    rejects(DASHBOARDS, 'Automated weekly Python and SQL dashboards for a team of 12, cutting time by 40%.', 'number')
    rejects('Made dashboards in Python.', 'Made 5 dashboards in Python.', 'number')
    rejects('Made dashboards in Python.', 'Made several dashboards in Python.', 'number')
    rejects('Made dashboards in Python.', 'Made dashboards in Python worth $2k.', 'number')
  })

  it('rejects new skills and technologies', () => {
    rejects('Made dashboards in Python.', 'Made dashboards in Python and Tableau.', 'skill')
    rejects('Made dashboards in Python.', 'Made dashboards in Python on aws.', 'skill')
  })

  it('rejects new names, employers, and credentials', () => {
    rejects('Made dashboards in Python.', 'Made dashboards in Python for Contoso.', 'name')
    rejects('Studied project planning.', 'Studied project planning (PMP).', 'name')
  })

  it('rejects new leadership, scope, outcomes, and impact without any number or skill', () => {
    rejects('Coding mentor at a weekend program.', 'Managed a weekend coding program.', 'claim')
    rejects('Built a scheduling tool.', 'Led development of a scheduling tool.', 'claim')
    rejects('Built a scheduling tool.', 'Built a scheduling tool that improved planning.', 'claim')
    rejects('Built a scheduling tool.', 'Built a cross-functional scheduling tool.', 'claim')
    rejects('Built a scheduling tool.', 'Built an award-winning scheduling tool.', 'claim')
    rejects('Built a scheduling tool.', 'Independently built a scheduling tool.', 'claim')
    rejects('Built a scheduling tool.', 'Built a production scheduling tool.', 'claim')
  })

  it('allows a claim word the original already uses', () => {
    ok('Led a study group for algorithms.', 'Led an algorithms study group.')
  })

  it('rejects padding and unchanged lines', () => {
    rejects('Built a tool.', 'Built a tool for scheduling robots, dispatching tasks, monitoring queues, and alerting operators.', 'too_long')
    rejects('Built a tool for students to check bus times.', 'Built a mobile tool so students check transit routes offline.', 'new_content')
    rejects('Built a tool.', 'Built a tool', 'unchanged')
  })
})

describe('verifyFeedback', () => {
  const sent = buildFeedbackRequest(greenhouse(), RESUME)

  it('keeps items that quote both the sent resume and the sent posting', () => {
    const result = verifyFeedback(
      reply({
        strengths: [{ text: 'Python at work.', resumeQuote: DASHBOARDS, postingQuote: POSTING_QUOTE }],
        rewrites: [{ resumeQuote: DASHBOARDS, postingQuote: POSTING_QUOTE, suggestion: 'Automated weekly Python and SQL dashboards for a team of 12.', reason: 'Clearer.' }],
      }),
      sent,
    )
    expect(result.points).toEqual([
      {
        kind: 'strength',
        text: 'Python at work.',
        resume: { text: DASHBOARDS, source: 'resume', location: 'Section "Experience" (quoted by AI)' },
        posting: { text: POSTING_QUOTE, source: 'job_description', location: 'Section "Requirements" (quoted by AI)' },
      },
    ])
    expect(result.rewrites).toHaveLength(1)
    expect(result.overview).toBe('Overview.')
    expect(result.droppedUnquoted).toBe(0)
  })

  it('drops items missing either quote, in every list', () => {
    const missingPosting = { text: 'x', resumeQuote: DASHBOARDS, postingQuote: 'Ten years of Rust required' }
    const missingResume = { text: 'x', resumeQuote: 'Led a team of 40 at Google', postingQuote: POSTING_QUOTE }
    const emptyPosting = { text: 'x', resumeQuote: DASHBOARDS, postingQuote: '' }
    const result = verifyFeedback(
      reply({
        strengths: [missingPosting, missingResume],
        clarify: [emptyPosting],
        rewrites: [{ resumeQuote: DASHBOARDS, postingQuote: '', suggestion: 'Automated weekly Python and SQL dashboards for a team of 12.', reason: '' }],
      }),
      sent,
    )
    expect(result.points).toEqual([])
    expect(result.rewrites).toEqual([])
    expect(result.droppedUnquoted).toBe(4)
    // No grounded point, so the overview isn't shown either.
    expect(result.overview).toBeNull()
  })

  it('never matches text that was not sent, such as the contact section', () => {
    const result = verifyFeedback(reply({ strengths: [{ text: 'x', resumeQuote: 'avery.chen@example.com', postingQuote: POSTING_QUOTE }] }), sent)
    expect(result.droppedUnquoted).toBe(1)
  })

  it('counts rewordings rejected by the guard, by reason', () => {
    const rewrite = (suggestion: string) => ({ resumeQuote: DASHBOARDS, postingQuote: POSTING_QUOTE, suggestion, reason: '' })
    const result = verifyFeedback(
      reply({
        strengths: [{ text: 'ok', resumeQuote: DASHBOARDS, postingQuote: POSTING_QUOTE }],
        rewrites: [rewrite('Led weekly Python and SQL dashboards for a team of 12.'), rewrite('Automated 30 weekly dashboards in Python and SQL for a team of 12.')],
      }),
      sent,
    )
    expect(result.rewrites).toEqual([])
    expect(result.droppedRewrites).toEqual({ claim: 1, number: 1 })
    expect(droppedRewriteCount(result)).toBe(2)
  })

  it('caps how many points and rewordings are kept', () => {
    const point = { text: 'p', resumeQuote: DASHBOARDS, postingQuote: POSTING_QUOTE }
    const result = verifyFeedback(reply({ strengths: Array(8).fill(point), clarify: Array(8).fill(point) }), sent)
    expect(result.points).toHaveLength(10)
  })
})

describe('FeedbackSession', () => {
  const job = greenhouse()
  const fixed: AiResumeFeedback = reply({ strengths: [{ text: 'ok', resumeQuote: DASHBOARDS, postingQuote: POSTING_QUOTE }] })

  function deferredProvider() {
    const calls: { body: string; signal: AbortSignal; resolve: (value: AiResumeFeedback) => void }[] = []
    const provider: FeedbackProvider = {
      send: (body, signal) => new Promise((resolve) => calls.push({ body, signal, resolve })),
    }
    return { provider, calls }
  }

  it('builds the confirm step without sending, then sends exactly that body', async () => {
    const send = vi.fn(async () => fixed)
    const session = new FeedbackSession()
    expect(session.prepare(RESUME, job)).toBe(true)
    expect(send).not.toHaveBeenCalled()
    const state = session.state
    if (state.phase !== 'confirm') throw new Error('expected confirm')
    expect(state.request).toEqual(JSON.parse(state.body))
    await session.send({ send })
    expect(send).toHaveBeenCalledWith(state.body, expect.any(AbortSignal))
    expect(session.state.phase).toBe('done')
  })

  it('does nothing when Send is pressed outside the confirm step', async () => {
    const send = vi.fn(async () => fixed)
    await new FeedbackSession().send({ send })
    expect(send).not.toHaveBeenCalled()
  })

  it('ignores a reply that arrives after cancel, and aborts the request', async () => {
    const { provider, calls } = deferredProvider()
    const session = new FeedbackSession()
    session.prepare(RESUME, job)
    const pending = session.send(provider)
    session.reset()
    expect(calls[0]!.signal.aborted).toBe(true)
    calls[0]!.resolve(fixed)
    await pending
    expect(session.state).toEqual({ phase: 'idle' })
  })

  it('drops the flow when the version, its file, or the posting changes', () => {
    const session = new FeedbackSession()
    const key = { resumeId: RESUME.id, resumeHash: RESUME.contentHash, jobHash: job.contentHash }
    for (const changed of [{ ...key, resumeId: 'other' }, { ...key, resumeHash: 'b'.repeat(64) }, { ...key, jobHash: 'other' }, null]) {
      session.prepare(RESUME, job)
      session.sync(key, 'ready')
      expect(session.state.phase).toBe('confirm')
      session.sync(changed, 'ready')
      expect(session.state).toEqual({ phase: 'idle' })
    }
    expect(sameKey(key, { ...key })).toBe(true)
  })

  it('drops results and ignores replies when cloud AI is turned off', async () => {
    const { provider, calls } = deferredProvider()
    const session = new FeedbackSession()
    session.prepare(RESUME, job)
    const key = (session.state as { key: { resumeId: string; resumeHash: string; jobHash: string } }).key
    const pending = session.send(provider)
    session.sync(key, 'off')
    calls[0]!.resolve(fixed)
    await pending
    expect(session.state).toEqual({ phase: 'idle' })
  })

  it('only the latest of two sends can show', async () => {
    const { provider, calls } = deferredProvider()
    const session = new FeedbackSession()
    session.prepare(RESUME, job)
    const first = session.send(provider)
    session.prepare(RESUME, job)
    const second = session.send(provider)
    calls[1]!.resolve(fixed)
    await second
    calls[0]!.resolve(reply({}))
    await first
    expect(session.state.phase).toBe('done')
    expect((session.state as { result: { points: unknown[] } }).result.points).toHaveLength(1)
  })

  it('shows provider errors for the current flow', async () => {
    const session = new FeedbackSession()
    session.prepare(RESUME, job)
    await session.send({ send: async () => Promise.reject(new FeedbackError('Too many AI requests.')) })
    expect(session.state).toMatchObject({ phase: 'error', message: 'Too many AI requests.' })
  })
})

describe('feedbackAvailability', () => {
  it('is hidden without a backend and off without consent or cloud mode', () => {
    expect(feedbackAvailability({ backendConfigured: false, aiMode: 'cloud', cloudAiAcceptedAt: '2026-01-01T00:00:00.000Z' })).toBe('hidden')
    expect(feedbackAvailability({ backendConfigured: true, aiMode: 'local', cloudAiAcceptedAt: '2026-01-01T00:00:00.000Z' })).toBe('off')
    expect(feedbackAvailability({ backendConfigured: true, aiMode: 'cloud', cloudAiAcceptedAt: null })).toBe('off')
    expect(feedbackAvailability({ backendConfigured: true, aiMode: 'cloud', cloudAiAcceptedAt: '2026-01-01T00:00:00.000Z' })).toBe('ready')
  })
})

describe('createFeedbackProvider', () => {
  const body = serializeFeedbackRequest(buildFeedbackRequest(greenhouse(), RESUME))
  const respond = (status: number, payload: unknown) => vi.fn(async () => new Response(JSON.stringify(payload), { status }))

  it('posts the exact body to the resume-feedback function and validates the reply', async () => {
    const fetchImpl = respond(200, reply({}))
    const result = await createFeedbackProvider('https://x.supabase.co/', 'anon', fetchImpl).send(body, new AbortController().signal)
    expect(result.overview).toBe('Overview.')
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://x.supabase.co/functions/v1/resume-feedback')
    expect(init.body).toBe(body)
    expect(init.headers).toMatchObject({ apikey: 'anon', Authorization: 'Bearer anon' })
  })

  it.each([
    [413, 'This resume and posting are too long to send.'],
    [422, 'The AI declined to review this resume.'],
    [429, 'Too many AI requests. Try again in a few minutes.'],
    [500, 'AI feedback failed (500). Try again later.'],
  ])('explains status %i', async (status, message) => {
    await expect(createFeedbackProvider('https://x', 'k', respond(status, {})).send(body, new AbortController().signal)).rejects.toThrow(message)
  })

  it('rejects a reply that is not valid feedback', async () => {
    await expect(createFeedbackProvider('https://x', 'k', respond(200, { overview: 3 })).send(body, new AbortController().signal)).rejects.toBeInstanceOf(FeedbackError)
  })
})

