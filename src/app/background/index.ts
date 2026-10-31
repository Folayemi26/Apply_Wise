import { whenHydrated } from '@/state/app-store'

chrome.runtime.onInstalled.addListener(() => {
  // The toolbar button opens the popup; the popup opens the side panel.
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })
})

// Load shared state early so service worker handlers see saved data.
void whenHydrated()
