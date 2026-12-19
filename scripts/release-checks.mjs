// Checks a production build before it is zipped for the Chrome Web Store.
// Pure functions (no file system), so they are unit-tested in release-checks.test.ts.

/** The only permissions the store version may ask for at install. */
export const RELEASE_PERMISSIONS = ['storage', 'sidePanel', 'activeTab', 'scripting']

/**
 * Lists every problem with a built extension, or none.
 * @param {object} input
 * @param {any} input.manifest The parsed dist/manifest.json.
 * @param {string} input.version The version in package.json.
 * @param {{ path: string, text?: string }[]} input.files Every file in the build, with the text of text files.
 * @returns {string[]}
 */
export function releaseProblems({ manifest, version, files }) {
  const problems = []
  const paths = new Set(files.map((file) => file.path))

  if (manifest.manifest_version !== 3) problems.push('manifest_version must be 3')
  if (manifest.version !== version) problems.push(`manifest version ${manifest.version} does not match package.json ${version}`)
  if (manifest.key) problems.push('manifest has a "key" field; the store assigns the extension ID')
  if (manifest.host_permissions?.length) {
    problems.push(`manifest asks for site access at install (host_permissions: ${manifest.host_permissions.join(', ')}); is this the test build?`)
  }
  if (manifest.externally_connectable) problems.push('manifest lets websites or other extensions message ApplyWise (externally_connectable)')
  const permissions = [...(manifest.permissions ?? [])].sort()
  if (permissions.join() !== [...RELEASE_PERMISSIONS].sort().join()) {
    problems.push(`permissions are ${permissions.join(', ') || 'none'}; expected ${RELEASE_PERMISSIONS.join(', ')}`)
  }

  const csp = manifest.content_security_policy?.extension_pages ?? ''
  if (!csp) problems.push('manifest has no content security policy for extension pages')
  else {
    const connect = /connect-src ([^;]*)/.exec(csp)?.[1].trim()
    if (connect !== "'self'") problems.push(`the store version must not connect to a backend (connect-src ${connect ?? 'missing'})`)
    if (!/script-src 'self'(;|$)/.test(csp)) problems.push("script-src must be 'self' only")
  }

  // The service worker must load the background script. A build once loaded the content script
  // there instead (both were named index.ts), and it crashed on start because workers have no window.
  const worker = manifest.background?.service_worker
  const workerFile = files.find((file) => file.path === worker)
  if (!worker) problems.push('manifest has no background service worker')
  else if (!workerFile?.text) problems.push(`service worker ${worker} is missing from the build`)
  else {
    const loaded = [workerFile, ...[...workerFile.text.matchAll(/import\s*['"]\.\/([^'"]+)['"]/g)].map((match) =>
      files.find((file) => file.path === match[1]),
    )]
    if (loaded.some((file) => file?.text?.includes('__applywiseContentLoaded'))) {
      problems.push(`service worker ${worker} loads the content script instead of the background script`)
    }
  }

  for (const icon of Object.values(manifest.icons ?? {})) {
    if (!paths.has(icon)) problems.push(`icon ${icon} is missing from the build`)
  }
  if (!manifest.icons?.['128']) problems.push('manifest has no 128px icon')

  for (const file of files) {
    const name = file.path.split('/').pop() ?? ''
    if (name.endsWith('.map')) problems.push(`source map in the build: ${file.path}`)
    if (name.startsWith('.env')) problems.push(`environment file in the build: ${file.path}`)
    if (file.text?.includes('supabase.co')) problems.push(`backend address in the build: ${file.path}`)
  }
  return problems
}
