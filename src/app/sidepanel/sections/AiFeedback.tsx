import { Check, ChevronDown, Copy, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'
import type { ResumeFeedbackRequest } from '@shared/resume-feedback-contract.ts'
import { EvidenceQuote } from '@/components/Evidence'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { droppedRewriteCount, type FeedbackPoint, type FeedbackRewrite, type VerifiedFeedback } from '@/ai/verify-feedback'
import type { JobExtraction } from '@/domain/job'
import type { ResumeSummary } from '@/domain/resume'
import { useResumeFeedback } from '@/hooks/use-resume-feedback'
import { useAppStore } from '@/state/use-app-store'

const FIRST_POINTS = 3

/**
 * Optional AI feedback, folded into the bottom of the Suggestions card: one quiet row until asked for.
 * Nothing is sent before the compact confirm step's Send, and results live only in memory.
 */
export function AiFeedback({ resume, job }: { resume: ResumeSummary; job: JobExtraction }) {
  const { available, state, prepare, send, reset } = useResumeFeedback(resume, job)
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen)
  const [unavailable, setUnavailable] = useState(false)

  if (available === 'hidden') return null

  return (
    <section className="space-y-2.5 border-t pt-3" aria-label="AI feedback" data-testid="ai-feedback" data-phase={available === 'off' ? 'off' : state.phase}>
      {available === 'off' ? (
        <p className="text-muted-foreground text-[12.5px] leading-snug" data-testid="ai-feedback-off">
          AI feedback is available when cloud AI is on in{' '}
          <span className="whitespace-nowrap">
            <button type="button" className="text-violet font-medium underline-offset-2 hover:underline" onClick={() => setSettingsOpen(true)}>
              Settings
            </button>
            .
          </span>
        </p>
      ) : state.phase === 'idle' ? (
        <div className="flex flex-wrap items-center gap-x-1.5 text-[13px]">
          <Sparkles className="text-violet size-3.5" aria-hidden />
          <span className="text-muted-foreground">Want a second opinion?</span>
          <button
            type="button"
            className="text-violet font-medium underline-offset-2 hover:underline"
            onClick={() => setUnavailable(!prepare())}
          >
            Get AI feedback
          </button>
          {unavailable && (
            <span className="text-muted-foreground basis-full text-[12.5px]" role="status">
              There's no resume or posting text to send.
            </span>
          )}
        </div>
      ) : state.phase === 'confirm' ? (
        <Confirm request={state.request} onSend={() => void send()} onCancel={reset} />
      ) : state.phase === 'sending' ? (
        <div className="flex items-center gap-2 text-[13px]" role="status">
          <span className="text-muted-foreground">Getting AI feedback…</span>
          <Button variant="ghost" size="sm" onClick={reset}>
            Cancel
          </Button>
        </div>
      ) : state.phase === 'error' ? (
        <div className="space-y-2" role="alert" data-testid="ai-feedback-error">
          <p className="text-[13px]">{state.message}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => prepare()}>
              Try again
            </Button>
            <Button variant="ghost" size="sm" onClick={reset}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : (
        <Results result={state.result} onClear={reset} />
      )}
    </section>
  )
}

function Confirm({ request, onSend, onCancel }: { request: ResumeFeedbackRequest; onSend: () => void; onCancel: () => void }) {
  const [open, setOpen] = useState(false)
  const previewId = useId()
  return (
    <div className="space-y-2.5" data-testid="ai-feedback-confirm">
      <p className="text-[13px] leading-snug">
        Sends this version's text (contact details and links removed) and the posting to ApplyWise's AI service.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onSend}>
          Send
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <button
          type="button"
          className="text-muted-foreground ml-auto flex items-center gap-1 text-[12.5px] hover:underline"
          aria-expanded={open}
          aria-controls={previewId}
          onClick={() => setOpen(!open)}
        >
          See exactly what's sent <ChevronDown className={`size-3.5 ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </div>
      {open && <Preview id={previewId} request={request} />}
    </div>
  )
}

