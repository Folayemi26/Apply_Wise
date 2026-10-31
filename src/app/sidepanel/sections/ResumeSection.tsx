import { FileText, FileUp, KeyRound, Lightbulb, Scale } from 'lucide-react'
import type { ReactNode } from 'react'
import { SectionHeader } from '@/components/SectionHeader'
import { HighlightCard } from '@/components/ui/card'

const PLANNED: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <FileText />, title: 'Keep several versions', text: 'Upload PDF or DOCX resumes and name each one.' },
  { icon: <Scale />, title: 'Compare against this job', text: 'See which required and preferred qualifications each version shows.' },
  { icon: <KeyRound />, title: 'Keyword coverage', text: 'Matched and missing skills, quoted from your resume and the posting.' },
  { icon: <Lightbulb />, title: 'Truthful suggestions', text: 'Ways to surface experience you already have. Never invented credentials.' },
]

/** Resume comparison arrives in Milestone 5; until then, explain what it will do. */
export function ResumeSection() {
  return (
    <>
      <SectionHeader eyebrow="Resume comparison" title="Make your resume stand out" />
      <HighlightCard className="space-y-4 p-5">
        <div className="space-y-1.5">
          <p className="eyebrow">Not available yet</p>
          <p className="display text-[19px] leading-snug">Resume comparison is coming in a later update</p>
          <p className="text-muted-foreground text-[13px] leading-snug">
            No resume has been uploaded or analyzed. When this is ready, your resumes will stay in this browser.
          </p>
        </div>
        <ul className="divide-highlight-border divide-y">
          {PLANNED.map((item) => (
            <li key={item.title} className="flex gap-3 py-3">
              <span aria-hidden className="bg-card text-violet flex size-9 shrink-0 items-center justify-center rounded-xl border [&_svg]:size-[18px]">
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold">{item.title}</span>
                <span className="text-muted-foreground block text-[13px] leading-snug">{item.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </HighlightCard>
      <div className="border-highlight-border text-muted-foreground flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-5 text-[13px] font-medium">
        <FileUp className="size-4" aria-hidden /> Resume upload isn't available yet
      </div>
    </>
  )
}
