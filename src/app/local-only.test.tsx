import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConsentGate } from '@/components/ConsentGate'
import { ProfileView } from './sidepanel/ProfileView'
import { SettingsView } from './sidepanel/SettingsView'

const env = vi.hoisted(() => ({ supabaseUrl: null as string | null, supabaseAnonKey: null as string | null, backendConfigured: false }))
vi.mock('@/lib/env', () => ({ env }))

function renderViews(backendConfigured: boolean) {
  env.backendConfigured = backendConfigured
  env.supabaseUrl = backendConfigured ? 'https://test.supabase.co' : null
  env.supabaseAnonKey = backendConfigured ? 'anon' : null
  return render(
    <>
      <SettingsView onBack={() => {}} />
      <ConsentGate />
      <ProfileView onBack={() => {}} />
    </>,
  )
}

// The Chrome Web Store build has no backend, so it must neither offer nor mention AI.
describe('a build without a backend (the store version)', () => {
  it('shows no AI setting and no AI wording', () => {
    const { container } = renderViews(false)
    expect(screen.queryByLabelText(/AI analysis/)).toBeNull()
    expect(container.textContent).not.toMatch(/\bAI\b|backend/)
    expect(screen.getByText('Nothing is sent anywhere: this version works entirely in your browser.')).toBeTruthy()
    expect(container.textContent).toContain('never sent anywhere.')
  })
})

describe('a build with a backend', () => {
  it('offers the AI setting and explains what it sends', () => {
    const { container } = renderViews(true)
    expect(screen.getByLabelText(/AI analysis/)).toBeTruthy()
    expect(container.textContent).toContain('AI is off by default.')
    expect(container.textContent).toContain('never sent to the AI backend.')
  })
})
