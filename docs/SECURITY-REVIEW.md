# Security and privacy review

Reviewed: December 19, 2026, for version 0.1.0, before the first Chrome Web Store
release (Milestone 7, Part 7.3). Version 1.0.0, the first store release, is the
local-only build: it has no backend, so the AI path below is not part of it.

This review covers the extension, the two Supabase Edge Functions it can call,
and the build and test setup. It lists what ApplyWise handles, how each risk is
dealt with, what this review changed, and the risks that remain on purpose.
The plain-language summary for users is [`PRIVACY.md`](../PRIVACY.md); how to
report a problem is in [`SECURITY.md`](../SECURITY.md).

## What ApplyWise handles

| Data | Where it comes from | Where it lives | Leaves the browser? |
| --- | --- | --- | --- |
| Job posting text, title, company, location, form question labels | The tab you scan | Last scan in `chrome.storage.local`; saved jobs in IndexedDB | Only if you turn on AI job analysis: the posting text and form labels, with emails and phone numbers removed |
| Profile (degree, GPA, skills, work authorization, ...) | You type it | `chrome.storage.local` | Never |
| Resumes (original file and extracted text) | You upload them | IndexedDB | Only if you ask for AI resume feedback, after you preview and confirm exactly what is sent |
| Saved jobs, statuses, notes, checklist | You | IndexedDB | Never (CSV export is made in the browser) |
| AI results | The backend | IndexedDB cache, 7 days | No |

There are no accounts, no analytics, no ads and no remote logging. The
`supabase/migrations` schema is a planned design and is not used.

## How the page reader works

- The content script is injected only when you scan (the `activeTab` grant
  from clicking the toolbar icon), or on platforms where you granted optional
  site access in Settings. No host access is requested at install.
- It reads the page and returns a snapshot. `scanTab`
  (`src/services/scan.ts`) validates every snapshot with
  `PageSnapshotSchema.parse` before using it, so a page can't hand the
  extension unexpected shapes.
- The only other message a page context can send is the "navigated" notice.
  `use-scan.ts` accepts it only if `isNavigatedMessage` matches and it came
  from a tab (`sender.tab`). The manifest has no `externally_connectable`, so
  websites and other extensions can't message ApplyWise at all.
- Page text is rendered as React text, never as HTML.

## Permissions

`storage`, `sidePanel`, `activeTab`, `scripting`, plus optional host access
for the five supported job platforms (`src/services/permissions.ts`),
requested only from Settings. The test build (`dist-e2e/`) adds
`<all_urls>` because automated tests can't click the toolbar icon; the
production build never does, and `src/manifest.test.ts` checks this.

## Content Security Policy

Built extensions set an explicit policy for their pages
(`extensionPagesCsp` in `manifest.config.ts`):

```
script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self' <backend origin>
```

- Only the extension's own scripts can run. There is no remote code, no
  `eval`, and no CDN script.
- Pages can send requests only to the extension itself and the configured
  Supabase origin (which must be `https`). The production build without a
  backend gets `connect-src 'self'`.
- The development server is left without the policy so live reloading works.
- `e2e/security.spec.ts` checks that a request from the side panel to an
  outside host is blocked while the backend is reachable.

## Changes made in this review

1. **Web addresses only.** Job links are accepted only as `http` or `https`
   (`WebUrlSchema` in `src/domain/url.ts`) when a page is read, when a job
   is saved, and when a link is opened (`openWebUrl` in
   `src/services/tabs.ts`). A page whose canonical link is `javascript:` or
   `file:` falls back to the page's own address. Before, a hostile page could
   have stored a `javascript:` link that "Open posting" would later open.
2. **Inert HTML parsing.** The description in a posting's JSON-LD is HTML.
   It used to be parsed with `innerHTML` on an element of the live page,
   which fetched images in it (a tracker could see the visit) and could fire
   their event handlers in the page. `htmlToFragment`
   (`src/extraction/dom/text.ts`) now parses it in a separate `DOMParser`
   document that loads nothing and runs nothing. `e2e/security.spec.ts`
   proves a tracker image in the description is never requested; it failed
   with the old code.
