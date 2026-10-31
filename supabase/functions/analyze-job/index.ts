// Supabase Edge Function: analyzes public job posting text with OpenAI so the
// API key never ships inside the extension.
//
//   supabase secrets set OPENAI_API_KEY=sk-...
//   supabase functions deploy analyze-job
import { AnalyzeJobRequestSchema } from '../_shared/contract.ts'
import { buildResponsesRequest, DEFAULT_OPENAI_MODEL, parseResponsesOutput } from '../_shared/openai.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const apiKey = Deno.env.get('OPENAI_API_KEY')
  if (!apiKey) return json({ error: 'OPENAI_API_KEY is not configured' }, 500)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Request body must be JSON' }, 400)
  }

  const parsed = AnalyzeJobRequestSchema.safeParse(body)
  if (!parsed.success) return json({ error: 'Invalid request', issues: parsed.error.issues }, 400)

  const model = Deno.env.get('OPENAI_MODEL') ?? DEFAULT_OPENAI_MODEL
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(buildResponsesRequest(parsed.data, model)),
  })

  if (!response.ok) {
    // Log status only: the posting text is not written to logs.
    console.error('OpenAI request failed', response.status)
    return json({ error: 'AI provider request failed' }, 502)
  }

  try {
    return json(parseResponsesOutput(await response.json()))
  } catch (error) {
    console.error('Invalid AI output', error instanceof Error ? error.message : 'unknown')
    return json({ error: 'AI returned an invalid analysis' }, 502)
  }
})
