import { ArrowLeft, ExternalLink, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { SectionHeader } from '@/components/SectionHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { type ThemePreference, ThemePreferenceSchema } from '@/domain/settings'
import { env } from '@/lib/env'
import { deleteAllLocalData } from '@/services/data-deletion'
import { openPrivacyPolicy } from '@/services/tabs'
import { useAppStore } from '@/state/use-app-store'

const THEME_LABELS: Record<ThemePreference, string> = { system: 'Match system', light: 'Light', dark: 'Dark' }

export function SettingsView({ onBack }: { onBack: () => void }) {
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const setCloudAiConsent = useAppStore((s) => s.setCloudAiConsent)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
        <ArrowLeft /> Back
      </Button>
      <SectionHeader eyebrow="Preferences" title="Settings" focusOnMount />

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4 pb-5">
          <Label htmlFor="theme">Theme</Label>
          <NativeSelect
            id="theme"
            value={settings.theme}
            onChange={(e) => updateSettings({ theme: ThemePreferenceSchema.parse(e.target.value) })}
          >
            {ThemePreferenceSchema.options.map((option) => (
              <option key={option} value={option}>
                {THEME_LABELS[option]}
              </option>
            ))}
          </NativeSelect>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Page analysis</CardTitle>
          <CardDescription>Clicking the ApplyWise icon gives it temporary access to that tab only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pb-5">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="scan-on-open" className="leading-snug font-normal">
              Scan the page automatically when I open ApplyWise
            </Label>
            <Switch
              id="scan-on-open"
              checked={settings.scanOnPopupOpen}
              onCheckedChange={(scanOnPopupOpen) => updateSettings({ scanOnPopupOpen })}
            />
          </div>
          {/* Builds without a backend (like the Chrome Web Store version) don't offer AI at all. */}
          {env.backendConfigured && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="cloud-ai" className="leading-snug font-normal">
                  AI analysis (sends job posting text to the ApplyWise backend)
                </Label>
                <Switch
                  id="cloud-ai"
                  checked={settings.aiMode === 'cloud'}
                  onCheckedChange={setCloudAiConsent}
                />
              </div>
              <p className="text-muted-foreground text-xs">
                Job analysis sends only the posting text and visible question labels, with emails and
                phone numbers removed. Resume analysis stays in this browser. With this on, you can also
                ask for AI feedback on one resume version: it sends only the text you preview, after you
                press Send. Your profile, original resume files, other versions, and form answers are
                never sent. The AI provider handles what is sent under its own data policies. Turning
                this off returns to local-only mode.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your data</CardTitle>
          <CardDescription>Delete everything ApplyWise has stored in this browser.</CardDescription>
        </CardHeader>
        <CardContent className="pb-5">
          {confirmingDelete ? (
            <div className="space-y-2">
              <p className="text-sm">This removes your profile, resumes, saved jobs, and settings. It can't be undone.</p>
              <div className="flex gap-2">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={async () => {
                    await deleteAllLocalData()
                    setConfirmingDelete(false)
                  }}
                >
                  Delete everything
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmingDelete(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setConfirmingDelete(true)}>
              <Trash2 /> Delete all local data
            </Button>
          )}
        </CardContent>
      </Card>

      <Button variant="link" size="sm" className="-ml-1 px-1" onClick={openPrivacyPolicy}>
        Privacy policy <ExternalLink aria-hidden />
      </Button>
    </div>
  )
}
