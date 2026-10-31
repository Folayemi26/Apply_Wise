type ChangeListener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void

/**
 * In-memory stand-in for the parts of the chrome.* API the unit tests touch.
 * Like Chrome, storage.onChanged fires asynchronously and only for values that
 * actually changed.
 */
export function createChromeMock() {
  const data = new Map<string, unknown>()
  const listeners = new Set<ChangeListener>()

  const emit = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (!Object.keys(changes).length) return
    queueMicrotask(() => listeners.forEach((listener) => listener(changes, 'local')))
  }

  const local = {
    async get(keys?: string | string[] | null) {
      const wanted = keys == null ? [...data.keys()] : Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(wanted.filter((k) => data.has(k)).map((k) => [k, structuredClone(data.get(k))]))
    },
    async set(items: Record<string, unknown>) {
      const changes: Record<string, chrome.storage.StorageChange> = {}
      for (const [key, newValue] of Object.entries(items)) {
        const oldValue = data.get(key)
        if (JSON.stringify(oldValue) === JSON.stringify(newValue)) continue
        data.set(key, structuredClone(newValue))
        changes[key] = { oldValue, newValue }
      }
      emit(changes)
    },
    async remove(keys: string | string[]) {
      const changes: Record<string, chrome.storage.StorageChange> = {}
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        if (!data.has(key)) continue
        changes[key] = { oldValue: data.get(key) }
        data.delete(key)
      }
      emit(changes)
    },
  }

  return {
    storage: {
      local,
      onChanged: {
        addListener: (listener: ChangeListener) => listeners.add(listener),
        removeListener: (listener: ChangeListener) => listeners.delete(listener),
      },
    },
  }
}
