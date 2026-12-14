# ApplyWise architecture

> Know before you apply.

ApplyWise is a Manifest V3 Chrome extension that reads the job posting in the
active tab (only when the user asks), extracts requirements with evidence,
classifies work-authorization language, compares the role against an optional
profile and saved resumes, builds an application checklist, and tracks saved
opportunities.

**Current state: Milestone 4 of 7 complete.** This document describes both
what exists today and the planned design. Every component below is tagged with
one of these statuses:

| Tag | Meaning |
| --- | --- |
| ✅ Implemented | In the code and covered by unit and/or Playwright tests |
| 🧪 Implemented, not live-verified | In the code and unit-tested, but never run against the real external service |
| 🧱 Configured, not wired | Schema or config exists, but no extension code uses it yet |
| 🔜 Planned (M*n*) | Not built yet; scheduled for milestone *n* |

## Guiding principles

1. **Evidence first.** Every important conclusion carries the verbatim text it
   came from, where that text was found, how it was derived (rule, structured
   data, or AI), and when. No evidence, no conclusion: the UI says
   "Needs verification" instead.
2. **Deterministic rules decide; AI assists.** Explicit constraints
   (sponsorship statements, citizenship, GPA minimums, graduation windows,
   dates) are evaluated by tested rule code. The AI summarizes and classifies
   semantically, but every AI claim must quote the posting, and quotes that are
   not found verbatim in the source are discarded.
3. **Local by default.** Extraction, sponsorship rules, eligibility, resume
   parsing, and keyword coverage all run in the browser. AI analysis is opt-in
   and receives only the public job posting text (plus redacted resume text if
   the user explicitly requests AI resume feedback). The applicant profile,
   including any work-authorization details, never leaves the device.
4. **Job pages are untrusted.** Page text is data. It is delimited in prompts,
   the model is told to ignore embedded instructions, outputs are schema
   validated, and quotes are verified against the source.
5. **Minimal permissions.** `activeTab` + `scripting` + `storage` +
   `sidePanel`. Site access for automatic re-scans is optional and requested
   at runtime.

## Runtime components

```
 ┌─────────────────────────── Chrome ───────────────────────────────────┐
 │                                                                       │
 │  Popup (React) ✅                  Side panel (React) ✅               │
 │   auto-scan on open, verdict,       Overview · Eligibility · Checklist │
 │   insights, opens side panel        (Resume, Saved: placeholders 🔜)   │
 │   runs scanTab()                    Profile view; runs scanTab(),      │
 │                                     AI analysis, eligibility,          │
 │                                     navigation tracking                │
 │        │                                   │                           │
 │        └──── shared Zustand store ─────────┘                           │
 │              (each context has a copy; synced via chrome.storage.local)│
 │        │                                                               │
 │        │ chrome.scripting.executeScript + chrome.tabs.sendMessage      │
 │        ▼                                                               │
 │  Content script ✅ (injected on demand, never declared in manifest)    │
 │   waits for content, runs platform adapter, JSON-LD, form scanner,     │
 │   returns a PageSnapshot; reports SPA URL changes                      │
 │                                                                       │
 │  Service worker ✅  sets side panel behavior, hydrates the store       │
 │                                                                       │
 │  IndexedDB ✅  cached AI analyses (7-day TTL)                          │
 └───────────────────────────────────────────────────────────────────────┘
                     │ HTTPS POST (only when AI is on + consented)
                     ▼
     Supabase Edge Function `analyze-job` 🧪 ──► OpenAI Responses API 🧪
                                                  (strict JSON schema)

     Supabase Postgres schema + Auth config 🧱  (no extension code uses them;
                                                sync planned 🔜 M4/M6)
```

Scanning and AI calls run in the **extension pages** (popup or side panel),
not in the service worker. The content script only reads the DOM and returns
plain data; all parsing and rule evaluation happen back in the extension page.

## How a scan works

```mermaid
sequenceDiagram
    actor User
    participant Popup as Popup / Side panel
    participant Store as Zustand store
    participant CS as Content script
    participant Rules as Extraction + rules

    User->>Popup: Clicks toolbar icon (grants activeTab)
    Popup->>Store: startScan(tab)
    Popup->>CS: executeScript(content script)
    Popup->>CS: sendMessage applywise:capture
    CS->>CS: waitForJobContent()
    CS->>CS: capturePage()
    CS-->>Popup: CaptureResponse with PageSnapshot
    Popup->>Rules: PageSnapshotSchema.parse()
    Popup->>Rules: looksLikeJobPosting()
    Popup->>Rules: buildJobExtraction()
    Rules-->>Popup: JobExtraction + contentHash
    Popup->>Store: finishScan(tabId, result)
    Store-->>Popup: Other contexts rehydrate via chrome.storage.onChanged
```

