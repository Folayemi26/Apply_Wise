import { useSyncExternalStore } from 'react'
import { useStore } from 'zustand'
import { type AppState, appStore } from './app-store'

export function useAppStore<T>(selector: (state: AppState) => T): T {
  return useStore(appStore, selector)
}

function subscribeToHydration(onChange: () => void) {
  const stopStart = appStore.persist.onHydrate(onChange)
  const stopFinish = appStore.persist.onFinishHydration(onChange)
  return () => {
    stopStart()
    stopFinish()
  }
}

let hydratedOnce = false

/**
 * False until stored state first loads. Gate writes on it so defaults never
 * overwrite saved data. Later background rehydrations don't flip it back.
 */
export function useHasHydrated(): boolean {
  return useSyncExternalStore(subscribeToHydration, () => {
    if (appStore.persist.hasHydrated()) hydratedOnce = true
    return hydratedOnce
  })
}
