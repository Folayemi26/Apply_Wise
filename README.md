# ApplyWise

**Know before you apply.**

ApplyWise is a Chrome extension that helps international students and early-career applicants evaluate internships and jobs before spending time on an application. It reads the job posting you have open, pulls out what the employer actually requires, highlights work authorization and sponsorship language, and keeps your applications organized.

Created and maintained by **[Folayemi26](https://github.com/Folayemi26)**.

---

## Why ApplyWise

Eligibility details are often scattered across long job descriptions, vague sponsorship statements, and multi-page application forms. ApplyWise answers five questions:

1. What does this employer actually require?
2. Does this position have work authorization or sponsorship restrictions?
3. How well do I meet the qualifications?
4. Which resume should I use, and what materials must I prepare?
5. How can I save and organize this opportunity?

Every conclusion links back to the exact text on the page that supports it. When the page doesn't say something, ApplyWise tells you it's missing instead of guessing.

## Project status

ApplyWise is being built in milestones. This table reflects what works today.

| Milestone | Scope | Status |
| --- | --- | --- |
| 1. Extension foundation | Manifest V3 build, popup, side panel, shared state, consent, settings, themes | ✅ Done |
| 2. Job extraction | Platform adapters, field extraction with evidence, application form scanning | ✅ Done |
| 3. Sponsorship + AI analysis | Sponsorship classifier, Supabase Edge Function, AI summaries with quote verification | ✅ Done |
| 4. Applicant profile + eligibility | Optional profile, rule-based requirement comparison | ✅ Done |
| 5. Resume intelligence | PDF/DOCX upload, parsing, comparison, resume recommendation | 🔜 In progress (parts 5.1–5.2 of 5: upload, parsing, versions, keyword coverage) |
| 6. Application tracker + checklist | Saved jobs, statuses, deadlines, notes, checklist completion | Planned |
| 7. Quality + release | Accessibility, security review, privacy policy, Chrome Web Store prep | Planned |

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full design and milestone plan.

## What works today

### Popup
- Scans the current tab when you click the ApplyWise icon (after you accept the privacy notice once).
- Shows the company, location, job title, and the **work authorization status** (for example "Sponsorship explicitly unavailable").
- **Posting completeness:** how many of the 8 core details the posting states. This describes the posting, not your eligibility.
- Three quick insights: required qualifications, the deadline, and items to verify.
- **View full analysis** opens the side panel; **Re-analyze page** scans again. Light and dark mode toggle.

### Side panel
- Five tabs: **Overview**, **Eligibility**, **Resume**, **Checklist**, **Saved**. Saved shows an explanatory empty state until its milestone lands.
- **Overview:** a job brief built from the posting (or a verified AI summary when AI is on), core qualifications, role details with "Not stated" for anything missing, responsibilities, and an extraction report.
- **Eligibility:** a **Your fit** card that compares your optional profile with each stated requirement (see below), the sponsorship classification, a breakdown of each work authorization field with its exact quote, the application's screening questions, and the degree, graduation, GPA, experience, and skill requirements.
- **Resume:** upload and manage resume versions, inspect what ApplyWise read from each, and see keyword coverage against the scanned posting (see below).
- **Checklist:** application materials and questions detected on the posting and the visible application step (uploads with accepted file types, written responses with word limits, links, authorization questions).
- **Source** links under each value reveal the verbatim text, where it was found, and how it was extracted.
- **Re-analyze page**, plus a banner when the tab moves to a new page (such as the next application step).
- **Your profile** (from the menu or the Eligibility tab): degree, enrollment, field of study, graduation month, GPA, years of experience, skills, and work authorization status. Every field is optional.
- Settings for theme, automatic scanning, optional AI analysis, and **Delete all local data**.

### Eligibility comparison
With a profile saved, the Eligibility tab compares you with each requirement the posting states, using fixed rules:

| Status | Meaning |
| --- | --- |
| Meets | Your profile satisfies the stated requirement |
| Possible gap | It may not match, for example a missing skill, a different field of study, or a preferred item you don't have |
| Doesn't meet | A required item clearly doesn't match, such as a GPA below the minimum or CPT excluded for a CPT applicant |
| Unknown | You left that profile field empty, or the posting's policy is unclear |

The overall result is **Meets stated requirements**, **Possible gaps**, **Doesn't meet a required item**, or **Not enough information**. Missing skills and preferred items are never treated as disqualifying, and each row shows the quote it is based on. It is informational, not an official eligibility or immigration determination.

### Resume versions
The Resume tab keeps up to 10 resume versions in this browser. Nothing about a resume is sent anywhere.
- **Upload** a PDF or DOCX up to 5 MB. Files are identified by their content, not their name. Encrypted, damaged, empty, unsupported (including old `.doc`), and duplicate files are refused with a specific message, and so are scanned or image-only PDFs, because ApplyWise doesn't do OCR. If the browser runs out of storage, nothing partial is saved.
- **Rename** or **delete** a version. Deleting removes both the original file and the text read from it.
- **What ApplyWise read** shows the extracted text split into sections (contact, summary, education, experience, projects, skills). Section detection is deliberately conservative: only exact, known heading names start a section, and anything it can't confidently classify is labeled **Other** rather than guessed.
- PDFs are read by pdf.js in a background worker that ships inside the extension; DOCX files by mammoth. Neither is downloaded from the internet.
- **Keyword coverage:** with a posting scanned, pick a resume version to see each required and preferred skill the posting names as **Found** or **Missing**, with a summary such as "Required: 4 of 5 found · Preferred: 0 of 3 found". There is no single score. **Show quotes** gives the posting's sentence and the resume line (and its section) that mentions the skill. Skills the posting only mentions in passing are listed but not counted. Both sides use the same skills dictionary, so wording outside it isn't compared.
- **Add these skills to my profile:** lists the recognized skills in the chosen resume that your profile doesn't have yet, all ticked. Untick any you don't want; nothing changes until you press **Add**. Existing profile skills are never removed, and the Eligibility comparison uses the updated list.

Comparing all versions at once, recommending one, and suggestions are not built yet.

### Sponsorship intelligence
ApplyWise classifies only what the posting says explicitly:

| Classification | When |
| --- | --- |
| Sponsorship explicitly available | A sentence offers sponsorship ("visa sponsorship is available", "sponsors H-1B visas") |
| Sponsorship explicitly unavailable | A sentence refuses it ("unable to sponsor", "without the need for current or future sponsorship") |
| Authorization restrictions present | Citizenship, permanent residency, clearance, export control, or CPT/OPT exclusions, with no sponsorship statement |
| Not specified or unclear | Nothing explicit, or contradictory statements (shown as **Needs verification** with every quote) |

It also reports each of these separately, with quotes: current work authorization, future sponsorship, citizenship, permanent authorization, CPT, OPT, STEM OPT, H-1B, security clearance, export control, and the application's screening questions.

Deliberately not inferred: a generic "must be authorized to work" line does not mean "no sponsorship"; a question asking whether you need sponsorship is not a policy; CPT or OPT is never "accepted" just because the posting doesn't forbid it; past hiring of visa holders is not a policy.

### Optional AI analysis
Off by default. When a backend is configured and you turn it on in Settings:
- Only the posting text and visible question labels are sent. Emails and phone numbers are removed first. Your profile, resumes, and form answers are never sent.
- The model must quote the posting for every claim. Any claim whose quote isn't found word for word in the posting is discarded, and the UI shows how many were removed.
- Rule results always win. AI can fill a field the rules left open; if AI disagrees with an explicit rule result, the field shows **Needs verification**.
- Posting text is treated as untrusted data, so instructions hidden in a job description can't steer the analysis.
- Results are cached in your browser for 7 days per version of the posting; **Refresh analysis** re-runs it.

### Extracted fields
Job title, company, job ID, canonical URL, location, employment type, work arrangement, start date, duration, application deadline, salary, education requirements, graduation window, GPA, experience, required and preferred skills, responsibilities, work authorization statements, and application questions and uploads (with required/optional status, accepted file types, and word limits).

## Supported platforms

| Platform | Support | Notes |
| --- | --- | --- |
| Greenhouse (`boards.greenhouse.io`, `job-boards.greenhouse.io`) | Full | Job posting and application form on the same page |
| Lever (`jobs.lever.co`) | Full | Posting page; the separate `/apply` page is scanned as its own page |
| Ashby (`jobs.ashbyhq.com`) | Full | Waits for client-side rendering |
| Workday (`*.myworkdayjobs.com`) | Partial | Job detail pages only; company name usually isn't shown on the page |
| LinkedIn (`linkedin.com/jobs`) | Partial | Job view and search detail pane; Easy Apply forms are not inspected |
| Other company career sites | Partial | Uses schema.org `JobPosting` data when present, otherwise the main page content |

### Known limitations
- Job boards change their page layouts. The adapters are tested against fixture pages modeled on each platform's markup, not live sites, so a selector may need updating after a site redesign.
- Greenhouse postings embedded inside an iframe on a company's own site are not read yet.
- ApplyWise only sees the application step currently on screen. It can't know about later steps until you reach them and rescan.
- If a tab navigates to a different website that ApplyWise has no access to, the "page changed" banner may not appear.
- Dates without a year (for example "Apply by March 1") are marked **Needs verification** rather than guessed.
- Sponsorship rules recognise common English phrasings. Unusual wording falls back to **Not specified**, never to a guess.
- The Edge Function is covered by unit tests of its prompt and parsing logic, but it has not yet been run against the live OpenAI API.
- Resume comparison, saved jobs, and checking off checklist items are not available yet (see the status table).
- Resume text is read from the PDF's text layer. Scanned resumes, unusual layouts (such as multi-column PDFs), and headings outside the known list may be split imperfectly; check **What ApplyWise read**.
- The eligibility comparison only sees requirements the extractor recognized. Skills outside the built-in skills dictionary are not compared.

## Privacy

- **Nothing is read until you ask.** ApplyWise uses Chrome's `activeTab` permission, so it can only read a tab after you click its icon there. It requests no site access at install time.
- **Optional site access.** You can allow automatic rescans on Greenhouse, Lever, Ashby, Workday, or LinkedIn individually. Chrome asks you each time.
- **Form answers stay private.** ApplyWise reads application question labels only, never what you typed. It skips contact fields, hidden fields, and anything asking for passwords, Social Security numbers, passport or ID numbers, dates of birth, or financial details.
- **Local by default.** Everything is stored in your browser, including your optional profile and your resume files and their text, none of which is sent to the AI backend. Settings → Delete all local data removes all of it.
- **AI is opt-in.** With AI on, only the public posting text and question labels are sent, with emails and phone numbers removed. The OpenAI key stays on the server.
- **Not legal advice.** Results are informational and are not an official eligibility or immigration determination. Verify with the employer or your school's designated school official (DSO).

A full privacy policy will be published with Milestone 7.

## Tech stack

| Area | Technology |
| --- | --- |
| Language | TypeScript |
| UI | React, Tailwind CSS, shadcn/ui, Lucide icons |
| Extension | Chrome Manifest V3, Side Panel API, Scripting API, Vite + CRXJS |
| State | Zustand, synced across popup, side panel, and service worker via `chrome.storage` |
| Validation | Zod |
| Storage | Chrome Storage (state and settings), IndexedDB (cached AI analyses, resume files and text) |
| Resume parsing | pdf.js (`pdfjs-dist`) with its worker bundled in the extension, mammoth for DOCX |
| Backend | Supabase Edge Function (`analyze-job`); PostgreSQL schema and Auth are prepared for sync |
| AI | OpenAI Responses API with strict structured outputs, validated with Zod |
| Testing | Vitest (unit), Playwright (browser tests that load the built extension) |

## Getting started

### Prerequisites
- [Node.js](https://nodejs.org/) 20 or newer and npm
- Google Chrome 116 or newer

### Install

```bash
git clone https://github.com/Folayemi26/Apply_Wise.git
```

```bash
cd Apply_Wise
```

```bash
npm install
```

### Build and load in Chrome

```bash
npm run build
```

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist` folder.
4. Pin ApplyWise from the extensions menu, open a job posting, and click the icon.

### Develop with hot reload

```bash
npm run dev
```

Load the `dist` folder as an unpacked extension (same steps as above). Changes to the popup and side panel reload automatically while the dev server runs.

### Environment variables

Copy `.env.example` to `.env`. Both values are optional; without them ApplyWise runs in local-only mode (rules only, no AI).

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | The project's public anon key (safe to bundle) |

### Backend setup (optional AI analysis)

Requires the [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
supabase link --project-ref <your-project-ref>
```

```bash
supabase secrets set OPENAI_API_KEY=<your-openai-key>
```

```bash
supabase functions deploy analyze-job
```

```bash
supabase db push
```

`OPENAI_MODEL` is optional (defaults to `gpt-4.1-mini`). The migration in `supabase/migrations` creates `profiles`, `saved_jobs`, and `applications` with row level security, ready for account sync in a later milestone. Then set the two `VITE_` variables, rebuild, and turn on AI analysis in Settings.

## Testing

| Command | What it runs |
| --- | --- |
| `npm run typecheck` | TypeScript checks |
| `npm test` | Vitest unit tests (extraction rules, adapters against fixtures, shared state, manifest) |
| `npm run test:e2e` | Builds a test version of the extension and runs Playwright browser tests |
| `npm run check` | All of the above |

Before running browser tests for the first time, install Playwright's Chromium:

```bash
npx playwright install chromium
```

The browser tests serve the fixture pages in [`fixtures/pages`](fixtures/pages) at real job-board URLs, so platform adapters see the hostnames they expect. The test build (`dist-e2e/`) grants itself site access because automated tests can't click the toolbar icon, and it points at a fake backend (`.env.e2e`) that the tests intercept, so no real AI calls are made. The production build in `dist/` does neither.

## Project structure

```
src/
  app/
    popup/          Toolbar popup
    sidepanel/      Side panel, sections, settings, profile
    background/     Service worker
    content/        Content script, injected only when you scan
  components/       Shared UI (evidence, states) and shadcn/ui primitives
  domain/           Zod schemas: evidence, jobs, settings, messages, profile, eligibility, resumes
  extraction/       Platform adapters, DOM readers, field rules, skills dictionary
  resume/           Resume file checks, PDF/DOCX text extraction, section detection
  rules/            Sponsorship classification and eligibility engines
  ai/               AI request building, quote verification, merging, provider
  lib/              Summaries, formatting, utilities
  services/         Scanning, permissions, tabs, data deletion
  state/            Zustand store shared by every extension context
  storage/          chrome.storage adapter, IndexedDB database (analysis cache, resumes)
supabase/           Edge Function, shared AI contract, database migration
fixtures/pages/     Synthetic job pages for each supported platform
fixtures/resumes/   Synthetic resume files (from scripts/generate-resume-fixtures.mjs)
e2e/                Playwright tests
docs/               Architecture and milestone plan
```

## Contributing

ApplyWise is developed by [Folayemi26](https://github.com/Folayemi26). Issues and suggestions are welcome through GitHub Issues.

Before opening a pull request, run:

```bash
npm run check
```