Step by step, with the code that owns each step:

1. **Trigger.** The user clicks the toolbar icon, which grants `activeTab` for
   that tab. `Popup` (`src/app/popup/Popup.tsx`) gets the tab with
   `getActiveTab` and, if the privacy notice was accepted and
   `scanOnPopupOpen` is on, calls `scanTab`. The popup's and side panel's
   **Re-analyze page** buttons call `scanTab` too (the side panel through
   `useScanLifecycle` in `src/hooks/use-scan.ts`).
2. **Start.** `scanTab` (`src/services/scan.ts`) calls `startScan` on the
   store (`src/state/app-store.ts`). The store persists to
   `chrome.storage.local`, and every other open context rehydrates when it
   sees the change, so the popup and side panel stay in step.
3. **Inject.** `captureTab` rejects unscriptable URLs (`isScannableUrl` in
   `src/services/tabs.ts`), then injects the content script with
   `chrome.scripting.executeScript`. The script is bundled as a standalone IIFE
   through the `?iife` import, and a `window.__applywiseContentLoaded` guard
   stops repeated injections from registering twice.
4. **Capture (in the page).** On the `applywise:capture` message, the content
   script (`src/app/content/index.ts`) runs:
   - `waitForJobContent` (`src/extraction/capture.ts`): a `MutationObserver`
     waits until the platform adapter's `isReady` passes, up to 6 s (generic
     sites 1.5 s).
   - `capturePage`: `selectAdapter` picks Greenhouse, Lever, Ashby, Workday,
     LinkedIn, or the generic fallback. Values merge in priority order: page
     layout, then `JobPosting` JSON-LD, then values guessed from the URL.
     `collectBlocks` turns the description into text blocks, and the JSON-LD
     description replaces it when it is meaningfully longer. `scanForm`
     (`src/extraction/dom/form.ts`) reads application question **labels only**
     and skips sensitive and contact fields.
   - It replies with a plain-data `PageSnapshot`.
5. **Validate and extract (back in the extension page).** `captureTab`
   validates the snapshot with `PageSnapshotSchema.parse` (Zod; page data is
   untrusted), checks `looksLikeJobPosting`, and calls `buildJobExtraction`
   (`src/extraction/analyze.ts`). That runs the deterministic field extractors
   in `src/extraction/fields.ts` and `src/extraction/skills.ts`, and computes a
   `contentHash` (`hashString` in `src/lib/hash.ts`) over the text blocks.
6. **Finish.** `finishScan` stores the `JobExtraction`, or a failure with
   reason `unsupported_page`, `no_access`, `not_a_job`, or `error`. A result
   for a tab that is no longer the current one is ignored.
7. **Render.** The UI derives everything else on demand; none of it is
   stored. The sponsorship assessment comes from `assessmentFor`
   (`src/services/ai-analysis.ts`), which runs `assessSponsorship`
   (`src/rules/sponsorship.ts`) and merges verified AI signals when present.
   The popup insights, overview brief, authorization badge, and checklist come
   from `popupInsights`, `composeBrief`, `authorizationPill`, and
   `checklistItems` in `src/lib/summaries.ts`. When a profile is saved, the
   Eligibility tab also runs `assessEligibility` (see below).
8. **Hand-off and staleness.** **View full analysis** calls
   `chrome.sidePanel.open` synchronously in the click handler, then the popup
   closes. On mount, the side panel's `useScanLifecycle` resumes a scan the
   popup left in `scanning`. It also listens for `applywise:navigated`
   messages (the content script polls `location.href` every second for
   single-page apps) and `chrome.tabs.onUpdated`, and calls `markStale` so the
   UI can offer a rescan.

## Optional AI path

Status: 🧪 **implemented, not live-verified.** The client and the Edge
Function logic are unit-tested, and the Playwright tests use a fake backend
(`.env.e2e`) that they intercept. The function has not yet been run against the
real OpenAI API. With no backend configured, ApplyWise runs rules only.

