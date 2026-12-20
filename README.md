# ApplyWise

**Know before you apply.**

ApplyWise is a Chrome extension for international students and early-career applicants. It reads the job posting you have open and tells you what it actually asks for, including what it says about work authorization and visa sponsorship, with the quote behind every answer.

[![A 35-second demo of ApplyWise on a sample job posting: scanning it, the job brief, eligibility, the resume skill match, the checklist, and saved jobs](docs/images/demo.gif)](docs/images/demo.mp4)

<sub>The demo uses a made-up posting. Click it for the sharper MP4.</sub>

## What it does

Click the ApplyWise icon on a job posting, and the side panel shows five tabs:

- **Overview:** the title, company, location, pay, deadline, and core qualifications, found even when the posting has no "Requirements" heading.
- **Eligibility:** what the posting says about sponsorship, CPT, OPT, citizenship, and clearance, and how your optional profile compares with each stated requirement.
- **Resume:** a skill match rating for your resume (PDF or DOCX), which of the posting's skills it shows, which version fits best, and numbered suggestions that stick to what you've already written.
- **Checklist:** the documents and questions the application asks for, to tick off as you prepare.
- **Saved:** the jobs you're tracking, with status, deadline, notes, and checklist progress, plus CSV export.

Every value links to the text on the page it came from. When the posting doesn't say something, ApplyWise marks it "Not stated" instead of guessing. Results are informational, not legal or immigration advice.

It works best on Greenhouse, Lever, and Ashby job boards, and reads Workday, LinkedIn, and other career pages as well as their layout allows. [`docs/FEATURES.md`](docs/FEATURES.md) describes each feature in detail.

## Privacy

Version 1.0.0, the Chrome Web Store version, works entirely in your browser: no accounts, no analytics, no AI, and nothing is sent to any server. ApplyWise reads a page only when you click its icon, never reads what you type into forms, and **Delete all local data** in Settings removes everything it stored.

- [`PRIVACY.md`](PRIVACY.md): what ApplyWise reads, keeps, and sends.
- [`SECURITY.md`](SECURITY.md): how to report a security problem privately.
- [`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md): the security and privacy review.

## Status

Version 1.0.0 is complete and ready to submit to the Chrome Web Store ([`docs/RELEASE-CHECKLIST.md`](docs/RELEASE-CHECKLIST.md)). The code also includes optional AI job analysis and resume feedback through a Supabase backend; they are off in the store version and have been tested only against a fake backend. Work now continues on extraction accuracy (milestone 8) and the resume experience (milestone 9). The milestones and design are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Try it locally

You need [Node.js](https://nodejs.org) 22 or newer, Git, and Google Chrome.

```bash
git clone https://github.com/Folayemi26/Apply_Wise.git
cd Apply_Wise
npm install
npm run build
```

`npm run build` writes the extension to `dist/`. Chrome can't load the repository folder itself, or GitHub's **Download ZIP**, because they hold source code with no `manifest.json`; it has to be the built `dist` folder. Then:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `dist` folder.
3. Pin ApplyWise from the toolbar's puzzle-piece menu.
4. Open a job posting, click the ApplyWise icon, and accept the privacy notice.

The ApplyWise card should show no **Errors** button. After pulling new code, run `npm run build` again and click the reload icon on the card. Without a backend configured (see [`.env.example`](.env.example)), the AI features are hidden and everything else works offline.

## Development

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript checks |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Builds a test version and runs the Playwright browser tests, including accessibility ([`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md)) and security checks |
| `npm run check` | All of the above |
| `npm run package` | Builds the local-only store version, checks it, and zips it to `release/` |
| `npm run store:assets` | Remakes the store screenshots and promo tile in `store/` |
| `npm run demo:video` | Remakes the README demo in `docs/images/` (needs ffmpeg) |

Run `npx playwright install chromium` once before the browser tests. They serve the synthetic pages in [`fixtures/pages`](fixtures/pages) at real job-board addresses and use a fake backend, so no real site or AI service is contacted. GitHub Actions runs the same checks on every pull request and every push to `main` ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Project structure

```
src/        The extension: popup, side panel, content script, extraction, rules, resume tools, storage
supabase/   Optional AI backend (Edge Functions)
e2e/        Playwright browser tests
fixtures/   Synthetic job pages and resume files for tests
store/      Chrome Web Store images, the README demo, and the scripts that make them
scripts/    Icon and fixture generators, store packaging
docs/       Features, architecture, accessibility, security review, store listing, release checklist
```

## Contributing

ApplyWise is created and maintained by [Folayemi26](https://github.com/Folayemi26). Issues and suggestions are welcome through GitHub Issues. Before opening a pull request, run `npm run check`.
