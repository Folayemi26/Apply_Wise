import { ArrowLeft, Lock, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { SectionHeader } from '@/components/SectionHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { DegreeLevelSchema } from '@/domain/job'
import { emptyProfile, type Profile, ProfileSchema, WORK_AUTHORIZATION_LABELS, WorkAuthorizationSchema } from '@/domain/profile'
import { isRecognizedSkill, parseProfileSkills } from '@/skills'
import { DEGREE_LABELS } from '@/lib/format'
import { env } from '@/lib/env'
import { useAppStore } from '@/state/use-app-store'

/** Form values as typed. Empty strings mean "not set". */
interface Draft {
  degreeLevel: string
  currentlyEnrolled: string
  fieldsOfStudy: string
  graduation: string
  gpa: string
  gpaScale: string
  yearsExperience: string
  skills: string
  workAuthorization: string
}

function toDraft(profile: Profile): Draft {
  return {
    degreeLevel: profile.degreeLevel ?? '',
    currentlyEnrolled: profile.currentlyEnrolled === null ? '' : profile.currentlyEnrolled ? 'yes' : 'no',
    fieldsOfStudy: profile.fieldsOfStudy.join(', '),
    graduation: profile.graduation ?? '',
    gpa: profile.gpa ? String(profile.gpa.value) : '',
    gpaScale: profile.gpa ? String(profile.gpa.scale) : '4',
    yearsExperience: profile.yearsExperience === null ? '' : String(profile.yearsExperience),
    skills: profile.skills.join(', '),
    workAuthorization: profile.workAuthorization ?? '',
  }
}

const number = (text: string) => (text.trim() === '' ? null : Number(text))

/** Known skills become their standard names ("JS" → "JavaScript"); unknown ones are kept as typed. */
const parseSkills = parseProfileSkills

function fromDraft(draft: Draft) {
  const gpa = number(draft.gpa)
  return ProfileSchema.safeParse({
    degreeLevel: draft.degreeLevel || null,
    currentlyEnrolled: draft.currentlyEnrolled === '' ? null : draft.currentlyEnrolled === 'yes',
    fieldsOfStudy: draft.fieldsOfStudy
      .split(',')
      .map((field) => field.trim())
      .filter(Boolean),
    graduation: draft.graduation || null,
    gpa: gpa === null ? null : { value: gpa, scale: number(draft.gpaScale) ?? 4 },
    yearsExperience: number(draft.yearsExperience),
    skills: parseSkills(draft.skills),
    workAuthorization: draft.workAuthorization || null,
  })
}

const FIELD_ERRORS: Record<string, string> = {
  gpa: 'GPA must be between 0 and its scale.',
  yearsExperience: 'Years of experience must be between 0 and 60.',
  graduation: 'Enter the graduation month as month and year.',
}

function errorMessage(path: PropertyKey[]): string {
  return FIELD_ERRORS[String(path[0])] ?? 'Some values are not valid.'
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs leading-snug">{hint}</p>}
    </div>
  )
}

