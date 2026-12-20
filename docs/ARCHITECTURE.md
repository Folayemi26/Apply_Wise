# ApplyWise architecture

> Know before you apply.

ApplyWise is a Manifest V3 Chrome extension that reads the job posting in the
active tab (only when the user asks), extracts requirements with evidence,
classifies work-authorization language, compares the role against an optional
profile and saved resumes, builds an application checklist, and tracks saved
opportunities.

**Current state: milestones 1 to 7 are complete, and milestone 8 (extraction
accuracy) is in progress. Version 1.0.0 is ready for the
Chrome Web Store as a local-only build (see [Release build](#release-build)),
with automated checks on GitHub, accessibility (WCAG 2.2 AA, see
[`docs/ACCESSIBILITY.md`](ACCESSIBILITY.md)), and a security and privacy review
(see [`docs/SECURITY-REVIEW.md`](SECURITY-REVIEW.md)). Submitting it is the
owner's step ([`docs/RELEASE-CHECKLIST.md`](RELEASE-CHECKLIST.md)).** This document describes both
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
   parsing, keyword coverage, version recommendation, and suggestions all run
   in the browser and work offline. Cloud AI is opt-in. Job analysis receives
   only the public job posting text. AI resume feedback (🧪) sends one resume
   version's redacted text and the posting, only after the user previews the
   exact payload and presses Send. The applicant profile, including any
   work-authorization details, never leaves the device.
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
 │   insights, save, side panel        Resume ✅ · Saved ✅ (tracker)     │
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
 │  IndexedDB ✅  `applywise` v3: AI cache, resumes, saved jobs           │
 │  pdf.js worker ✅  bundled module worker, started per PDF upload      │
 └───────────────────────────────────────────────────────────────────────┘
                     │ HTTPS POST (only when AI is on + consented)
                     ▼
     Supabase Edge Function `analyze-job` 🧪 ──► OpenAI Responses API 🧪
     Supabase Edge Function `resume-feedback` 🧪 ─┘ (strict JSON schema)
       (resume feedback: only after preview + Send)

     Supabase Postgres schema + Auth config 🧱  (no extension code uses them;
                                                sync not yet scheduled)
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
     and skips sensitive and contact fields. Each question is required when it
     carries a mark (a required attribute, `*` or `✱` at the end of its label, a
     marker element, or a required class on its label). On a form that marks any
     field, an unmarked question is not required. Self-identification questions
     (gender, ethnicity, veteran status, disability) and questions under a
     voluntary heading are not required unless marked. Otherwise the level is
     unclear.
   - It replies with a plain-data `PageSnapshot`.
5. **Validate and extract (back in the extension page).** `captureTab`
   validates the snapshot with `PageSnapshotSchema.parse` (Zod; page data is
   untrusted), checks `looksLikeJobPosting`, and calls `buildJobExtraction`
   (`src/extraction/analyze.ts`). That decides each block's section with
   `readSections` (see [Finding requirements](#finding-requirements)), runs the deterministic field extractors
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

## Finding requirements

Postings label requirements in many ways, or not at all. `readSections`
(`src/extraction/requirements.ts`) decides each text block's section in this order:

1. **Headings that name a section** keep it (`classifySection` in
   `src/extraction/sections.ts`): "Requirements", "Qualifications", "About you",
   "What you bring", "Your background", "Required", "Education", and so on.
   "What's in it for you" is benefits, "Ideally" is preferred, and "You will
   need" is a requirement while "You will build" is a duty. A heading equal to
   the job title is ignored, so a title like "Customer Experience Specialist"
   never makes the text below it read as experience.
2. **Lines that act as headings** count as headings: a short line with no
   sentence ending right before a list ("For you"), a label ending in a colon
   (often bold, with line-break bullets after it), and an inline label that
   opens a paragraph ("Requirements: Python and SQL."). A line before a list
   covers just that list.
3. **Headings that don't say** are read from the wording of their items.
   `readItem` reads each item as a requirement ("2+ years of experience…",
   "Bachelor's degree…", "Comfortable with…"), a bare skill ("React and
   TypeScript"), a duty ("Build…", "You will…"), a benefit (insurance, PTO), or
   neutral. Under "For you", "You", or "About you" a list is the candidate's
   unless duties or perks outnumber the requirement items. Under any other
   heading, or none, a list counts as requirements only when at least half its
   items are worded as requirements and 60% are requirements or skills; a list
   of tools alone ("Tech stack") doesn't count. Lists of duties or perks are
   read as responsibilities or benefits. Only the list is read this way; the
   paragraphs around it keep their heading's section.
4. **Sentences that state a requirement** in other paragraphs
   (`statesRequirement`: "Candidates must have…", "You'll need at least 3
   years…", "The ideal candidate has…", "Experience with Python is a plus.")
   become requirements one by one. Equal-opportunity text, "no experience
   required", application logistics, and duties are skipped, and work
   authorization is left to the sponsorship and eligibility checks so it isn't
   listed twice.

Every requirement keeps its verbatim quote. The evidence location says how it
was found, for example *Section "Requirements"* for a named heading, *Section
"For you" (read as requirements from its wording)*, *Section "About the role"
(requirement wording)* for a sentence, or *Page content (no requirements
heading; read from its wording)* (`requirementLocation`). "Preferred", "a plus", "nice to have", and "Nice to have:"
labels still make an item preferred. `src/extraction/baseline.test.ts` locks
what the original fixture postings produce, so this reading only adds to
postings that were read badly; `fixtures/pages/requirements` holds a posting
for each style above.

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
   accepts only origins in the `ALLOWED_ORIGINS` secret, rate-limits each
   client, caps the body at 1 MB, and validates it with the strict
   `AnalyzeJobRequestSchema` (unknown fields are rejected). It fences the posting
   inside `<job_posting>` tags (`buildUserPrompt` in
   `supabase/functions/_shared/openai.ts`), calls the Responses API with a
   strict JSON schema (default model `gpt-4.1-mini`, overridable through the
   `OPENAI_MODEL` secret) with `store: false` and a 45-second timeout, and
   validates the output with `parseResponsesOutput`.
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

## Resume versions

Status: ✅ implemented (Milestone 5, part 5.1: upload, parsing, sections,
versions). Skill recognition, keyword coverage, version recommendation,
truthful suggestions, and AI resume feedback are below.

1. **Checks before reading.** `readResumeFile` (`src/resume/parse.ts`) refuses
   empty files and files over 5 MB, then identifies the format by its bytes
   (`sniffFormat`), not the file name: `%PDF-` is a PDF, a zip is a DOCX, an
   OLE container is an encrypted Word file (it holds `EncryptionInfo`) or an
   old .doc file, and anything else is unsupported. It also computes a SHA-256
   `contentHash` for duplicate detection.
2. **Reading PDFs.** `extractPdfInBrowser` (`src/resume/pdf-browser.ts`)
   starts pdf.js's worker, bundled into the extension through a Vite `?url`
   import, as a module `Worker` and hands pdf.js its port. If the worker can't
   start, the upload fails with a clear error; pdf.js's own main-thread
   fallback is never reached. A 30-second timeout stops runaway files.
   `extractPdfText` (`src/resume/pdf-text.ts`) reads the text layer of up to
   20 pages, never decodes images, and maps pdf.js errors: a password →
   `encrypted`, an invalid structure → `corrupted`.
3. **Reading DOCX.** `extractDocxText` (`src/resume/docx-text.ts`) uses
   mammoth's `extractRawText`. A zip without a Word document is
   `unsupported`; a damaged zip is `corrupted`.
4. **No text.** After `normalizeText`, fewer than 40 letters means the PDF is a
   scan or image (`no_text`); there is no OCR.
5. **Sections.** `detectSections` (`src/resume/sections.ts`) is conservative.
   A line starts a section only if the whole line, normalized, is a known
   heading name. Sentences and "Label: value" lines never count. Ambiguous or
   unknown headings ("Leadership Experience", "Research", and other capitalized
   lines once the resume's headings are capitalized) start an `other`
   section. Text before the first heading is `contact` only up to the last
   line with an email, phone number, or profile URL; everything else
   unclassified is `other`.
6. **Saving.** `addResume` (`src/storage/resumes.ts`) stores the original
   file and everything read from it as one record. The duplicate check (by
   `contentHash`), the 10-version limit, and the write share one transaction.
   A `QuotaExceededError` becomes a friendly `quota` error and the
   transaction is aborted, so nothing partial remains. `deleteResume` removes
   the record, and with it both the file and the text.
7. **UI.** `ResumeSection` uses `useResumes` (`src/hooks/use-resumes.ts`) to
   upload, list, rename, and delete versions. "What ApplyWise read" shows each
   section's kind, its heading, and its text. Errors are shown as `ResumeError`
   messages. Reading and analyzing a resume sends nothing over the network;
   browser tests record every request and check there are none. The only way
   resume text leaves the browser is AI resume feedback, below.

## Skill recognition

Status: ✅ implemented (Milestone 5, part 5.3a). Industry-agnostic and
extensible; no AI is needed for basic matching.

1. **Collections.** `src/skills/collections/` holds one `SkillCollection` per
   domain: `technology`, `general` (transferable skills), `finance`,
   `accounting`, `marketing`, `consulting`, `healthcare`, and `supply_chain`.
   Each skill has a standard name, aliases, optional case-insensitive
   phrases, and boundary rules. Every collection is always active, so no
   industry is chosen and one profile serves any posting. The sets are
   starters; adding a field is one new file listed in `COLLECTIONS`. A test
   fails if two skills share a name or a term.
2. **Normalization.** `canonicalSkill` maps a whole term to its standard name
   ignoring case, spacing, and hyphens (case-sensitive acronyms must be typed
   as written). Matching in text uses the same names, aliases, and phrases.
3. **Recognizers.** `SkillRecognizer` is the seam for matching:
   `dictionaryRecognizer` is the default and only one today, and
   `recognizeSkills` merges any recognizers in reading order without
   duplicates. A future contextual or AI-assisted recognizer can be added
   beside it; nothing basic depends on it. `findSkills` and
   `findSkillMatches` (re-exported from `src/extraction/skills.ts`) build on
   it, so postings, resumes, and the profile use identical rules.
4. **Unrecognized requirements.** `unrecognizedRequirements`
   (`src/resume/requirements.ts`) returns required or preferred
   qualifications that name no recognized skill and aren't wholly checked by
   other rules (education, graduation, GPA, authorization). They are quoted in
   the skills card for review and counted in the match card and the
   recommendation's reasons, never scored or dropped. Computed on demand; no schema change.
5. **Profile skills.** `parseProfileSkills` keeps entries in typed order:
   known skills become standard names, entries containing known skills keep
   those, and anything else is saved as typed (up to 60 characters).
   `isRecognizedSkill` lets the UI tag the rest **Unrecognized**; they are
   never matched against postings.

## Keyword coverage

Status: ✅ implemented (Milestone 5, part 5.2).

1. **Matching.** `findSkillMatches` (`src/skills`) finds every
   mention of a recognized skill with the same patterns `findSkills` uses for
   postings, so aliases ("JS" for JavaScript) and boundaries ("C" never
   matches "C-suite") are identical on both sides.
2. **Comparison.** `assessCoverage` (`src/resume/coverage.ts`) takes the
   posting's `skills` and one resume version. Each `required` or `preferred`
   skill is `found` or `missing`; `mentioned` skills are listed but never
   counted. A found skill quotes up to two resume lines (evidence source `resume`,
   located by section heading), ranking contact details last; every skill
   also carries the posting's own evidence. A posting with no recognized
   skills gives an explicit empty state, not "0 of 0". `KeywordCoverage`
   shows the found and missing skills as chips. It is computed on demand
   and never stored.
4. **Match rating** (Milestone 9, part 9.1). `matchScore`
   (`src/resume/match.ts`) turns the coverage counts into one rounded
   percentage, weighting required skills by `REQUIRED_WEIGHT` (2):
   (2 × required found + preferred found) ÷ (2 × required total + preferred
   total). `bandOf` labels it (80, 60, and 40 are the cut-offs). `scoreGain`
   gives the exact rise in that percentage if the version also showed some
   missing skills, for the suggestion cards. `profileFit` counts the
   Eligibility rows for degree, field, graduation, GPA, and experience that
   the profile meets; it's shown beside the percentage, not inside it.
   `ResumeMatch` shows the ring, the tiles, and the sum, says it isn't an ATS
   score or a hiring prediction, and holds the version picker every resume
   card follows.
3. **Profile skills.** `skillsToOffer` (`src/resume/profile-skills.ts`) lists
   recognized skills from the resume's non-contact sections that the profile
   lacks (case-insensitive). The checklist starts fully ticked; only on
   confirm does `addProfileSkills` (store action) merge the ticked ones with
   `mergeSkills`, which keeps every existing skill and its order and skips
   repeats. The eligibility comparison then uses the updated profile.

## Version recommendation

Status: ✅ implemented (Milestone 5, part 5.3a). A skill-coverage recommendation only: it does not
predict resume quality, ATS results, eligibility, or hiring likelihood, and the UI says so.

1. **Counting.** `recommendResume` (`src/resume/recommend.ts`) runs
   `assessCoverage` for every stored version against the same posting skills
   and keeps one row per version: required and preferred skills detected out
   of the posting's totals, plus each detected skill with its posting and
   first resume excerpt. `mentioned` skills are not counted.
2. **Read issues.** A version with no text gets `readIssue` `no_text` and is
   listed but never ranked (status `no_text` if none can be read). One with no
   detected headings gets `no_sections` and is still ranked, since matching
   uses the whole text.
3. **Ranking.** More required skills detected wins; preferred skills break a
   required tie; then the newest `uploadedAt`; then `id`, so equal timestamps
   still give a stable result. `tieBreak` (`newest | fixed_order`) and
   `tiedWith` let the card state the tie.
4. **Reasons.** Plain sentences built only from counts and skill names, in
   "detected" wording; nothing says a skill is missing or lacking.
   `distinguishing` lists skills detected only in the pick, with excerpts. On
   a tie it is empty, because naming only the pick's unique skills would make
   it look better.
5. **Statuses.** `recommended`, `single`, `no_skills` (card hidden), and
   `no_text`. Computed on demand and never stored.
6. **UI.** `VersionRecommendation` sits above `KeywordCoverage`. The selected
   version is held in `ResumeSection`; the recommendation never changes it,
   and **Compare this version** sets it only on click.

## Truthful suggestions

Status: ✅ implemented (Milestone 5, part 5.3b). Suggestions only point to
what the applicant has already shown ApplyWise; nothing is generated.

1. **Input.** `suggestImprovements` (`src/resume/suggestions.ts`) takes the
   posting, every stored version, the chosen version's id, and the profile.
   It runs on demand and stores nothing.
2. **Skills.** Required skills first, then preferred; `mentioned` skills are
   skipped and a skill in both tiers counts once, as required. A skill shown
   in a main section of the chosen version needs nothing. Otherwise the first
   rule that fits gives its one suggestion: `other_section` (only under an
   `other` heading), `contact_only`, `other_version` (contact details in other
   versions don't count; a main-section line is quoted over an `other` one),
   then `profile` (profile entries compared by `canonicalSkill`, ignoring
   case). Anything left goes to `notShown`, which never overlaps suggestions.
3. **Details.** `gpa` needs a posting minimum, a profile GPA that meets it, and
   no GPA in the version (`statesGpa`). `graduation` needs a posting window, a
   profile month inside it, and the version not stating that month
   (`statesMonth`). Both use `src/rules/academic.ts`, the same helpers as the
   eligibility rows, so the two never disagree.
4. **Evidence.** Every suggestion carries the posting line and the
   applicant's own line (resume, with the other version's name, or profile).
5. **Statuses.** `no_text` (chosen version has no readable text),
   `nothing_to_compare` (no skills, GPA minimum, or window in the posting),
   `ready`. `profileUnused` drives a hint to fill in the profile.
6. **UI.** `ResumeSuggestions` sits below `KeywordCoverage` and follows the
   version held in `ResumeSection`.

## AI resume feedback

Status: 🧪 **implemented, not live-verified** (Milestone 5, part 5.4). The
client, request handler, and prompt are unit-tested and a Playwright test
drives the whole flow against an intercepted fake backend. The function has
not been run against the real OpenAI API, so nothing here is claimed
production-ready. Every rule-based resume feature works without it.

1. **Gate.** `feedbackAvailability` (`src/services/resume-feedback.ts`):
   `hidden` without a configured backend, `off` until cloud AI is on and
   consented to (the same gate as job analysis), then `ready`. The UI is one
   quiet row at the bottom of the Suggestions card (`AiFeedback`).
2. **Payload.** `buildFeedbackRequest` (`src/ai/resume-feedback-request.ts`)
   takes the posting's non-heading blocks (redacted as for job analysis), the
   title and company, and the chosen version's sections **except contact**.
   `redactResumeText` replaces emails, phone numbers, and links with
   `[removed]` (skill names such as ASP.NET stay). Sizes are capped
   (`MAX_RESUME_SECTIONS`, `MAX_RESUME_SECTION_CHARS`, `MAX_RESUME_CHARS`,
   `MAX_POSTING_BLOCKS`, `MAX_POSTING_CHARS` in
   `supabase/functions/_shared/resume-feedback-contract.ts`), with a
   `truncated` flag per item and `omittedBlocks`, `omittedSections`, and `removedItems` counts. No profile,
   file, file name, version name, other versions, or form answers.
3. **Preview equals payload.** `FeedbackSession` (its `prepare` step) serializes the request
   once (`serializeFeedbackRequest`). The confirm step's "See exactly what's
   sent" renders `parseFeedbackBody(body)`, and Send transmits that same
   string. Shortened items are labeled.
4. **No stale results.** Each flow is keyed by resume id, the resume file's
   `contentHash`, and the job's `contentHash`. Sends carry a generation number;
   cancel, a different version or posting, a re-read file, or turning cloud AI
   off resets the session, aborts the request, and ignores any late reply.
   `useResumeFeedback` also hides any state whose key doesn't match what's on
   screen. Results live in memory only and are never written to storage.
5. **Edge Function.** `resume-feedback`
   (`supabase/functions/resume-feedback/index.ts`) wraps
   `handleResumeFeedback` (`supabase/functions/_shared/resume-feedback-handler.ts`):
   optional origin allowlist (`ALLOWED_ORIGINS`), JWT verification in
   `supabase/config.toml`, a per-instance rate limit (`RateLimiter`,
   `supabase/functions/_shared/rate-limit.ts`), body size limit
   (`MAX_FEEDBACK_BODY_BYTES`), strict schema validation (extra fields such as
   a profile are rejected; errors return paths, never text), and a 45-second
   timeout. The OpenAI request uses a strict JSON schema and `store: false`;
   the key stays a Supabase secret. Logs hold fixed messages and status codes
   only. Refusals return 422 and invalid output 502.
6. **Verification.** `verifyFeedback` (`src/ai/verify-feedback.ts`) keeps a
   strength, clarify item, or rewording only when its `resumeQuote` is found
   in the sent resume sections **and** its `postingQuote` in the sent posting.
   The overview shows only if a point survives. Dropped items are counted.
7. **Rewrite guard.** `checkRewrite` (`src/ai/rewrite-guard.ts`) compares each
   rewording with the quoted original line and rejects new numbers, amounts,
   or quantity words; new recognized skills; new capitalized names, products,
   acronyms, or credentials; leadership, ownership, scope, outcome, or impact
   wording the original doesn't use; padding; and more than three new content
   words. Accepted rewordings are labeled "Suggested wording · check it's
   accurate before you use it" and are only copied, never applied.

## Application tracker

Status: ✅ implemented (Milestone 6: 6.1 save, status, deadline, notes, resume
used; 6.2 search, filters, sorting, deadline cues, checklist ticks, CSV export;
6.3 change detection on revisit and a history timeline). Everything here is
local; nothing is sent anywhere, and nothing re-checks postings in the
background.

1. **Record.** `SavedJob` (`src/domain/saved-job.ts`) holds the posting's
   canonical URL, a full `JobExtraction` snapshot (so the job stays readable if
   the posting disappears), `status` (the same eight values as the
   application status enum in `supabase/migrations`), a `history` of status
   changes (shown as a timeline), `deadline` with `deadlineSource`
   (`posting` or `user`), `notes` (up to `MAX_NOTES`), and the resume used as
   `{ id, name }`, so a deleted version still reads sensibly. `checklist`
   holds the ids of ticked items from `checklistItems`; records saved before
   6.2 have none, and storage reads fill in an empty list.
2. **Storage.** `src/storage/saved-jobs.ts` keeps records in IndexedDB
   (`savedJobs`, unique index `by-url`) rather than `chrome.storage.local`:
   snapshots are large, and the persisted store is rewritten on every change.
   `saveJob` checks for an existing record and the `MAX_SAVED_JOBS` limit in
   the same transaction as the write, so a double click can't save twice.
   `newSavedJob` takes the posting's deadline only when it is a real date.
   `updateSavedJob` validates edits with `SavedJobEditSchema`, appends to
   `history` only when the status changes, and marks an edited deadline as the
   user's. `setChecklistItem` ticks or unticks one item on its own, so a tick
   never saves half-typed form fields. Storage failures become
   `SavedJobError` messages (`quota`,
   `storage_busy`, `limit_reached`, `not_found`, `invalid`).
3. **Sync between pages.** Every write announces itself on a
   `BroadcastChannel`, and `useSavedJobs` (`src/hooks/use-saved-jobs.ts`)
   reloads on each notice, so saving in the popup updates an open side panel.
   `deleteAllLocalData` deletes the database and announces too.
4. **UI.** `SaveJobButton` sits beside the job title in the side panel header
   and in the popup footer; once saved it reads **Saved** and opens the record
   (`openSavedJob` in the store sets the Saved tab and `ui.savedJobId`).
   `SavedJobsSection` lists saved jobs and offers to save the current page.
   `SavedJobDetail` edits status, deadline, resume used, and notes, ticks
   checklist items, and deletes with a second confirmation. Ticking keeps any
   unsaved typing in the form. The Checklist tab offers the same ticks once
   the scanned job is saved.
5. **Organizing.** `src/lib/tracker.ts` holds the pure logic. `viewSavedJobs`
   searches title, company, and notes (every word must match), filters by
   status, and sorts by last update, deadline (undated last), or company.
   `deadlineCue` counts down in the user's own calendar days ("Due in 3
   days", "Due today", "Deadline passed") only while the status is Interested
   or Preparing; later statuses show the date plainly. `comingUp` lists open
   deadlines within `COMING_UP_DAYS` (14), and `overdue` counts the missed
   ones. `checklistProgress` counts only ticks whose item is still in the
   saved posting's checklist.
6. **CSV export.** `savedJobsCsv` writes one row per job with a UTF-8 byte
   order mark for Excel. Every cell is quoted where needed, and text starting
   with an equals, plus, minus, or at sign, a tab, or a carriage return gets a
   leading apostrophe so spreadsheet apps can't run it as a formula. The file
   is a `Blob` download from the side panel, so the extension needs no extra
   permission.
7. **Change detection.** When the scanned page is a saved posting,
   `PageChanges` (`src/app/sidepanel/PageChanges.tsx`, shown above every tab)
   runs `describeChanges` (`src/lib/job-changes.ts`) on the saved snapshot and
   the new extraction. It compares the displayed field values (title,
   company, location, work arrangement, employment type, deadline, start
   date, duration, pay), the sponsorship label and statements, requirement
   quotes, checklist items, and the remaining description paragraphs, and
   returns plain-language changes with verbatim quotes from each version.
   Spacing differences and a later scan time don't count, and a sentence
   already quoted for a field, requirement, or sponsorship change isn't
   repeated as a description change. **Update saved copy**
   (`updateSavedCopy`) replaces the snapshot, lets a posting-sourced deadline
   follow the posting (a user-entered one stays), keeps status, notes,
   ticks, and resume, and appends to `copyUpdates`. **Keep the old one**
   (`keepSavedCopy`) stores the page's `pageVersion` fingerprint in
   `keptVersion`, so the same version isn't offered again but a later edit
   is.
8. **History.** `timelineEvents` (`src/lib/tracker.ts`) merges the status
   `history` and `copyUpdates` into one list, oldest first, shown on the
   saved job's page.

## Source layout

| Path | Responsibility | Status |
| --- | --- | --- |
| `src/app/popup`, `src/app/sidepanel` | Entry points and screens; side panel sections, settings, profile, and saved job views | ✅ |
| `src/app/background` | Service worker: side panel behavior, store hydration | ✅ |
| `src/app/content` | Content script injected on demand; capture and SPA navigation reports | ✅ |
| `src/app/privacy` | Privacy policy page, rendered from `PRIVACY.md` | ✅ |
| `src/components/ui` | shadcn/ui primitives | ✅ |
| `src/components` | Shared feature components (evidence, badges, states, consent) | ✅ |
| `src/domain` | Zod schemas and types: evidence, job, sponsorship, settings, messages, profile, eligibility, resume, saved job | ✅ |
| `src/extraction` | Platform adapters, JSON-LD, section parsing, field extractors, form scanner | ✅ |
| `src/skills` | Skill collections by industry, recognizers, normalization, profile skill parsing | ✅ (more collections over time) |
| `src/rules` | Deterministic sponsorship and eligibility engines; shared GPA and graduation checks (`src/rules/academic.ts`) | ✅ |
| `src/ai` | Providers, request building and redaction, quote verification, merge logic, resume feedback request, verification, and rewrite guard | 🧪 |
| `src/lib` | Summaries and checklist derivation, tracker search, sorting, deadline cues, history, and CSV export, saved-posting change detection, formatting, hashing, env | ✅ |
| `src/hooks` | React hooks: scan lifecycle, AI analysis, theme, resumes, resume feedback, saved jobs | ✅ |
| `src/services` | Orchestration: scanning, AI analysis, tabs, permissions, data deletion | ✅ (AI analysis 🧪) |
| `src/state` | Zustand store shared by every extension context | ✅ |
| `src/storage` | chrome.storage adapter; IndexedDB database (`src/storage/db.ts`), analysis cache, resume versions, saved jobs | ✅ |
| `src/resume` | File checks, PDF/DOCX text extraction, section detection, keyword coverage, profile skill suggestions, version recommendation, truthful suggestions | ✅ |
| `src/test` | Vitest setup, Chrome API mock, fixtures | ✅ |
| `supabase/functions` | `analyze-job` and `resume-feedback` Edge Functions, shared AI contracts, request handler, rate limiter | 🧪 (not live-verified) |
| `supabase/migrations` | Postgres schema (`profiles`, `saved_jobs`, `applications`) with RLS | 🧱 |
| `fixtures/pages` | Synthetic job pages for each supported platform | ✅ |
| `fixtures/resumes` | Synthetic resume files: valid, scanned, encrypted, corrupted, empty, and unsupported | ✅ |
| `e2e` | Playwright tests that load the built extension against fixture pages | ✅ |
| `scripts` | Build helpers (icon generation, resume fixture generation), store packaging and its checks, store image and README demo capture | ✅ |
| `store` | Chrome Web Store images, plus the Playwright captures that make them and the README demo | ✅ |

## Data model (summary)

- ✅ **Evidence**: `{ text, source, location }` where `source` is one of
  `job_description | structured_data | application_form | page_metadata |
  resume | profile`.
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
  month, GPA and scale, years of experience, skills (standard names, plus
  unrecognized skills kept as typed), and work authorization. Every field is
  nullable or empty.
- ✅ **Eligibility**: per-requirement `met | potential_gap | not_met |
  unknown`, required vs preferred, reasoning, and evidence from both the
  posting and the profile. Overall recommendation `meets | possible_gaps |
  not_met | insufficient`. Computed on demand, not stored.
- ✅ **Resume version**: id, name, file name, format (`pdf | docx`), MIME
  type, size, SHA-256 content hash, upload time, page count, extracted text,
  and sections (`contact | summary | education | experience | projects |
  skills | other`, each with its heading and text). Stored with the original
  file. At most 10 versions of up to 5 MB each.
- ✅ **Keyword coverage**: per skill, name, posting kind, found or missing,
  the posting's evidence, and up to two resume quotes; grouped into required
  and preferred tiers plus uncounted mentions. Computed on demand, not
  stored.
- ✅ **Version recommendation**: one row per version (required and
  preferred detected and total, detected skills with excerpts, read issue),
  the default id, status (`recommended | single | no_skills | no_text`),
  reasons, tie break (`newest | fixed_order`), and distinguishing skills.
  Computed on demand, not stored.
- ✅ **Suggestions**: per posting skill at most one suggestion
  (`contact_only | other_section | other_version | profile`), plus `gpa` and
  `graduation`, each with the posting's evidence and the applicant's own line;
  skills shown nowhere listed separately (`notShown`). Status
  `no_text | nothing_to_compare | ready`. Computed on demand, not stored.
- 🧪 **AI resume feedback**: request (`version`, job title and company,
  posting blocks, resume sections, each with `truncated`, plus omitted and
  removed counts); response (overview, strengths and clarify items with a
  resume quote and a posting quote, rewordings with both quotes). Only
  verified items are shown. Kept in memory, never stored.
- ✅ **Saved job**: id, canonical URL, saved and updated times, a full job
  extraction snapshot (which carries its content hash), status, status
  history, deadline and its source, notes, and the resume used (id and
  name), the ids of ticked checklist items, the times the saved copy was
  updated, and the page version the user chose to keep.

## Storage

| Data | Where | Status |
| --- | --- | --- |
| Settings, consent, UI state, current scan (incl. AI result) | `chrome.storage.local` key `applywise-app`, via the Zustand persist middleware | ✅ |
| Raw AI analyses | IndexedDB `applywise` → `analyses`, keyed `CACHE_VERSION:contentHash`, 7-day TTL | ✅ (filled only when AI 🧪 is on) |
| Applicant profile | `chrome.storage.local` key `applywise-app` (`profile`) | ✅ |
| Saved jobs | IndexedDB `applywise` → `savedJobs` (one record per posting, unique index `by-url`) | ✅ |
| Checklist progress | With each saved job (`checklist`: ticked item ids) | ✅ |
| Resume files and parsed text | IndexedDB `applywise` → `resumes` (one record per version, index `by-hash`) | ✅ |
| AI resume feedback results | Memory only (the side panel's `FeedbackSession`); never persisted | 🧪 |
| Account data (optional sync) | Supabase Postgres behind RLS | 🧱 schema only; sync 🔜 |

**Delete all local data** (`deleteAllLocalData` in
`src/services/data-deletion.ts`) clears `chrome.storage.local`, closes this
page's database connection, deletes the IndexedDB database (cached analyses,
every resume file and its text, and saved jobs), and resets the store.

**IndexedDB versions.** `src/storage/db.ts` opens `applywise` at
`DB_VERSION` 3. Version 1 had only `analyses`, version 2 added `resumes`, and
version 3 adds `savedJobs`. Each upgrade only adds stores, so everything saved
earlier survives. If another page still holds an older version
open, opening fails with `DatabaseBusyError` (shown as "close other ApplyWise
pages") instead of waiting forever. When another context needs to upgrade or
delete the database, the `blocking` handler closes this page's connection.

## Release build

Status: ✅ implemented (Milestone 7).

- **Local-only.** The store version has no backend. `npm run package`
  (`scripts/package.mjs`) clears `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY` for its build, so `env.backendConfigured` is
  false: Settings has no AI section, the consent screen says nothing is
  sent, and the CSP's `connect-src` is `'self'` only.
- **Checks before zipping.** `releaseProblems` (`scripts/release-checks.mjs`)
  rejects a build whose manifest version differs from `package.json`, that
  asks for site access at install, has extra permissions, a `key`, or a
  setting that lets websites message it, whose CSP allows a backend or outside scripts,
  whose service worker loads the content script instead of the background
  script, or that contains source maps, environment files, or a backend address. The
  zip (release/applywise-<version>.zip) uses fixed file dates, so packaging
  the same code in the same folder again gives a byte-identical zip. (The
  bundler's chunk file names depend on the folder, so a checkout elsewhere
  gives the same code under different names.)
- **Service worker entry.** The background script is
  `src/app/background/service-worker.ts`, not `index.ts`. With both it and the
  content script named `index.ts`, CRXJS pointed the service worker at the
  content script, which crashed on start because a worker has no `window`. An
  e2e test (`e2e/foundation.spec.ts`) checks that the background code runs.
- **Store images.** `npm run store:assets` builds the extension like the
  store version but with site access (in its own build folder, never uploaded), then
  `store/capture.spec.ts` drives it over the fixture pages and composes the
  1280×800 screenshots and the 440×280 promo tile (`store/compose.ts`).
- **Listing.** The text, permission justifications, and privacy answers are
  in [`docs/STORE-LISTING.md`](STORE-LISTING.md).

## Milestones

| # | Milestone | Done when | Status |
| --- | --- | --- | --- |
| 1 | Extension foundation | MV3 build loads; popup opens side panel via user action; five side panel sections; shared state survives popup close and restart; consent/onboarding and local-only mode; light/dark theme; unit + Playwright harness | ✅ Done |
| 2 | Extraction | Greenhouse, Lever, Ashby adapters + generic fallback (partial Workday/LinkedIn); field extractors with evidence; waits for async content; detects client-side navigation; reports missing fields; fixture tests | ✅ Done |
| 3 | AI analysis | Deterministic sponsorship engine; Edge Function with strict schema; prompt-injection defenses; quote verification; merge rules; cache + refresh; local-only fallback | ✅ Done (Edge Function not yet live-verified 🧪) |
| 4 | Applicant profiles | Optional profile with skippable sensitive fields; deterministic eligibility engine with reasoning; recommendation + disclaimer | ✅ Done |
| 5 | Resume intelligence | PDF/DOCX upload, parsing, section detection, multi-version management, keyword coverage, explainable recommendation, truthful suggestions, opt-in AI feedback | ✅ Done (AI resume feedback not yet live-verified 🧪) |
| 6 | Application tracker | Saved jobs with statuses, deadlines, notes, search/sort/filter, checklist completion, change detection on revisit | ✅ Done |
| 7 | Quality and release | Accessibility pass, security review, privacy policy, store listing prep, CI | ✅ Done (store submission is the owner's step) |
| 8 | Extraction accuracy | Requirements found without a "Requirements" heading (8.1); not-required form questions and "What we hope you have" headings (8.2) | 🚧 In progress (8.1 and 8.2 done) |
| 9 | Resume experience | Skill match rating, skill chips, numbered suggestions with their exact rise (9.1) | 🚧 In progress (9.1 done) |
