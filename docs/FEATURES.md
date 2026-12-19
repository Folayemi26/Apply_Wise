# ApplyWise features

How each part of ApplyWise behaves, in detail. For a short overview, see the
[README](../README.md); for how it's built, see
[`docs/ARCHITECTURE.md`](ARCHITECTURE.md).

The Chrome Web Store version (1.0.0) is local-only: the AI features described
below (the verified AI summary and [AI feedback](#ai-feedback-optional)) appear
only in builds with a backend configured.

## Popup
- Scans the current tab when you click the ApplyWise icon (after you accept the privacy notice once).
- Shows the company, location, job title, and the **work authorization status** (for example "Sponsorship explicitly unavailable").
- **Posting completeness:** how many of the 8 core details the posting states. This describes the posting, not your eligibility.
- Three quick insights: required qualifications, the deadline, and items to verify.
- **View full analysis** opens the side panel; **Save job** keeps it in the Saved tab; **Re-analyze page** scans again. Light and dark mode toggle.

## Side panel
- Five tabs: **Overview**, **Eligibility**, **Resume**, **Checklist**, **Saved**.
- **Save job** next to the job title (and in the popup) keeps the analyzed posting in the **Saved** tab; it reads **Saved** once it's there.
- **Overview:** a job brief built from the posting (or a verified AI summary when AI is on), core qualifications, role details with "Not stated" for anything missing, responsibilities, and an extraction report.
- **Eligibility:** a **Your fit** card that compares your optional profile with each stated requirement (see below), the sponsorship classification, a breakdown of each work authorization field with its exact quote, the application's screening questions, and the degree, graduation, GPA, experience, and skill requirements.
- **Resume:** upload and manage resume versions, inspect what ApplyWise read from each, see keyword coverage against the scanned posting, see which version to use, and get suggestions (see below). All of this runs in your browser and works offline.
- **Finding requirements:** postings don't always use a "Requirements" heading. ApplyWise also reads headings like "For you", "You", "About you", "What you bring", and "Required" (while "What we hope you have" counts as preferred); lists under unfamiliar headings or none, when most items are worded as requirements ("2+ years of experience…", "Bachelor's degree…"); sentences that state a requirement in plain paragraphs ("Candidates must have…", "Experience with Python is a plus."); and inline labels ("Requirements: …"). Perks ("What's in it for you", "Why you'll love working here"), duties ("You will…"), lists of tools ("Tech stack"), equal-opportunity text, and "no experience required" aren't counted. Each item's source says how it was found, for example *Section "For you" (read as requirements from its wording)*.
- **Checklist:** application materials and questions detected on the posting and the visible application step (uploads with accepted file types, written responses with word limits, links, authorization questions). Each item is **Required**, **Not required**, or **Unclear**. When a form marks its required questions (usually with an asterisk), the unmarked ones are **Not required**, and so are voluntary self-identification questions such as gender, ethnicity, veteran status, and disability. **Unclear** is left for forms that mark nothing. Once the job is saved, tick items off as you prepare.
- **Source** links under each value reveal the verbatim text, where it was found, and how it was extracted.
- **Re-analyze page**, plus a banner when the tab moves to a new page (such as the next application step).
- **Your profile** (from the menu or the Eligibility tab): degree, enrollment, field of study, graduation month, GPA, years of experience, skills, and work authorization status. Every field is optional.
- Settings for theme, automatic scanning, and **Delete all local data**, plus a link to the [privacy policy](../PRIVACY.md), which is also bundled in the extension. Builds with a backend also offer optional cloud AI (job analysis and resume feedback); the Chrome Web Store version (1.0.0) doesn't.

## Eligibility comparison
With a profile saved, the Eligibility tab compares you with each requirement the posting states, using fixed rules:

| Status | Meaning |
| --- | --- |
| Meets | Your profile satisfies the stated requirement |
| Possible gap | It may not match, for example a missing skill, a different field of study, or a preferred item you don't have |
| Doesn't meet | A required item clearly doesn't match, such as a GPA below the minimum or CPT excluded for a CPT applicant |
| Unknown | You left that profile field empty, or the posting's policy is unclear |

The overall result is **Meets stated requirements**, **Possible gaps**, **Doesn't meet a required item**, or **Not enough information**. Missing skills and preferred items are never treated as disqualifying, and each row shows the quote it is based on. It is informational, not an official eligibility or immigration determination.

## Resume versions
The Resume tab opens with how your resume matches the scanned posting, then lists your versions. It keeps up to 10 resume versions in this browser. Reading, comparing, and suggesting all happen here; resume text leaves the browser only if you use the optional [AI feedback](#ai-feedback-optional) and press Send.
- **Upload** a PDF or DOCX up to 5 MB. Files are identified by their content, not their name. Encrypted, damaged, empty, unsupported (including old `.doc`), and duplicate files are refused with a specific message, and so are scanned or image-only PDFs, because ApplyWise doesn't do OCR. If the browser runs out of storage, nothing partial is saved.
- **Rename** or **delete** a version. Deleting removes both the original file and the text read from it.
- **What ApplyWise read** shows the extracted text split into sections (contact, summary, education, experience, projects, skills). Section detection is deliberately conservative: only exact, known heading names start a section, and anything it can't confidently classify is labeled **Other** rather than guessed.
- PDFs are read by pdf.js in a background worker that ships inside the extension; DOCX files by mammoth. Neither is downloaded from the internet.
- **Skill match:** with a posting scanned, the top card rates the chosen version with one percentage and a label (**Strong match** at 80% and up, **Good foundation** from 60%, **Partial match** from 40%, otherwise **Needs work**). The percentage is the share of the posting's recognized required and preferred skills found in the resume's text, with required skills counting twice: 4 of 5 required and 0 of 3 preferred is (2 × 4 + 0) ÷ (2 × 5 + 3) = 62%. Three tiles show the required and preferred counts and **Profile fit**, how many of the posting's degree, field, graduation, GPA, and experience requirements your profile meets (not part of the percentage). **How this is worked out** shows the sum. It isn't an ATS score and doesn't predict your chances of being hired. With more than one version, pick which to rate here; every card below follows it. A posting with no recognized skills gets no rating.
- **Skills in this posting:** chips under **Found in your resume** (green) and **Missing from this version** (amber, tagged Required or Preferred), with a summary such as "Required: 4 of 5 detected · Preferred: 0 of 3 detected". Tap a chip to see the posting's sentence and the resume line (and its section) that mentions the skill. A skill that isn't detected may still be one you have; ApplyWise only checks the resume's text. Both sides use the same skill collections, so wording outside them isn't compared. **Not counted** holds skills the posting only mentions in passing and **Requirements to review yourself**, which quotes any required or preferred requirement that names no recognized skill, so it's never silently dropped; the match card says how many there are.
- **Add these skills to my profile:** lists the recognized skills in the chosen resume that your profile doesn't have yet, all ticked. Untick any you don't want; nothing changes until you press **Add**. Existing profile skills are never removed, and the Eligibility comparison uses the updated list.

## Choosing a version
With a posting scanned and two or more versions, **Which version to use** suggests a default version. It is a **skill-coverage recommendation** only: it doesn't predict resume quality, ATS results, eligibility, or your chances of being hired.
- Every version is checked against the same posting skills with the same skill collections. Versions are ranked by how many **required** skills were detected, then **preferred** skills. Skills only mentioned in passing don't count.
- The card explains the default in plain sentences, for example "4 of 5 required skills detected, more than any other version (next best: 2 of 5)", and names skills detected only in that version. **Show excerpts** gives the posting's sentence and the resume line for each of them. A table lists every version with its Required and Preferred counts.
- If versions tie on both counts, the newest upload is shown as the default (a fixed order if they were uploaded at the same time), and the card says the tie doesn't make it a better resume.
- The suggestion never changes the version you picked in the match card. **Compare this version** switches it only when you click.
- If some requirements name no recognized skill, the card says how many weren't counted and points to **Not counted**.
- A version ApplyWise read no text from is listed but not ranked; one with no detected headings is still ranked on its whole text, with a note. If the posting names no recognized skills, there is no recommendation.

## Suggestions
With a posting scanned, **Suggested improvements** follows the version picked in the match card. It only points to things you've already shown ApplyWise, in another version or in your profile. It never writes resume text, and every suggestion quotes its evidence (**Show evidence**) and is yours to accept or ignore.
- Each suggestion is a numbered card with a short action ("Add Java", "Add your GPA"), where it came from, and, for a missing skill, exactly how much the match percentage would rise (**+15%**). Cards are ordered by that rise, required skills first, with GPA and graduation last. The card header shows the rise if you added them all (**Up to +38%**).
- Each required or preferred posting skill gets at most one suggestion, checked in this order: detected in this version only in your contact details (such as a link); only under a heading ApplyWise doesn't recognize, such as Volunteering; in another version, quoting that version's line; or listed in your profile.
- **GPA:** suggested only when the posting states a minimum, your profile GPA meets it (converted to the posting's scale, the same check Eligibility uses), and this version states no GPA.
- **Graduation date:** suggested only when the posting states a window, your profile's graduation month is inside it, and this version doesn't state that month ("May 2028", "05/2028", and similar).
- Posting skills with no sign in any version or your profile are listed behind one row, **Not in your resumes or profile**, with the note "Only include one if you really have it". They are never phrased as advice.
- With no readable text, no profile, or a posting with nothing to compare, the card says so.

## AI feedback (optional)
Status: 🧪 implemented and tested against a fake backend only; not yet verified against the real AI service.
- Off unless cloud AI is on in Settings. Builds without a backend don't show it at all, and every other resume feature works without it.
- It's a single quiet row at the bottom of **Suggestions**: "Want a second opinion? **Get AI feedback**". Pressing it opens a short confirm step. Nothing is sent until you press **Send**, and every send needs its own confirmation.
- **What's sent:** the chosen version's text **without its contact section**, with emails, phone numbers, and links replaced by "[removed]", plus the posting text, title, and company. Long text is shortened to fixed limits. **See exactly what's sent** shows that payload, built from the exact request body, with shortened parts labeled. Your profile, original resume file, file name, other versions, and form answers are never sent. The AI provider handles what's sent under its own data policies; ApplyWise asks it not to store the response but can't promise what it retains.
- **What you get:** a short overview, up to three points first (**Strength** or **Clarify**, "Show all" for the rest), and suggested rewordings collapsed until opened. Every point quotes both your resume and the posting, and anything whose quotes can't be found in what was sent is left out and counted.
- **Rewordings** are checked against your original line and dropped if they add a number, skill, name, credential, leadership, scope, outcome, or impact your line doesn't have. The ones that pass are labeled "check it's accurate before you use it", and you can copy them; ApplyWise never edits your file.
- Results are kept in memory only. Switching version or posting, cancelling, or turning cloud AI off clears them, and a late reply is ignored.
- No scores, ATS predictions, or hiring odds. AI can be wrong.

## Saved applications
The **Saved** tab is a simple application tracker. Everything stays in this browser and works offline.
- **Save job** keeps a copy of the analysis (title, company, location, requirements, sponsorship wording, materials), so the job stays readable even if the posting is taken down. A posting can only be saved once.
- Each saved job has a **status** (Interested, Preparing, Applied, Online assessment, Interview, Offer, Rejected, Withdrawn), a **deadline** (taken from the posting when it states one, and editable), the **resume used** (one of your resume versions; its name stays even if you later delete that version), and **notes** (up to 5,000 characters).
- The list shows each job's status, deadline, and checklist progress. **Search** by title, company, or notes, **filter** by status, and **sort** by most recently updated, deadline (soonest first), or company.
- **Deadline reminders** show while you haven't applied yet: "Due in 3 days", "Due tomorrow", "Due today", or "Deadline passed". A **Coming up** card lists deadlines in the next two weeks. Once a job is Applied or later, its deadline is shown as a plain date. Reminders appear only inside ApplyWise; there are no browser notifications.
- **Checklist ticks:** tick materials off on the saved job's page or in the Checklist tab ("3 of 9 done"). Ticks save straight away.
- **Export CSV** downloads every saved job (title, company, location, status, deadline, resume used, checklist progress, notes, dates, posting link) as a spreadsheet file. It's made in your browser; nothing is uploaded.
- **Changes on revisit:** when you analyze a saved posting again and the employer has changed it, a card says what changed in plain terms (for example "Deadline changed: Jan 31, 2027 → Feb 14, 2027", sponsorship wording, requirements added or removed), with the wording from your saved copy and from the page now. **Update saved copy** takes the new version and keeps your status, notes, ticks, resume, and any deadline you entered. **Keep the old one** leaves the saved copy as it is and won't ask again unless the page changes once more. ApplyWise only checks when you analyze the page; it never re-checks postings in the background.
- **History:** each saved job's page shows when you saved it, each status change, and each time you updated the saved copy, with dates and times.
- **Open posting** goes back to the original page; **Delete** asks once more before removing it.
- Saving in the popup updates an open side panel straight away. **Delete all local data** removes saved jobs too.

## Skills across industries
Skill recognition isn't limited to software roles. ApplyWise matches postings, resumes, and your profile against modular skill collections: transferable skills (communication, project management, Microsoft Office, and more) plus starter sets for technology, finance, accounting, marketing, consulting, healthcare, and supply chain. All collections are always on, so you never pick an industry and one profile works for postings in any field.
- Synonyms map to one standard name: "JS" is JavaScript, "discounted cash flow" is DCF, "Epic EHR" is EHR.
- The collections are starter sets, not exhaustive lists. A requirement that names nothing they recognize is listed for you to review, never discarded.
- In **Your profile**, skills ApplyWise recognizes are saved under their standard names. Anything else is saved as you typed it, tagged **Unrecognized**, and not compared with postings.