/** Optional applicant profile. Every field can be skipped; nothing leaves the browser. */
export function ProfileView({ onBack }: { onBack: () => void }) {
  const profile = useAppStore((s) => s.profile)
  const updateProfile = useAppStore((s) => s.updateProfile)
  const clearProfile = useAppStore((s) => s.clearProfile)
  const [draft, setDraft] = useState<Draft>(() => toDraft(profile))
  const [saved, setSaved] = useState(false)

  const set = (key: keyof Draft) => (event: { target: { value: string } }) => {
    setDraft((current) => ({ ...current, [key]: event.target.value }))
    setSaved(false)
  }
  const parsed = fromDraft(draft)
  const skills = parseSkills(draft.skills)

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
        <ArrowLeft /> Back
      </Button>
      <SectionHeader eyebrow="Optional" title="Your profile" focusOnMount />
      <p className="text-muted-foreground flex gap-2 text-[13px] leading-snug">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Used only to compare you with a posting's stated requirements. Stored in this browser and never sent
        {env.backendConfigured ? ' to the AI backend' : ' anywhere'}. Skip anything you'd rather not share.
      </p>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!parsed.success) return
          updateProfile(parsed.data)
          setSaved(true)
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Education</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pb-5">
            <Field id="degree" label="Highest degree (completed or in progress)">
              <NativeSelect id="degree" value={draft.degreeLevel} onChange={set('degreeLevel')}>
                <option value="">Prefer not to say</option>
                {DegreeLevelSchema.options.map((level) => (
                  <option key={level} value={level}>
                    {DEGREE_LABELS[level]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="enrolled" label="Currently enrolled">
              <NativeSelect id="enrolled" value={draft.currentlyEnrolled} onChange={set('currentlyEnrolled')}>
                <option value="">Prefer not to say</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </NativeSelect>
            </Field>
            <Field id="fields" label="Field of study" hint="Separate several with commas.">
              <Input id="fields" value={draft.fieldsOfStudy} onChange={set('fieldsOfStudy')} placeholder="Computer Science" />
            </Field>
            <Field id="graduation" label="Graduation (expected or actual)">
              <Input id="graduation" type="month" value={draft.graduation} onChange={set('graduation')} className="w-fit" />
            </Field>
            <div className="flex gap-3">
              <Field id="gpa" label="GPA">
                <Input id="gpa" type="number" inputMode="decimal" min="0" step="0.01" value={draft.gpa} onChange={set('gpa')} className="w-28" />
              </Field>
              <Field id="gpa-scale" label="Out of">
                <Input id="gpa-scale" type="number" inputMode="decimal" min="1" step="0.1" value={draft.gpaScale} onChange={set('gpaScale')} className="w-24" />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Experience and skills</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pb-5">
            <Field id="experience" label="Years of relevant experience" hint="Internships and part-time roles count; leave empty to skip.">
              <Input id="experience" type="number" inputMode="decimal" min="0" step="0.5" value={draft.yearsExperience} onChange={set('yearsExperience')} className="w-28" />
            </Field>
            <Field id="skills" label="Skills" hint="Separate with commas. Recognized skills are compared; others are saved for your reference.">
              <Textarea id="skills" value={draft.skills} onChange={set('skills')} placeholder="Python, SQL, React" />
            </Field>
            {skills.some(isRecognizedSkill) && (
              <div className="flex flex-wrap gap-1.5" data-testid="recognized-skills">
                {skills.filter(isRecognizedSkill).map((skill) => (
                  <Badge key={skill} variant="violet">
                    {skill}
                  </Badge>
                ))}
              </div>
            )}
            {skills.some((skill) => !isRecognizedSkill(skill)) && (
              <div className="space-y-1.5" data-testid="unrecognized-skills">
                <p className="text-muted-foreground text-[12.5px] leading-snug">
                  Not in ApplyWise's skills list yet. Saved, but not compared with postings.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {skills
                    .filter((skill) => !isRecognizedSkill(skill))
                    .map((skill) => (
                      <Badge key={skill} variant="neutral">
                        {skill} <span className="font-normal">· Unrecognized</span>
                      </Badge>
                    ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Work authorization</CardTitle>
            <CardDescription>Compared only with what the posting explicitly says. Not legal or immigration advice.</CardDescription>
          </CardHeader>
          <CardContent className="pb-5">
            <Field id="work-authorization" label="Status in the U.S.">
              <NativeSelect id="work-authorization" value={draft.workAuthorization} onChange={set('workAuthorization')}>
                <option value="">Prefer not to say</option>
                {WorkAuthorizationSchema.options.map((status) => (
                  <option key={status} value={status}>
                    {WORK_AUTHORIZATION_LABELS[status]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </CardContent>
        </Card>

        {!parsed.success && (
          <p role="alert" className="text-destructive text-[13px]">
            {errorMessage(parsed.error.issues[0]?.path ?? [])}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={!parsed.success}>
            Save profile
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              clearProfile()
              setDraft(toDraft(emptyProfile))
              setSaved(false)
            }}
          >
            <Trash2 /> Clear profile
          </Button>
          {saved && (
            <span role="status" className="text-success text-[13px] font-medium">
              Saved
            </span>
          )}
        </div>
      </form>
    </div>
  )
}
