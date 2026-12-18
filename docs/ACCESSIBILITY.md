# Accessibility

ApplyWise aims to meet **WCAG 2.2 level AA** in the popup and the side panel,
in both the light and dark themes. This page lists what is checked
automatically, what was checked by hand, and what still needs a person with a
screen reader.

## Checked automatically

`e2e/accessibility.spec.ts` runs [axe](https://github.com/dequelabs/axe-core)
(through `@axe-core/playwright`) against the WCAG 2.0, 2.1 and 2.2 A and AA
rules plus axe's best practices. It runs in CI on every pull request, and any
problem fails the run.

It checks these screens, once in each theme:

| Area | Screens |
| --- | --- |
| Popup | Consent, job preview, a page that can't be analyzed |
| Side panel | Consent; each of the five tabs before a scan and after one (with a profile and a resume, so eligibility, coverage and suggestions are filled in) |
| Menus and views | The open header menu, Your profile (with an unrecognized skill), Settings with the delete confirmation |
| Saved jobs | The saved list, a job's details with a ticked checklist item |
| Change detection | The "posting changed" card, expanded, and its confirmation |

While the header menu is open it hides the rest of the page from screen
readers on purpose (focus stays in the menu until it closes), so on that
screen only the menu itself is checked.

A second test checks keyboard focus:

- Scanning or re-analyzing from the keyboard keeps focus on the scan control,
  even though the button is replaced or disabled while the scan runs.
- The tab panel takes focus after the scan bar and shows a focus ring.
- Opening Settings or Your profile moves focus to that view's title, so screen
  readers announce it. Back returns focus to the menu button.

## Checked by hand (December 2026)

| Check | Result |
| --- | --- |
| Keyboard only: every control reachable with Tab, in reading order | Pass |
| Visible focus ring on every control | Pass (the tab panel had none; fixed) |
| Focus not lost when views change | Pass (three cases fixed; see above) |
| Focus not hidden behind other content | Pass |
| Click and tap targets at least 24 by 24 pixels, or spaced as WCAG allows | Pass |
| Reflow: no sideways scrolling at 320 pixels wide (a 640 pixel side panel at 200% zoom) | Pass on all five tabs |
| Reduced motion: with the system setting on, no animations or transitions run | Pass |
| Status messages ("Saved", "Saved copy updated.", scan progress) are marked for screen readers | Pass in the markup (`role="status"` or a polite live region); confirm with a screen reader (step 6 below) |

## Fixed in Part 7.2

- **Text contrast.** Four text colors were just under the 4.5:1 minimum on
  ApplyWise's tinted cards and badges. They are now slightly deeper (light
  theme) or lighter (dark theme), keeping the same look:

  | Token | Theme | Before | After | Worst pair, after |
  | --- | --- | --- | --- | --- |
  | `--muted-foreground` | Light | `#6b6e85` | `#62657c` | 4.90:1 |
  | `--violet` | Light | `#6b4eff` | `#5a3df0` | 5.36:1 |
  | `--warning` | Light | `#b26a00` | `#955800` | 5.14:1 |
  | `--success` | Light | `#1f8a5b` | `#1a7a50` | 4.76:1 |
  | `--violet` | Dark | `#8b74ff` | `#b8aaff` | 4.69:1 |

- **Dark-theme "Delete everything" button.** White text on the light red was
  2.3:1; the label is now dark (about 6:1).
- **"Unrecognized" skill label.** It was faded to 80% opacity, which dropped
  it below 4.5:1; it now uses the badge's normal text color.
- **Page structure.** The side panel and popup now have a top-level heading
  (the ApplyWise name, or the job title in the popup's job preview) and a
  `main` region around the content. The logo's own label is hidden from
  screen readers where the name is written beside it, so it isn't read twice.
- **Keyboard focus.** The three focus fixes listed under "Checked
  automatically".

## Still to check with a screen reader

These tests can't run a real screen reader. Before a release, spend about ten
minutes with one, using only the keyboard:

1. **Start it.** On a Mac, press Cmd+F5 for VoiceOver. On Windows, install
   [NVDA](https://www.nvaccess.org/) (free). On a Chromebook, press
   Ctrl+Alt+Z for ChromeVox.
2. **Popup.** Open a job posting and press the ApplyWise toolbar icon. The
   job title should be read first, then the insights and the "Open side
   panel" button.
3. **Side panel tabs.** Open the side panel. Press Tab to reach the tabs, then
   the arrow keys to move between them. Each tab's name should be read, then
   "selected".
4. **A tab's content.** Press Tab into a tab's content and use the screen
   reader's heading list (VoiceOver: Ctrl+Option+U; NVDA: Insert+F7). The
   section titles should all be there.
5. **Settings.** Open the "More options" menu and choose Settings. "Settings,
   heading" should be read. Press Back; "More options, button" should be
   read.
6. **Saving a job.** Save a job, change its status and press "Save changes".
   "Saved" should be read without moving focus.

Note anything that is read confusingly or skipped, and it can be fixed in a
follow-up.
