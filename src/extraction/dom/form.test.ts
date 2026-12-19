import { describe, expect, it } from 'vitest'
import { scanForm } from './form'

/** Scans a form built from `html` and returns `label: requirement` for each field. */
function scan(html: string): string[] {
  document.body.innerHTML = `<form id="f">${html}</form>`
  return scanForm(document.getElementById('f')!, document).map((field) => `${field.label}: ${field.required}`)
}

describe('required, not required, or unclear', () => {
  it('reads unmarked fields as not required when the form marks its required fields', () => {
    expect(
      scan(`
        <div class="field"><label for="a">Resume<span class="required">*</span></label><input id="a" type="file"></div>
        <div class="field"><label for="b">Website</label><input id="b" type="url"></div>
        <div class="field"><label for="c">Cover letter</label><input id="c" type="file"></div>`),
    ).toEqual(['Resume*: required', 'Website: optional', 'Cover letter: optional'])
  })

  it('counts a required mark on a contact field it skips', () => {
    expect(
      scan(`
        <div class="field"><label for="a">Email</label><input id="a" type="email" required></div>
        <div class="field"><label for="b">Website</label><input id="b" type="url"></div>`),
    ).toEqual(['Website: optional'])
  })

  it('leaves unmarked fields unclear when the form marks nothing', () => {
    expect(
      scan(`
        <div class="field"><label for="a">Resume</label><input id="a" type="file"></div>
        <div class="field"><label for="b">Website</label><input id="b" type="url"></div>`),
    ).toEqual(['Resume: unknown', 'Website: unknown'])
  })

  it('does not count a "* means required" note as a marked field', () => {
    expect(
      scan(`
        <p class="required-note">* indicates a required field</p>
        <div class="field"><label for="a">Website</label><input id="a" type="url"></div>`),
    ).toEqual(['Website: unknown'])
  })

  it("reads Lever's ✱ in the label", () => {
    expect(
      scan(`
        <li class="application-question"><div class="application-label">Resume/CV ✱</div><input name="resume" type="file"></li>
        <li class="application-question"><div class="application-label">Portfolio</div><input name="portfolio" type="text"></li>`),
    ).toEqual(['Resume/CV ✱: required', 'Portfolio: optional'])
  })

  it('reads a marker element beside the label, inside the field', () => {
    expect(
      scan(`
        <div class="field"><label for="a">Resume</label><span class="asterisk">*</span><input id="a" type="file"></div>
        <div class="field"><label for="b">Website</label><input id="b" type="url"></div>`),
    ).toEqual(['Resume: required', 'Website: optional'])
  })

  it("doesn't spread a marker to other questions that share a wrapper", () => {
    expect(
      scan(`
        <li><label for="a">Resume</label><span class="required">*</span><input id="a" type="file">
          <label for="b">Website</label><input id="b" type="url"></li>`),
    ).toEqual(['Resume: unknown', 'Website: unknown'])
  })

  it('reads a label class that draws its asterisk with CSS (Ashby)', () => {
    expect(
      scan(`
        <div class="_fieldEntry_1"><label for="a" class="_heading_1 _required_9x2">Resume</label><input id="a" type="file"></div>
        <div class="_fieldEntry_2"><label for="b" class="_heading_1">Website</label><input id="b" type="url"></div>`),
    ).toEqual(['Resume: required', 'Website: optional'])
  })

  it('reads a required class on a label outside any field wrapper', () => {
    expect(
      scan(`
        <label for="a" class="required">Resume</label><input id="a" type="file">
        <label for="b">Website</label><input id="b" type="url">`),
    ).toEqual(['Resume: required', 'Website: optional'])
  })

  it('reads a required class on a question title that is not a <label>', () => {
    expect(
      scan(`
        <div class="field"><div class="question-title _required_ab12">Resume</div><input name="resume" type="file"></div>
        <div class="field"><div class="question-title">Website</div><input name="website" type="url"></div>`),
    ).toEqual(['Resume: required', 'Website: optional'])
  })

  it('never reads a "not-required" class as a mark', () => {
    expect(
      scan(`<div class="field"><label for="a" class="not-required">Website <span class="not-required">optional</span></label><input id="a" type="url"></div>`),
    ).toEqual(['Website optional: unknown'])
  })

  it('reads self-identification questions as not required even on an unmarked form', () => {
    expect(
      scan(`
        <div class="field"><label for="a">What is your gender?</label><select id="a"><option>Female</option></select></div>
        <div class="field"><label for="b">Are you Hispanic/Latino?</label><select id="b"><option>Yes</option></select></div>
        <div class="field"><label for="c">Veteran Status</label><select id="c"><option>No</option></select></div>
        <div class="field"><label for="d">Why this role?</label><textarea id="d"></textarea></div>`),
    ).toEqual(['What is your gender?: optional', 'Are you Hispanic/Latino?: optional', 'Veteran Status: optional', 'Why this role?: unknown'])
  })

  it('reads questions under a voluntary heading as not required', () => {
    expect(
      scan(`
        <div class="field"><label for="a">Why this role?</label><textarea id="a"></textarea></div>
        <h3>Voluntary Self-Identification</h3>
        <div class="field"><label for="b">How did you hear about us?</label><input id="b"></div>`),
    ).toEqual(['Why this role?: unknown', 'How did you hear about us?: optional'])
  })

  it('keeps an explicit required mark on a self-identification question', () => {
    expect(scan(`<div class="field"><label for="a">Gender*</label><select id="a"><option>Decline</option></select></div>`)).toEqual([
      'Gender*: required',
    ])
  })
})
