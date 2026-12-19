import policy from '../../../PRIVACY.md?raw'
import { LogoLockup } from '@/components/Logo'
import { useApplyTheme } from '@/hooks/use-theme'
import { renderMarkdown } from '@/lib/markdown'

/** The privacy policy, bundled with the extension so it always matches this version and works offline. */
export function PrivacyPage() {
  useApplyTheme()
  return (
    <div className="bg-background min-h-screen">
      <header className="border-b">
        <div className="mx-auto flex max-w-2xl items-center px-5 py-4">
          <LogoLockup size={30} />
        </div>
      </header>
      <main
        className={[
          'mx-auto max-w-2xl space-y-4 px-5 py-8 text-[15px] leading-relaxed',
          '[&_h1]:text-[30px] [&_h1]:leading-tight [&_h1]:font-light [&_h1]:tracking-[-0.02em]',
          '[&_h2]:pt-4 [&_h2]:text-[18px] [&_h2]:font-semibold',
          '[&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5',
          '[&_a]:text-violet [&_a]:underline',
        ].join(' ')}
      >
        {renderMarkdown(policy)}
      </main>
    </div>
  )
}
