import { Bookmark, CalendarClock, ListFilter, NotebookPen } from 'lucide-react'
import type { ReactNode } from 'react'
import { SectionHeader } from '@/components/SectionHeader'
import { Card } from '@/components/ui/card'

const PLANNED: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <Bookmark />, title: 'Save opportunities', text: 'Keep the analysis, sponsorship wording, and materials for each job.' },
  { icon: <ListFilter />, title: 'Track your status', text: 'Interested, preparing, applied, online assessment, interview, offer, and more.' },
  { icon: <CalendarClock />, title: 'Deadlines and changes', text: 'See what is due next and get told when a saved posting changes.' },
  { icon: <NotebookPen />, title: 'Notes and resume choice', text: 'Record contacts, notes, and which resume you used.' },
]

/** The tracker arrives in Milestone 6; until then, explain how it will work. */
export function SavedJobsSection() {
  return (
    <>
      <SectionHeader eyebrow="Application tracker" title="Saved applications" />
      <Card className="flex flex-col items-center gap-3 px-5 py-8 text-center">
        <div aria-hidden className="bg-violet-soft text-violet flex size-12 items-center justify-center rounded-2xl">
          <Bookmark className="size-5" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[15px] font-semibold">No saved applications yet</p>
          <p className="text-muted-foreground mx-auto max-w-xs text-[13px] leading-relaxed">
            Saving jobs isn't available in this version. Here's how the tracker will work.
          </p>
        </div>
      </Card>
      <Card className="divide-y px-4">
        {PLANNED.map((item) => (
          <div key={item.title} className="flex gap-3 py-3.5">
            <span aria-hidden className="bg-secondary text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[18px]">
              {item.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold">{item.title}</span>
              <span className="text-muted-foreground block text-[13px] leading-snug">{item.text}</span>
            </span>
          </div>
        ))}
      </Card>
    </>
  )
}
