import { ChevronDown, FileText, FileUp, Lock, Pencil, Trash2, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { SectionHeader } from '@/components/SectionHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { MAX_RESUME_BYTES, MAX_RESUMES, type ResumeSection as Section, type ResumeSummary, SECTION_LABELS } from '@/domain/resume'
import { useResumes } from '@/hooks/use-resumes'
import { detectedKinds } from '@/resume/sections'
import { KeywordCoverage } from './KeywordCoverage'
import { ResumeMatch } from './ResumeMatch'
import { ResumeSuggestions } from './ResumeSuggestions'
import { VersionRecommendation } from './VersionRecommendation'

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * The Resume tab: how the chosen version matches the scanned posting (rating, skills, and numbered
 * suggestions) first, then the versions stored in this browser and exactly what ApplyWise read from each.
 */
export function ResumeSection() {
  const { resumes, loading, reading, error, clearError, upload, rename, remove } = useResumes()
  const inputRef = useRef<HTMLInputElement>(null)
  const matchRef = useRef<HTMLDivElement>(null)
  // Picked in the match card and shared by every card below it; "Compare this version" sets it too.
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const full = resumes.length >= MAX_RESUMES
  const hasResumes = resumes.length > 0

  return (
    <>
      {error && (
        <div role="alert" className="bg-destructive-soft text-destructive flex items-start gap-2 rounded-xl px-3.5 py-3 text-[13px] leading-snug">
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100" onClick={clearError}>
            <X className="size-4" />
          </button>
        </div>
      )}

      {hasResumes && (
        <>
          <SectionHeader eyebrow="Resume" title="Your resume match" />
          <div ref={matchRef} className="scroll-mt-3">
            <ResumeMatch resumes={resumes} selectedId={selectedId} onSelect={setSelectedId} />
          </div>
          <KeywordCoverage resumes={resumes} selectedId={selectedId} />
          <ResumeSuggestions resumes={resumes} selectedId={selectedId} />
          {resumes.length > 1 && (
            <VersionRecommendation
              resumes={resumes}
              onCompare={(id) => {
                setSelectedId(id)
                matchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
            />
          )}
        </>
      )}

      <div className={hasResumes ? 'space-y-4 pt-4' : 'space-y-4'}>
        <SectionHeader
          eyebrow={hasResumes ? 'Your files' : 'Resume'}
          title="Your resume versions"
          action={!loading && <Badge variant="violet">{`${resumes.length} of ${MAX_RESUMES}`}</Badge>}
        />

        {/* Hidden until the stored versions load, so it doesn't flash the empty-state upload panel first. */}
        {!loading && (
          <div
            className={
              hasResumes
                ? 'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-dashed px-4 py-3'
                : 'border-highlight-border space-y-3 rounded-2xl border-2 border-dashed px-4 py-5 text-center'
            }
          >
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              tabIndex={-1}
              aria-label="Resume file"
              data-testid="resume-file-input"
              onChange={async (event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) await upload(file)
              }}
            />
            <Button variant={hasResumes ? 'soft' : 'default'} size={hasResumes ? 'sm' : 'default'} onClick={() => inputRef.current?.click()} disabled={reading !== null || full}>
              <FileUp /> {hasResumes ? 'Upload another version' : 'Upload resume'}
            </Button>
            <p className={hasResumes ? 'text-muted-foreground min-w-0 flex-1 text-[12px] leading-snug' : 'text-muted-foreground text-[12.5px] leading-snug'}>
              {full
                ? `You have ${MAX_RESUMES} versions. Delete one to add another.`
                : `PDF or DOCX, up to ${MAX_RESUME_BYTES / 1024 / 1024} MB. Scanned or image-only PDFs can't be read.`}
            </p>
            {reading && (
              <p role="status" className="basis-full text-[13px] font-medium">
                Reading {reading}…
              </p>
            )}
          </div>
        )}

        <p className="text-muted-foreground flex items-center gap-1.5 text-[12.5px]">
          <Lock className="size-3.5 shrink-0" aria-hidden /> Your files and their text are stored only in this browser. Nothing is sent anywhere.
        </p>

        {!loading && !hasResumes && (
          <p className="text-muted-foreground text-center text-[13px]" data-testid="resume-empty">
            No resumes yet. Upload one to see how it matches the postings you scan.
          </p>
        )}

        <ul className="space-y-3" aria-label="Resume versions">
          {resumes.map((resume) => (
            <li key={resume.id}>
              <ResumeCard resume={resume} onRename={(name) => rename(resume.id, name)} onDelete={() => remove(resume.id)} />
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

function ResumeCard({
  resume,
  onRename,
  onDelete,
}: {
  resume: ResumeSummary
  onRename: (name: string) => Promise<boolean>
  onDelete: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(resume.name)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [open, setOpen] = useState(false)
  const previewId = useId()
  const kinds = detectedKinds(resume.sections)

  const save = async () => {
    if (await onRename(draft)) setEditing(false)
  }

  return (
    <Card data-testid="resume-version" aria-label={resume.name}>
      <CardHeader className="flex-nowrap items-start">
        <span aria-hidden className="bg-violet-soft text-violet flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[18px]">
          <FileText />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          {editing ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void save()
              }}
            >
              <Input
                aria-label="Resume name"
                value={draft}
                maxLength={80}
                autoFocus
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setDraft(resume.name)
                    setEditing(false)
                  }
                }}
                className="h-8"
              />
              <Button type="submit" size="sm">
                Save
              </Button>
            </form>
          ) : (
            <CardTitle className="break-words" data-testid="resume-name">
              {resume.name}
            </CardTitle>
          )}
          <p className="text-muted-foreground text-xs leading-snug">
            <span className="break-all">{resume.fileName}</span> · {formatSize(resume.size)}
            {resume.pageCount ? ` · ${resume.pageCount} ${resume.pageCount === 1 ? 'page' : 'pages'}` : ''} · Added {formatDate(resume.uploadedAt)}
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5" data-testid="resume-kinds">
          {kinds.map((kind) => (
            <Badge key={kind} variant={kind === 'other' ? 'neutral' : 'violet'}>
              {SECTION_LABELS[kind]}
            </Badge>
          ))}
        </div>

        {confirmingDelete ? (
          <div className="space-y-2">
            <p className="text-sm">Delete “{resume.name}”? The file and the text read from it are removed from this browser.</p>
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" onClick={() => void onDelete()}>
                Delete version
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirmingDelete(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" size="sm" aria-expanded={open} aria-controls={previewId} onClick={() => setOpen(!open)}>
              <ChevronDown className={open ? 'rotate-180' : undefined} /> What ApplyWise read
            </Button>
            {!editing && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Rename ${resume.name}`}
                onClick={() => {
                  setDraft(resume.name)
                  setEditing(true)
                }}
              >
                <Pencil /> Rename
              </Button>
            )}
            <Button variant="ghost" size="sm" aria-label={`Delete ${resume.name}`} onClick={() => setConfirmingDelete(true)}>
              <Trash2 /> Delete
            </Button>
          </div>
        )}

        {open && <Preview id={previewId} resume={resume} />}
      </CardContent>
    </Card>
  )
}

function Preview({ id, resume }: { id: string; resume: ResumeSummary }) {
  const hasOther = resume.sections.some((section) => section.kind === 'other')
  return (
    <div id={id} className="space-y-3 border-t pt-3" data-testid="resume-preview">
      <p className="text-muted-foreground text-[12.5px] leading-snug">
        This is the text ApplyWise read from {resume.fileName} ({resume.text.length.toLocaleString()} characters), split where it found
        headings. If something looks wrong here, later comparisons will be wrong too.
        {hasOther && ' Parts marked “Other” couldn’t be confidently classified, so they aren’t treated as experience, skills, or education.'}
      </p>
      <ol className="space-y-3">
        {resume.sections.map((section, index) => (
          <li key={index} className="space-y-1.5" data-testid="resume-section" data-kind={section.kind}>
            <SectionLabel section={section} />
            {section.text ? (
              <pre className="bg-secondary max-h-48 overflow-auto rounded-lg px-3 py-2.5 font-sans text-[12.5px] leading-relaxed whitespace-pre-wrap">
                {section.text}
              </pre>
            ) : (
              <p className="text-muted-foreground text-[12.5px] italic">No text under this heading.</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

function SectionLabel({ section }: { section: Section }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant={section.kind === 'other' ? 'neutral' : 'violet'}>{SECTION_LABELS[section.kind]}</Badge>
      <span className="text-muted-foreground text-xs">{section.heading ? `Heading: “${section.heading}”` : 'Before the first heading'}</span>
    </div>
  )
}
