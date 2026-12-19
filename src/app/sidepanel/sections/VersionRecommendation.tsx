import { Award, ChevronDown } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { EvidenceQuote } from '@/components/Evidence'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ResumeSummary } from '@/domain/resume'
import { recommendResume, type VersionRow } from '@/resume/recommend'
import { useAppStore } from '@/state/use-app-store'

const DISCLAIMER =
  "Based only on which of this posting's skills ApplyWise detected in each version's text. It doesn't predict resume quality, ATS results, eligibility, or your chances of being hired."

/**
 * A default resume version for the scanned posting, chosen from skill coverage alone, and why.
 * Shown with two or more versions. It never changes the version picked in the match card; only "Compare this version" does.
 */
export function VersionRecommendation({ resumes, onCompare }: { resumes: ResumeSummary[]; onCompare: (id: string) => void }) {
  const job = useAppStore((s) => s.current.extraction)
  const result = useMemo(() => (job ? recommendResume(job, resumes) : null), [job, resumes])
  const [showExcerpts, setShowExcerpts] = useState(false)
  const excerptsId = useId()

  // Hidden with no scanned posting, or when the posting names no required or preferred skills.
  if (!result || result.status === 'no_skills') return null

  if (result.status === 'no_text') {
    return (
      <Card data-testid="version-recommendation">
        <CardHeader>
          <p className="eyebrow">Skill-coverage recommendation</p>
          <CardTitle>Which version to use</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-[13px]" data-testid="recommendation-no-text">
            ApplyWise couldn't read text from any of your versions, so there's nothing to compare.
          </p>
        </CardContent>
      </Card>
    )
  }

  const pick = result.rows.find((row) => row.id === result.recommendedId)
  if (!pick) return null
  const single = result.status === 'single'
  const showPreferred = pick.preferred.total > 0

  return (
    <Card data-testid="version-recommendation">
      <CardHeader>
        <p className="eyebrow">Skill-coverage recommendation</p>
        <CardTitle>{single ? 'Your resume for this job' : 'Which version to use'}</CardTitle>
        <CardDescription>
          {single ? 'Upload another version to compare skill coverage.' : 'The version that shows the most of this posting’s skills.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-2.5">
          <span aria-hidden className="bg-violet-soft text-violet flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4">
            <Award />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground text-[12px] font-medium">{single ? 'Your version' : 'Suggested default'}</p>
            <p className="text-[15px] font-semibold break-words" data-testid="recommended-name">
              {pick.name}
            </p>
          </div>
        </div>

        <ul className="space-y-1.5 text-[13px] leading-snug" data-testid="recommendation-reasons">
          {result.reasons.map((reason) => (
            <li key={reason} className="flex gap-2">
              <span aria-hidden className="bg-violet mt-[7px] size-1.5 shrink-0 rounded-full" />
              <span className="min-w-0">{reason}</span>
            </li>
          ))}
        </ul>

        {pick.readIssue === 'no_sections' && (
          <p className="text-muted-foreground text-[12.5px] leading-snug" data-testid="pick-no-sections">
            ApplyWise didn't detect section headings in this version, so skills were matched across its whole text.
          </p>
        )}

        {result.tieBreak && (
          <p role="note" className="bg-warning-soft text-warning rounded-lg px-3 py-2 text-[12.5px] leading-snug" data-testid="tie-note">
            {result.tieBreak === 'newest'
              ? 'These versions have the same skill coverage. The newest upload is only the default; compare either one before you choose.'
              : 'These versions have the same skill coverage. One is shown as the default; compare any of them before you choose.'}
          </p>
        )}

        {result.distinguishing.length > 0 && (
          <div>
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2"
              aria-expanded={showExcerpts}
              aria-controls={excerptsId}
              onClick={() => setShowExcerpts(!showExcerpts)}
            >
              <ChevronDown className={showExcerpts ? 'rotate-180' : undefined} /> {showExcerpts ? 'Hide excerpts' : 'Show excerpts'}
            </Button>
            {showExcerpts && (
              <ul id={excerptsId} className="mt-1 space-y-3" data-testid="recommendation-excerpts">
                {result.distinguishing.map((skill) => (
                  <li key={skill.name} className="space-y-1.5" data-testid={`excerpt-${skill.name}`}>
                    <p className="text-[13px] font-semibold">{skill.name}</p>
                    <EvidenceQuote evidence={skill.postingEvidence} />
                    {skill.resumeEvidence && <EvidenceQuote evidence={skill.resumeEvidence} />}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {result.tieBreak && (
          <p className="text-muted-foreground text-[12.5px] leading-snug">Use Compare this version to see the excerpts for each skill.</p>
        )}

        {result.rows.length > 1 && <VersionTable rows={result.rows} pickId={pick.id} showPreferred={showPreferred} />}

        <Button variant="soft" size="sm" onClick={() => onCompare(pick.id)}>
          {single ? 'See keyword coverage' : 'Compare this version'}
        </Button>

        <p className="text-muted-foreground text-[12.5px] leading-snug" data-testid="recommendation-disclaimer">
          {DISCLAIMER}
        </p>
      </CardContent>
    </Card>
  )
}

function VersionTable({ rows, pickId, showPreferred }: { rows: VersionRow[]; pickId: string; showPreferred: boolean }) {
  return (
    <table className="w-full text-[13px]" data-testid="version-table">
      <caption className="sr-only">Skills detected in each version</caption>
      <thead>
        <tr className="text-muted-foreground text-left text-[12px]">
          <th scope="col" className="py-1 pr-2 font-medium">
            Version
          </th>
          <th scope="col" className="px-2 py-1 text-right font-medium">
            Required
          </th>
          {showPreferred && (
            <th scope="col" className="py-1 pl-2 text-right font-medium">
              Preferred
            </th>
          )}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((row) => (
          <tr key={row.id} data-testid="version-row">
            <th scope="row" className="py-1.5 pr-2 text-left font-medium">
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="min-w-0 break-words">{row.name}</span>
                {row.id === pickId && <Badge variant="violet">Default</Badge>}
              </span>
              {row.readIssue === 'no_sections' && (
                <span className="text-muted-foreground block text-[11.5px] font-normal">Headings not detected</span>
              )}
            </th>
            {row.ranked ? (
              <>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {row.required.found}/{row.required.total}
                </td>
                {showPreferred && (
                  <td className="py-1.5 pl-2 text-right tabular-nums">
                    {row.preferred.found}/{row.preferred.total}
                  </td>
                )}
              </>
            ) : (
              <td colSpan={showPreferred ? 2 : 1} className="text-muted-foreground py-1.5 pl-2 text-right text-[12px]">
                No text read, not ranked
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