function Truncated() {
  return (
    <Badge variant="warning" className="ml-1.5 align-middle">
      Shortened
    </Badge>
  )
}

/** Rendered from the parsed request body, the same string Send transmits. */
function Preview({ id, request }: { id: string; request: ResumeFeedbackRequest }) {
  const { job, posting, resume } = request
  return (
    <div id={id} className="bg-secondary/60 max-h-80 space-y-3 overflow-y-auto rounded-xl p-3 text-[12px] leading-snug" data-testid="ai-feedback-preview">
      <div className="space-y-1">
        <p className="eyebrow">Job posting</p>
        <p data-testid="preview-job">
          <span className="font-medium">Title:</span> {job.title ?? 'Unknown'} · <span className="font-medium">Company:</span> {job.company ?? 'Unknown'}
        </p>
        <ul className="space-y-1">
          {posting.blocks.map((block, index) => (
            <li key={index} data-testid="preview-posting-block">
              {block.section && <span className="text-muted-foreground">[{block.section}] </span>}
              <span className="whitespace-pre-wrap" data-testid="preview-posting-text">{block.text}</span>
              {block.truncated && <Truncated />}
            </li>
          ))}
        </ul>
        {posting.omittedBlocks > 0 && (
          <p className="text-muted-foreground" data-testid="preview-omitted-blocks">
            {posting.omittedBlocks} more {posting.omittedBlocks === 1 ? 'paragraph isn’t' : 'paragraphs aren’t'} sent (size limit).
          </p>
        )}
      </div>
      <div className="space-y-1">
        <p className="eyebrow">Resume version</p>
        <p className="text-muted-foreground" data-testid="preview-removed">
          Contact section not sent.{' '}
          {resume.removedItems > 0 && `${resume.removedItems} ${resume.removedItems === 1 ? 'email, phone number, or link' : 'emails, phone numbers, or links'} replaced with [removed].`}
        </p>
        <ul className="space-y-2">
          {resume.sections.map((section, index) => (
            <li key={index} data-testid="preview-resume-section">
              <p className="font-medium">
                {section.heading ?? 'Untitled section'}
                {section.truncated && <Truncated />}
              </p>
              <p className="whitespace-pre-wrap" data-testid="preview-resume-text">{section.text}</p>
            </li>
          ))}
        </ul>
        {resume.omittedSections > 0 && (
          <p className="text-muted-foreground" data-testid="preview-omitted-sections">
            {resume.omittedSections} more {resume.omittedSections === 1 ? 'section isn’t' : 'sections aren’t'} sent (size limit).
          </p>
        )}
      </div>
    </div>
  )
}