3. **Hardened job analysis backend.** `analyze-job` now uses the same request
   checks as `resume-feedback` (`supabase/functions/_shared/http.ts`):
   - an origin allowlist (`ALLOWED_ORIGINS`), answering other origins with 403
   - a per-client rate limit (`ANALYZE_RATE_LIMIT`, default 30 per 10 minutes)
   - a 1 MB body cap, checked before and after reading (413)
   - a strict request schema that rejects unknown fields; errors name the
     failing fields but never echo their values (400)
   - a 45-second timeout on the OpenAI call (504)
   - logs with fixed messages and status codes only, never posting or model
     text

   Both functions also send `store: false`, so OpenAI doesn't keep the
   responses for later retrieval.
4. **Dependencies.** Vite was updated to 8.3.8 to fix the advisories it had.
   `npm audit --omit=dev` (the code that ships) reports 0 vulnerabilities.
5. **Explicit CSP**, described above.
6. **A privacy policy** in plain language (`PRIVACY.md`), bundled into the
   extension and linked from the consent screen and from Settings. It is
   rendered by a small Markdown reader (`src/lib/markdown.tsx`) that builds
   React elements only and shows any link that isn't a web address as plain
   text.

## Storage and deletion

Everything is stored in this browser profile: `chrome.storage.local` and the
`applywise` IndexedDB database. **Delete all local data** in Settings
(`deleteAllLocalData` in `src/services/data-deletion.ts`) clears
`chrome.storage.local`, deletes the whole IndexedDB database (resume files
included) and resets the in-memory state. Uninstalling the extension removes
both as well.

## AI path

AI is off until you turn it on in Settings, and each feature says what it
sends. The extension never holds an OpenAI key; it calls the Edge Functions,
which hold the key as a Supabase secret. Job analysis sends the posting only
(`buildAnalyzeRequest`, with emails and phone numbers removed and sizes
capped), never the profile or resumes. Resume feedback sends one resume
version and one posting, only after you see a preview and confirm. Answers
are validated against a strict schema on both sides, and the extension keeps
only claims whose quote appears in the posting. The AI path is tested
against a fake backend only and has not yet been verified against the live
service.

## Accepted risks

- **Rate limits are per instance.** The limiter lives in each Edge Function
  instance's memory, so a client spread across instances gets more than the
  limit. It stops one client from hammering one instance; a global limit
  would need shared storage. OpenAI spending limits are the backstop.
- **Origin checks are not authentication.** `ALLOWED_ORIGINS` stops other
  websites from calling the functions from a browser, but a script outside a
  browser can send any `Origin` header. The rate limit and body cap bound
  what such a caller can cost.
- **Open CORS without `ALLOWED_ORIGINS`.** If the secret isn't set the
  functions accept any origin. This is for local development; deployment
  must set it (see below).
- **Build-time advisory.** `npm audit` reports 4 moderate advisories in
  `css-what`, reached through `@crxjs/vite-plugin` → `node-html-parser`. It
  runs only at build time on our own HTML, never in the extension. The only
  fix offered downgrades the plugin to an older major version, so it is
  accepted until the plugin updates.
- **The page reader is detectable.** The content script is listed in
  `web_accessible_resources` (the build plugin adds this so it can load the
  script into a tab), so a website could check whether ApplyWise is
  installed by requesting that file. It learns nothing else.
- **URL polling.** While injected, the content script checks the page's
  address once a second to notice single-page navigation. It sends only the
  new address to the extension, and only when it changes.

## Deploying the backend

For both `analyze-job` and `resume-feedback`:

```bash
supabase secrets set OPENAI_API_KEY=sk-...
supabase secrets set ALLOWED_ORIGINS=chrome-extension://<extension id>
```

Use the extension ID the Chrome Web Store assigns. Set a monthly spending
limit on the OpenAI account. `ANALYZE_RATE_LIMIT`, `FEEDBACK_RATE_LIMIT` and
`OPENAI_MODEL` are optional.

## How this is tested

- Unit tests: URL schemes (`src/domain/url.test.ts`), opening links
  (`src/services/tabs.test.ts`), inert parsing
  (`src/extraction/dom/text.test.ts`), the Markdown reader
  (`src/lib/markdown.test.tsx`), the manifest and its CSP
  (`src/manifest.test.ts`), and both Edge Function handlers
  (`supabase/functions/_shared/*.test.ts`).
- Browser tests: `e2e/security.spec.ts` (tracker image, CSP, privacy policy
  links) and the accessibility check of the privacy page in
  `e2e/accessibility.spec.ts`.
