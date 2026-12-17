// Supabase Edge Function: AI feedback on one resume version for one posting. The extension sends only
// the data the user previewed and confirmed. The OpenAI key stays a Supabase secret.
//
//   supabase secrets set OPENAI_API_KEY=sk-...
//   supabase secrets set ALLOWED_ORIGINS=chrome-extension://<extension id>
//   supabase functions deploy resume-feedback
//
// Optional: OPENAI_MODEL, FEEDBACK_RATE_LIMIT (requests per client per 10 minutes, default 10).
import { RateLimiter } from '../_shared/rate-limit.ts'
import { handleResumeFeedback } from '../_shared/resume-feedback-handler.ts'

const limit = Number(Deno.env.get('FEEDBACK_RATE_LIMIT') ?? '10')
const limiter = new RateLimiter(Number.isFinite(limit) && limit > 0 ? limit : 10, 10 * 60 * 1000)

Deno.serve((req) =>
  handleResumeFeedback(req, {
    env: (name) => Deno.env.get(name),
    fetch,
    limiter,
    now: () => Date.now(),
    // Status codes and fixed messages only; request bodies and model output are never logged.
    log: (message, status) => console.error(status === undefined ? message : `${message} (${status})`),
  }),
)
