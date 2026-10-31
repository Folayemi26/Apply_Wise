import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { createChromeMock } from './chrome-mock'

const setChrome = () => {
  ;(globalThis as { chrome?: unknown }).chrome = createChromeMock()
}

// Module-level singletons (like appStore) touch chrome.* as soon as they're
// imported, so a mock must exist before test files load.
setChrome()
beforeEach(setChrome)
afterEach(cleanup)
