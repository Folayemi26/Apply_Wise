# Security policy

## Reporting a problem

Please report security or privacy problems privately, not in a public GitHub
issue. Use the developer contact on ApplyWise's Chrome Web Store listing.

Include what you found, how to reproduce it, and what an attacker could do
with it. You should hear back within 7 days. Please give a reasonable time to
fix the problem before sharing it publicly.

## Supported versions

Only the latest version published on the Chrome Web Store receives fixes.

## Scope

In scope:

- The extension in this repository (popup, side panel, content script,
  service worker, privacy page)
- The `analyze-job` and `resume-feedback` Supabase Edge Functions in
  `supabase/functions`

Out of scope:

- The job boards ApplyWise reads, OpenAI, Supabase and Chrome themselves
- Problems that need a compromised computer or browser profile
- Missing rate limits beyond what `docs/SECURITY-REVIEW.md` already lists as
  accepted risks

How ApplyWise handles data and the risks it accepts are described in
[`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md) and
[`PRIVACY.md`](PRIVACY.md).