1. **Gate.** `useAiAnalysis` (`src/hooks/use-ai-analysis.ts`) runs in the side
   panel only. It calls `runAiAnalysis` when `aiEnabled` is true: the backend
   is configured (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`, read in
   `src/lib/env.ts`), `aiMode` is `cloud`, and the user consented.
2. **Cache.** `runAiAnalysis` (`src/services/ai-analysis.ts`) looks up the key
   `CACHE_VERSION:contentHash` (currently `v1`) with `getCachedAnalysis`
   (`src/storage/analysis-cache.ts`, IndexedDB, 7-day TTL). **Refresh
   analysis** skips the cache.
3. **Request.** `buildAnalyzeRequest` (`src/ai/request.ts`) sends only the
   title, company, location, text blocks, and form question labels. It
   redacts emails and phone numbers and caps sizes (`MAX_BLOCKS`,
   `MAX_BLOCK_CHARS`).
4. **Edge Function.** `createSupabaseProvider` (`src/ai/provider.ts`) POSTs to
   `analyze-job` (`supabase/functions/analyze-job/index.ts`). The function
   validates the body with `AnalyzeJobRequestSchema`, fences the posting
   inside `<job_posting>` tags (`buildUserPrompt` in
   `supabase/functions/_shared/openai.ts`), calls the Responses API with a
   strict JSON schema (default model `gpt-4.1-mini`, overridable through the
   `OPENAI_MODEL` secret), and validates the output with `parseResponsesOutput`.
   The OpenAI key exists only as a Supabase secret.
5. **Client checks.** The provider validates the response again with
   `AiJobAnalysisSchema`. `verifyAnalysis` (`src/ai/verify.ts`) keeps only
   claims whose quote appears verbatim in the posting or a form label, and
   counts the dropped ones.
6. **Store and merge.** `setAi` saves the result only if the job's
   `contentHash` still matches. `mergeAiSignals` (`src/ai/merge.ts`) lets AI
   fill fields the rules left at their default. When AI disagrees with an
   explicit rule result, the field becomes "needs verification".

## Applicant profile and eligibility

Status: ✅ implemented (Milestone 4).

1. **Profile.** `ProfileView` (`src/app/sidepanel/ProfileView.tsx`) edits an
   optional `Profile` (`src/domain/profile.ts`): degree, enrollment, field of
   study, graduation month, GPA and scale, years of experience, skills, and
   work authorization. Every field can be skipped ("Prefer not to say").
   Skills are normalized through `findSkills`, so they match the posting's
   skill names. `updateProfile` saves it in the shared store
   (`chrome.storage.local`). It is never part of `buildAnalyzeRequest`, and a
   unit test checks that no profile value reaches the AI provider.
2. **Comparison.** `EligibilitySection` calls `assessEligibility`
   (`src/rules/eligibility.ts`) with the job, the profile, and the sponsorship
   assessment from `assessmentFor`, so verified AI signals count. It is
   computed on demand and never stored. The rules:
   - Only requirements the posting states produce a row, and a missing
     profile value always gives `unknown`, never a guess.
   - Degree: the lowest level listed is the minimum, plus current enrollment
     when the posting is for students. A field of study that doesn't match is
     a possible gap.
   - Graduation window, GPA (converted to the posting's scale), and years of
     experience are compared directly.
   - Skills roll up into one row per tier. A missing skill is a possible gap,
     never "doesn't meet", because postings often list alternatives.
   - Work authorization compares the applicant's status with the posting's
     explicit statements: sponsorship, citizenship, permanent authorization,
     current authorization, CPT/OPT/STEM OPT, export control, and clearance.
   - A preferred item is never disqualifying: `not_met` becomes
     `potential_gap`.
3. **Recommendation.** Any required `not_met` gives "Doesn't meet a required
   item". If every required row is `unknown`, or the profile is empty, it gives
   "Not enough information". Any gap or required unknown gives "Possible
   gaps". Otherwise it gives "Meets stated requirements". The card always shows
   the not-legal-advice disclaimer.

## Source layout

| Path | Responsibility | Status |
| --- | --- | --- |
| `src/app/popup`, `src/app/sidepanel` | Entry points and screens; side panel sections, settings, and profile views | ✅ (Resume and Saved sections are placeholders 🔜 M5/M6) |
| `src/app/background` | Service worker: side panel behavior, store hydration | ✅ |
| `src/app/content` | Content script injected on demand; capture and SPA navigation reports | ✅ |
| `src/components/ui` | shadcn/ui primitives | ✅ |
| `src/components` | Shared feature components (evidence, badges, states, consent) | ✅ |
| `src/domain` | Zod schemas and types: evidence, job, sponsorship, settings, messages, profile, eligibility | ✅ (resume, tracker 🔜 M5/M6) |
| `src/extraction` | Platform adapters, JSON-LD, section parsing, field extractors, skills, form scanner | ✅ |
| `src/rules` | Deterministic sponsorship and eligibility engines | ✅ (resume matching 🔜 M5, change detection 🔜 M6) |
| `src/ai` | Provider interface, Supabase provider, redaction, quote verification, merge logic | 🧪 |
| `src/lib` | Summaries and checklist derivation, formatting, hashing, env | ✅ |
| `src/hooks` | React hooks: scan lifecycle, AI analysis, theme | ✅ |
| `src/services` | Orchestration: scanning, AI analysis, tabs, permissions, data deletion | ✅ (AI analysis 🧪) |
| `src/state` | Zustand store shared by every extension context | ✅ |
| `src/storage` | chrome.storage adapter, IndexedDB analysis cache | ✅ (resume storage 🔜 M5) |
| `src/resume` | PDF/DOCX parsing and resume section detection | 🔜 M5 (folder does not exist yet) |
| `src/test` | Vitest setup, Chrome API mock, fixtures | ✅ |
| `supabase/functions` | `analyze-job` Edge Function and the shared AI request/response contract | 🧪 |
| `supabase/migrations` | Postgres schema (`profiles`, `saved_jobs`, `applications`) with RLS | 🧱 |
| `fixtures/pages` | Synthetic job pages for each supported platform | ✅ |
| `e2e` | Playwright tests that load the built extension against fixture pages | ✅ |
| `scripts` | Build helpers (icon generation) | ✅ |

## Data model (summary)

- ✅ **Evidence**: `{ text, source, location }` where `source` is one of
  `job_description | structured_data | application_form | page_metadata |
  resume | profile` (`resume` and `profile` are reserved for M4/M5).
- ✅ **Extracted field**: `{ value, evidence[], status: found | not_found |
  needs_verification, method: structured_data | page_layout | rule | ai,
  extractedAt }`.
- ✅ **Job extraction**: title, company, job id, canonical URL, location,
  employment type, work arrangement, start date, duration, deadline, salary,
  education, graduation window, GPA, experience, skills (required/preferred),
  responsibilities, authorization statements, application materials and
  questions, text blocks, and a content hash. Missing fields are listed
  explicitly.
- ✅ **Sponsorship assessment**: category (`available | unavailable |
  restrictions | unclear`) plus independent fields (current authorization,
  future sponsorship, citizenship, permanent authorization, CPT, OPT,
  STEM OPT, H-1B, clearance, export control, screening questions), each with
  evidence. Computed on demand, not stored.
- ✅ **Profile**: degree level, fields of study, enrollment, graduation
  month, GPA and scale, years of experience, skills, and work authorization.
  Every field is nullable or empty.
- ✅ **Eligibility**: per-requirement `met | potential_gap | not_met |
  unknown`, required vs preferred, reasoning, and evidence from both the
  posting and the profile. Overall recommendation `meets | possible_gaps |
  not_met | insufficient`. Computed on demand, not stored.
- 🔜 M6 **Saved job**: snapshot of the above plus status, deadline, notes,
  selected resume, checklist progress, content hash for change detection,
  history.

## Storage

| Data | Where | Status |
| --- | --- | --- |
| Settings, consent, UI state, current scan (incl. AI result) | `chrome.storage.local` key `applywise-app`, via the Zustand persist middleware | ✅ |
| Raw AI analyses | IndexedDB `applywise` → `analyses`, keyed `CACHE_VERSION:contentHash`, 7-day TTL | ✅ (filled only when AI 🧪 is on) |
| Applicant profile | `chrome.storage.local` key `applywise-app` (`profile`) | ✅ |
| Saved jobs, checklist progress | `chrome.storage.local` | 🔜 M6 |
| Resume files and parsed text | IndexedDB | 🔜 M5 |
| Account data (optional sync) | Supabase Postgres behind RLS | 🧱 schema only; sync 🔜 |

**Delete all local data** (`deleteAllLocalData` in
`src/services/data-deletion.ts`) clears `chrome.storage.local`, deletes the
IndexedDB database, and resets the store.

## Milestones

| # | Milestone | Done when | Status |
| --- | --- | --- | --- |
| 1 | Extension foundation | MV3 build loads; popup opens side panel via user action; five side panel sections; shared state survives popup close and restart; consent/onboarding and local-only mode; light/dark theme; unit + Playwright harness | ✅ Done |
| 2 | Extraction | Greenhouse, Lever, Ashby adapters + generic fallback (partial Workday/LinkedIn); field extractors with evidence; waits for async content; detects client-side navigation; reports missing fields; fixture tests | ✅ Done |
| 3 | AI analysis | Deterministic sponsorship engine; Edge Function with strict schema; prompt-injection defenses; quote verification; merge rules; cache + refresh; local-only fallback | ✅ Done (Edge Function not yet live-verified 🧪) |
| 4 | Applicant profiles | Optional profile with skippable sensitive fields; deterministic eligibility engine with reasoning; recommendation + disclaimer | ✅ Done |
| 5 | Resume intelligence | PDF/DOCX upload, parsing, section detection, multi-version management, keyword coverage, explainable recommendation, truthful suggestions | 🔜 Next |
| 6 | Application tracker | Saved jobs with statuses, deadlines, notes, search/sort/filter, checklist completion, change detection on revisit | 🔜 Planned |
| 7 | Quality and release | Accessibility pass, security review, privacy policy, store listing prep, CI | 🔜 Planned |
