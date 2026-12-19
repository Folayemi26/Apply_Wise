// Supabase Edge Function: analyzes public job posting text with OpenAI so the API key never ships
// inside the extension.
//
//   supabase secrets set OPENAI_API_KEY=sk-...
//   supabase secrets set ALLOWED_ORIGINS=chrome-extension://<extension id>
//   supabase functions deploy analyze-job
//
// Optional: OPENAI_MODEL, ANALYZE_RATE_LIMIT (requests per client per 10 minutes, default 30).
import { handleAnalyzeJob } from '../_shared/analyze-job-handler.ts'
import { limitFromEnv } from '../_shared/http.ts'
import { RateLimiter } from '../_shared/rate-limit.ts'

const limiter = new RateLimiter(limitFromEnv(Deno.env.get('ANALYZE_RATE_LIMIT'), 30), 10 * 60 * 1000)

Deno.serve((req) =>
  handleAnalyzeJob(req, {
    env: (name) => Deno.env.get(name),
    fetch,
    limiter,
    now: () => Date.now(),
    // Status codes and fixed messages only; request bodies and model output are never logged.
    log: (message, status) => console.error(status === undefined ? message : `${message} (${status})`),
  }),
)
