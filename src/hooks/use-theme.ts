import { useEffect, useSyncExternalStore } from 'react'
import type { ThemePreference } from '@/domain/settings'
import { useAppStore } from '@/state/use-app-store'

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): 'light' | 'dark' {
  if (preference === 'system') return prefersDark ? 'dark' : 'light'
  return preference
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function subscribeToScheme(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** The theme actually shown, following the OS in "system" mode. */
export function useResolvedTheme(): 'light' | 'dark' {
  const preference = useAppStore((s) => s.settings.theme)
  const prefersDark = useSyncExternalStore(subscribeToScheme, () => window.matchMedia(DARK_QUERY).matches)
  return resolveTheme(preference, prefersDark)
}

/** Applies the saved theme to <html> and follows OS changes in "system" mode. */
export function useApplyTheme() {
  const preference = useAppStore((s) => s.settings.theme)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.classList.toggle('dark', resolveTheme(preference, media.matches) === 'dark')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [preference])
}
