# ApplyWise architecture

> Know before you apply.

ApplyWise is a Manifest V3 Chrome extension that reads the job posting in the
active tab (only when the user asks), extracts requirements with evidence,
classifies work-authorization language, compares the role against an optional
profile and saved resumes, builds an application checklist, and tracks saved
opportunities.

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
 ┌────────────── Chrome ─────────────────────────────────────────────┐
 │  Popup (React)            Side panel (React)                       │
 │   quick verdict            Overview · Eligibility · Resume ·        │
 │   Open Full Analysis       Checklist · Saved Jobs                   │
 │        │   shared Zustand store (chrome.storage.local, synced)  │   │
 │        └───────────────┬────────────────────────────────────────┘   │
 │                        ▼                                            │
 │              services/ (scan → rules → AI → merge → cache)          │
 │        │ chrome.scripting.executeScript (user-initiated)            │
 │        ▼                                                            │
 │  Content script (injected on demand)                                │
 │   extraction/ adapters: Greenhouse · Lever · Ashby · Workday ·      │
 │   LinkedIn · generic fallback; form scanner (labels only)           │
 │                                                                     │
 │  Service worker: install defaults, context menu, tab tracking      │
 └─────────────────────────────────────────────────────────────────────┘
                         │ HTTPS (opt-in AI only)
                         ▼
          Supabase Edge Function `analyze-job` ──► OpenAI (Responses API,
          strict JSON schema)        │
                                     ▼
          Supabase Postgres + Auth (optional sync, RLS per user)
```

## Source layout

| Path | Responsibility |
| --- | --- |
| `src/app/popup`, `src/app/sidepanel` | Entry points and screens |
| `src/app/background` | Service worker |
| `src/app/content` | Content script injected on demand; runs extraction |
| `src/components/ui` | shadcn/ui primitives |
| `src/components` | Shared feature components (evidence, badges, states) |
| `src/domain` | Zod schemas and types: evidence, job, sponsorship, profile, eligibility, resume, checklist, tracker |
| `src/extraction` | Platform adapters, JSON-LD, section parsing, field extractors, form scanner |
| `src/rules` | Deterministic engines: sponsorship, eligibility, checklist, resume matching, change detection |
| `src/ai` | Provider interface, Supabase provider, redaction, quote verification, merge logic |
| `src/resume` | PDF/DOCX parsing and resume section detection |
| `src/storage` | chrome.storage adapter, IndexedDB repositories, analysis cache |
| `src/state` | Zustand store shared by every extension context |
| `src/services` | Orchestration: scanning tabs, running analyses, permissions |
| `supabase/functions` | Edge Function and the AI request/response contract |
| `supabase/migrations` | Postgres schema with row level security |
| `e2e` | Playwright tests that load the built extension against fixture pages |

## Data model (summary)

- **Evidence**: `{ text, source, location }` where `source` is one of
  `job_description | structured_data | application_form | page_metadata |
  resume | profile`.
- **Extracted field**: `{ value, evidence[], status: found | not_found |
  needs_verification, method: rule | structured_data | ai, extractedAt }`.
- **Job extraction**: title, company, job id, canonical URL, location,
  employment type, work arrangement, start date, duration, deadline, salary,
  education, graduation window, GPA, experience, skills (required/preferred),
  responsibilities, authorization statements, application materials and
  questions. Missing fields are listed explicitly.
- **Sponsorship assessment**: category (`available | unavailable |
  restrictions | unclear`) plus independent fields (current authorization,
  future sponsorship, citizenship, permanent authorization, CPT, OPT,
  STEM OPT, H-1B, clearance, screening questions), each with evidence.
- **Eligibility**: per-requirement `met | potential_gap | not_met | unknown`,
  mandatory vs preferred, reasoning and evidence, overall recommendation.
- **Saved job**: snapshot of the above plus status, deadline, notes, selected
  resume, checklist progress, content hash for change detection, history.

## Storage

| Data | Where | Why |
| --- | --- | --- |
| Preferences, profile, saved jobs, checklist progress, current analysis id | `chrome.storage.local` via Zustand | Shared by popup, side panel, service worker; survives restarts |
| Resume files and parsed text | IndexedDB | Large binary data stays local |
| Analysis results | IndexedDB cache keyed by content hash | Avoid repeat AI calls; refresh on demand |
| Account data (optional) | Supabase Postgres | Cross-device sync behind RLS |

## Milestones

| # | Milestone | Done when |
| --- | --- | --- |
| 1 | Extension foundation | MV3 build loads; popup opens side panel via user action; five side panel sections; shared state survives popup close and restart; consent/onboarding and local-only mode; light/dark theme; unit + Playwright harness |
| 2 | Extraction | Greenhouse, Lever, Ashby adapters + generic fallback (partial Workday/LinkedIn); field extractors with evidence; waits for async content; detects client-side navigation; reports missing fields; fixture tests |
| 3 | AI analysis | Deterministic sponsorship engine; Edge Function with strict schema; prompt-injection defenses; quote verification; merge rules; cache + refresh; local-only fallback |
| 4 | Applicant profiles | Optional profile with skippable sensitive fields; deterministic eligibility engine with reasoning; recommendation + disclaimer |
| 5 | Resume intelligence | PDF/DOCX upload, parsing, section detection, multi-version management, keyword coverage, explainable recommendation, truthful suggestions |
| 6 | Application tracker | Saved jobs with statuses, deadlines, notes, search/sort/filter, checklist completion, change detection on revisit |
| 7 | Quality and release | Accessibility pass, security review, privacy policy, store listing prep, CI |
