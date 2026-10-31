import { z } from 'zod'

export const ThemePreferenceSchema = z.enum(['system', 'light', 'dark'])
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>

/**
 * `local`: everything runs in the browser; no network calls.
 * `cloud`: the public job posting text may be sent to the ApplyWise backend
 * for AI analysis. Requires a configured backend and explicit consent.
 */
export const AiModeSchema = z.enum(['local', 'cloud'])
export type AiMode = z.infer<typeof AiModeSchema>

export const SettingsSchema = z.object({
  theme: ThemePreferenceSchema,
  aiMode: AiModeSchema,
  /** Scan the active tab as soon as the popup opens (clicking the icon is the user action). */
  scanOnPopupOpen: z.boolean(),
})
export type Settings = z.infer<typeof SettingsSchema>

export const ConsentSchema = z.object({
  /** When the user accepted the privacy notice and page-analysis consent. */
  pageAnalysisAcceptedAt: z.iso.datetime().nullable(),
  /** When the user agreed to send job posting text to the AI backend. */
  cloudAiAcceptedAt: z.iso.datetime().nullable(),
})
export type Consent = z.infer<typeof ConsentSchema>

export const SECTION_IDS = ['overview', 'eligibility', 'resume', 'checklist', 'saved'] as const
export const SectionIdSchema = z.enum(SECTION_IDS)
export type SectionId = z.infer<typeof SectionIdSchema>

export const defaultSettings: Settings = {
  theme: 'system',
  aiMode: 'local',
  scanOnPopupOpen: true,
}

export const defaultConsent: Consent = {
  pageAnalysisAcceptedAt: null,
  cloudAiAcceptedAt: null,
}