function Results({ result, onClear }: { result: VerifiedFeedback; onClear: () => void }) {
  const [showAll, setShowAll] = useState(false)
  const [showRewrites, setShowRewrites] = useState(false)
  const rewritesId = useId()
  const points = showAll ? result.points : result.points.slice(0, FIRST_POINTS)
  const droppedRewrites = droppedRewriteCount(result)
  const empty = !result.points.length && !result.rewrites.length

  return (
    <div className="space-y-2.5" data-testid="ai-feedback-results">
      <div className="flex items-center gap-1.5">
        <Sparkles className="text-violet size-3.5" aria-hidden />
        <p className="eyebrow">AI feedback</p>
      </div>
      {empty ? (
        <p className="text-[13px]" data-testid="ai-feedback-empty">
          None of the AI's feedback could be matched to quotes from your resume and the posting, so nothing is shown.
        </p>
      ) : (
        <>
          {result.overview && (
            <p className="text-[13px] leading-snug" data-testid="ai-feedback-overview">
              {result.overview}
            </p>
          )}
          {points.length > 0 && (
            <ul className="divide-y">
              {points.map((point, index) => (
                <PointRow key={index} point={point} />
              ))}
            </ul>
          )}
          {result.points.length > FIRST_POINTS && (
            <button type="button" className="text-violet text-[12.5px] font-medium hover:underline" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all (${result.points.length})`}
            </button>
          )}
          {result.rewrites.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                className="text-violet flex items-center gap-1 text-[12.5px] font-medium hover:underline"
                aria-expanded={showRewrites}
                aria-controls={rewritesId}
                onClick={() => setShowRewrites(!showRewrites)}
              >
                {result.rewrites.length} suggested {result.rewrites.length === 1 ? 'rewording' : 'rewordings'}
                <ChevronDown className={`size-3.5 ${showRewrites ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {showRewrites && (
                <ul id={rewritesId} className="space-y-3" data-testid="ai-feedback-rewrites">
                  {result.rewrites.map((rewrite, index) => (
                    <RewriteRow key={index} rewrite={rewrite} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
      {(result.droppedUnquoted > 0 || droppedRewrites > 0) && (
        <p className="text-muted-foreground text-[12px] leading-snug" data-testid="ai-feedback-dropped">
          {[
            result.droppedUnquoted > 0 &&
              `${result.droppedUnquoted} ${result.droppedUnquoted === 1 ? 'item was' : 'items were'} left out because ${result.droppedUnquoted === 1 ? 'its quotes' : 'their quotes'} couldn't be found.`,
            droppedRewrites > 0 &&
              `${droppedRewrites} ${droppedRewrites === 1 ? 'rewording was' : 'rewordings were'} left out because ${droppedRewrites === 1 ? 'it' : 'they'} added details your line doesn't have.`,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-[12px] leading-snug">AI can be wrong. It doesn't predict ATS results or hiring.</p>
        <Button variant="ghost" size="sm" onClick={onClear}>
          Clear
        </Button>
      </div>
    </div>
  )
}

function PointRow({ point }: { point: FeedbackPoint }) {
  const [open, setOpen] = useState(false)
  const quotesId = useId()
  return (
    <li className="space-y-2 py-2" data-testid="ai-feedback-point" data-kind={point.kind}>
      <div className="flex items-start gap-2">
        <Badge variant={point.kind === 'strength' ? 'success' : 'violet'} className="mt-0.5 shrink-0">
          {point.kind === 'strength' ? 'Strength' : 'Clarify'}
        </Badge>
        <p className="min-w-0 flex-1 text-[13px] leading-snug">{point.text}</p>
        <Button variant="ghost" size="icon-sm" aria-label="Show quotes" aria-expanded={open} aria-controls={quotesId} onClick={() => setOpen(!open)}>
          <ChevronDown className={open ? 'rotate-180' : undefined} />
        </Button>
      </div>
      {open && (
        <div id={quotesId} className="space-y-2 pl-1">
          <EvidenceQuote evidence={point.resume} />
          <EvidenceQuote evidence={point.posting} />
        </div>
      )}
    </li>
  )
}

function RewriteRow({ rewrite }: { rewrite: FeedbackRewrite }) {
  const [copied, setCopied] = useState(false)
  return (
    <li className="space-y-1.5" data-testid="ai-feedback-rewrite">
      <EvidenceQuote evidence={rewrite.original} />
      <div className="border-violet/40 space-y-1 rounded-lg border border-dashed px-3 py-2">
        <p className="text-muted-foreground text-[11px] font-medium">Suggested wording · check it's accurate before you use it</p>
        <p className="text-[13px] leading-snug" data-testid="ai-feedback-suggestion">
          {rewrite.suggestion}
        </p>
        {rewrite.reason && <p className="text-muted-foreground text-[12px] leading-snug">{rewrite.reason}</p>}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(rewrite.suggestion)
              setCopied(true)
            } catch {
              setCopied(false)
            }
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}
        </Button>
        <span className="text-muted-foreground min-w-0 truncate text-[11px]" title={rewrite.posting.text}>
          For: “{rewrite.posting.text}”
        </span>
      </div>
    </li>
  )
}
