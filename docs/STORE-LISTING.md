# Chrome Web Store listing

Text and answers for the ApplyWise 1.0.0 listing, ready to paste into the
Chrome Web Store Developer Dashboard. The steps around it are in
[`docs/RELEASE-CHECKLIST.md`](RELEASE-CHECKLIST.md).

Version 1.0.0 is **local-only**: it has no AI features and talks to no
server. Everything below is written for that version. If a later version
turns AI on, the privacy answers must change before it is submitted.

## Package

Upload `release/applywise-1.0.0.zip`, made by `npm run package`. The
script builds without a backend and refuses to zip a build that asks for
site access at install, can connect anywhere but itself, contains a backend
address, source maps, or `.env` files, or has a service worker that is
missing or loads the content script (`scripts/release-checks.mjs`).

## Store listing tab

**Name:** ApplyWise

**Summary** (from the manifest, 106 of 132 characters):

> Know before you apply. Evidence-backed job requirements, sponsorship language, and application checklists.

**Category:** Productivity → Workflow & Planning

**Language:** English (United States)

**Description:**

```
ApplyWise reads the job posting you're looking at and tells you what it actually asks for, with the quote behind every answer.

Open a posting, click the ApplyWise icon, and the side panel shows:

• Job brief: title, company, location, pay, deadline, and the key qualifications (even when the posting has no "Requirements" heading), each linked to the text it came from. Anything the posting doesn't say is marked "Not stated", never guessed.
• Eligibility and sponsorship: what the posting says about work authorization, visa sponsorship, CPT, OPT, citizenship, and clearance. Fill in an optional profile and ApplyWise compares it with each stated requirement: degree, graduation date, GPA, experience, and skills.
• Resume: upload your resume versions (PDF or DOCX). ApplyWise rates how well each version shows the posting's skills, with the simple sum behind the rating, shows which skills are found and missing, and suggests what to add, using only what your resumes and profile already say.
• Checklist: the documents and questions the application asks for, such as resume, cover letter, transcript, written answers with word limits, and links. Tick them off as you prepare.
• Saved: keep the jobs you care about with a status, deadline, notes, and checklist progress. Search, filter, sort, and export to CSV.

Works best on Greenhouse, Lever, and Ashby job boards. Workday, LinkedIn, and other career pages are read as well as their layout allows.

Private by design
• Everything stays in your browser. There are no accounts, no analytics, and no ads, and nothing is sent to any server.
• ApplyWise reads a page only when you click its icon (or, on a job site where you chose "Always allow", when you rescan).
• It reads job text and form question labels, never what you type into forms.
• Delete everything at any time from Settings.

ApplyWise is informational. It is not legal or immigration advice; confirm anything important with the employer.
```

**Graphic assets** (made by `npm run store:assets`, committed in `store/`):

| Field | File |
| --- | --- |
| Store icon (128×128) | `public/icons/icon-128.png` |
| Screenshots (1280×800), in this order | `store/screenshots/1-overview.png`, `2-eligibility.png`, `3-resume.png`, `4-checklist.png`, `5-saved.png` |
| Small promo tile (440×280) | `store/promo-tile-440x280.png` |
| Marquee promo tile (1400×560) | Optional; not made |

The screenshots show the real extension running on the synthetic job pages
in `fixtures/pages`, built like the store version (no AI).

## Privacy practices tab

**Single purpose:**

> ApplyWise helps job seekers understand a job posting before they apply: it reads the posting in the current tab and shows its requirements, sponsorship language, and application checklist, compares them with the user's optional profile and resumes, and tracks the jobs the user saves.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `activeTab` | Reads the job posting in the current tab, only after the user clicks the ApplyWise icon. No site access is requested at install. |
| `scripting` | Injects the page reader into that tab, under the `activeTab` grant, to read the posting's text and form question labels. |
| `sidePanel` | Shows the full analysis, resume tools, checklist, and saved jobs in Chrome's side panel. |
| `storage` | Saves the user's settings, optional profile, and last scan in the browser. Resumes and saved jobs are kept in the browser's IndexedDB. Nothing is synced or sent anywhere. |
| Host permissions (optional) | `https://*.greenhouse.io/*`, `https://*.lever.co/*`, `https://*.ashbyhq.com/*`, `https://*.myworkdayjobs.com/*`, `https://*.linkedin.com/*`. Requested only when the user clicks "Always allow on <site>" in the side panel, so the side panel can rescan as they move between postings and application steps without clicking the icon each time. |

**Are you using remote code?** No. All JavaScript is included in the
package, and the extension's Content Security Policy allows only its own
scripts.

**Data usage:**
- What user data do you plan to collect? **None.** ApplyWise 1.0.0 never
  sends user data off the device: the profile, resumes, saved jobs, and
  scanned page text stay in the browser's own storage. Google's
  definition of "collect" covers data transmitted off the device, so no
  data type is checked. Read the form's current wording when you fill it
  in, and stop if it says otherwise.
- Certify all three statements: data is not sold or transferred to third
  parties outside the approved use cases; not used or transferred for
  purposes unrelated to the single purpose; not used or transferred to
  determine creditworthiness or for lending.

**Privacy policy URL:**

```
https://github.com/Folayemi26/Apply_Wise/blob/main/PRIVACY.md
```

This is `PRIVACY.md` on the `main` branch of the public `Apply_Wise`
repository, so it always shows the latest merged version. The repository
must stay public, or the link stops working for reviewers and users.

## Distribution tab

- **Visibility:** Public (or Unlisted to test with a few people first)
- **Regions:** all regions
- **Pricing:** free; no in-app purchases
