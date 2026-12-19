// AI analysis contract shared by the extension (Vite resolves `zod` from
// node_modules) and the Edge Function (Deno resolves it via deno.json).
// Keep this file free of browser, Node, and Deno APIs.
import { z } from 'zod'

export const MAX_BLOCKS = 400
export const MAX_BLOCK_CHARS = 2_000
/** Largest request body `analyze-job` accepts: a full-size posting in plain text fits with room to spare. */
export const MAX_ANALYZE_BODY_BYTES = 1_000_000

/**
 * Only public posting text is sent: no profile, resume, or form answers. Strict objects reject any
 * extra field, so nothing else can ride along.
 */
export const AnalyzeJobRequestSchema = z.strictObject({
  job: z.strictObject({
    title: z.string().max(300).nullable(),
    company: z.string().max(200).nullable(),
    location: z.string().max(300).nullable(),
  }),
  blocks: z
    .array(z.strictObject({ text: z.string().max(MAX_BLOCK_CHARS), section: z.string().max(200).nullable() }))
    .max(MAX_BLOCKS),
  /** Visible application question labels (already filtered for sensitive fields). */
  formQuestions: z.array(z.string().max(500)).max(80),
})
export type AnalyzeJobRequest = z.infer<typeof AnalyzeJobRequestSchema>

const Quote = z.string().describe('Exact, verbatim text copied from the posting that supports this item.')

const QuotedItem = z.object({
  text: z.string().describe('Short plain-language statement.'),
  quote: Quote,
})

export const SPONSORSHIP_SIGNALS = [
  'sponsorship_available',
  'sponsorship_unavailable',
  'current_authorization_required',
  'citizenship_required',
  'permanent_residency_required',
  'cpt_accepted',
  'cpt_excluded',
  'opt_accepted',
  'opt_excluded',
  'stem_opt_accepted',
  'stem_opt_excluded',
  'clearance_required',
  'export_control',
] as const
export type SponsorshipSignal = (typeof SPONSORSHIP_SIGNALS)[number]

/**
 * Structured output requested from the model. Every field is required and
 * optional values are expressed as empty arrays, so the JSON Schema meets
 * OpenAI's strict structured-output rules.
 */
export const AiJobAnalysisSchema = z.object({
  summary: z.object({
    text: z.string().describe('Two or three plain sentences on what the role is. No advice, no eligibility verdicts.'),
    quotes: z.array(Quote).describe('One to three verbatim quotes the summary is based on.'),
  }),
  responsibilities: z.array(QuotedItem),
  requiredQualifications: z.array(QuotedItem),
  preferredQualifications: z.array(QuotedItem),
  sponsorshipSignals: z
    .array(z.object({ signal: z.enum(SPONSORSHIP_SIGNALS), quote: Quote }))
    .describe('Only signals stated explicitly in the posting. Leave empty when the posting is silent.'),
  applicationMaterials: z.array(
    z.object({
      name: z.string(),
      requirement: z.enum(['required', 'optional', 'conditional', 'unknown']),
      quote: Quote,
    }),
  ),
})
export type AiJobAnalysis = z.infer<typeof AiJobAnalysisSchema>

/** JSON Schema for OpenAI's `text.format` with `strict: true`. */
export function aiJobAnalysisJsonSchema(): Record<string, unknown> {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(AiJobAnalysisSchema, { target: 'draft-7' }) as Record<
    string,
    unknown
  >
  return schema
}
