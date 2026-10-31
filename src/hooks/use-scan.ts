import { useCallback, useEffect, useRef } from 'react'
import { isNavigatedMessage } from '@/domain/messages'
import { scanTab } from '@/services/scan'
import { getActiveTab } from '@/services/tabs'
import { appStore } from '@/state/app-store'

/** Scans the active tab and records the result in the shared store. */
export function useScanActiveTab() {
  return useCallback(async () => {
    const tab = await getActiveTab()
    if (!tab) return
    await scanTab(tab)
  }, [])
}

/**
 * Side panel helpers: finishes a scan the popup started but couldn't finish
 * (it closes when the panel opens), and flags results as outdated when the
 * scanned tab navigates, e.g. to the next step of an application.
 */
export function useScanLifecycle() {
  const scan = useScanActiveTab()
  const resumed = useRef(false)

  useEffect(() => {
    if (resumed.current) return
    resumed.current = true
    const { current } = appStore.getState()
    if (current.status === 'scanning' && current.tabId !== null) {
      void chrome.tabs.get(current.tabId).then(scanTab, () => undefined)
    }
  }, [])

  useEffect(() => {
    const onMessage = (message: unknown, sender: chrome.runtime.MessageSender) => {
      if (isNavigatedMessage(message) && sender.tab?.id !== undefined) {
        appStore.getState().markStale(sender.tab.id, message.url)
      }
    }
    const onUpdated = (tabId: number, change: chrome.tabs.OnUpdatedInfo, tab: chrome.tabs.Tab) => {
      if (change.status === 'complete' && tab.url) appStore.getState().markStale(tabId, tab.url)
    }
    chrome.runtime.onMessage.addListener(onMessage)
    chrome.tabs.onUpdated.addListener(onUpdated)
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage)
      chrome.tabs.onUpdated.removeListener(onUpdated)
    }
  }, [])

  return scan
}
