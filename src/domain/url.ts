import { z } from 'zod'

/**
 * A web address the extension may store or open: http or https only. Page
 * content supplies these (the posting's address and its canonical link), so
 * other schemes such as `javascript:`, `file:` or `chrome:` are rejected.
 */
export const WebUrlSchema = z.url({ protocol: /^https?$/ })

export function isWebUrl(value: unknown): value is string {
  return WebUrlSchema.safeParse(value).success
}
