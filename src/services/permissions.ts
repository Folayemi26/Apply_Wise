import type { Platform } from '@/domain/job'

/**
 * Optional, user-granted site access for supported job platforms. With it,
 * the side panel can rescan after navigation without another toolbar click.
 * These must match `optional_host_permissions` in the manifest.
 */
export const PLATFORM_ORIGINS: Record<Exclude<Platform, 'generic'>, { label: string; origins: string[]; host: RegExp }> = {
  greenhouse: { label: 'Greenhouse', origins: ['https://*.greenhouse.io/*'], host: /(^|\.)greenhouse\.io$/ },
  lever: { label: 'Lever', origins: ['https://*.lever.co/*'], host: /(^|\.)lever\.co$/ },
  ashby: { label: 'Ashby', origins: ['https://*.ashbyhq.com/*'], host: /(^|\.)ashbyhq\.com$/ },
  workday: { label: 'Workday', origins: ['https://*.myworkdayjobs.com/*'], host: /(^|\.)myworkdayjobs\.com$/ },
  linkedin: { label: 'LinkedIn', origins: ['https://*.linkedin.com/*'], host: /(^|\.)linkedin\.com$/ },
}

export const OPTIONAL_HOST_PERMISSIONS = Object.values(PLATFORM_ORIGINS).flatMap((p) => p.origins)

export function supportedPlatformFor(url: string | null | undefined) {
  if (!url) return null
  try {
    const { hostname } = new URL(url)
    return Object.values(PLATFORM_ORIGINS).find((platform) => platform.host.test(hostname)) ?? null
  } catch {
    return null
  }
}

/** Must be called from a click handler (Chrome requires a user gesture). */
export function requestPlatformAccess(origins: string[]): Promise<boolean> {
  return chrome.permissions.request({ origins })
}

export function hasPlatformAccess(origins: string[]): Promise<boolean> {
  return chrome.permissions.contains({ origins })
}
