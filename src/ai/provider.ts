import { type AiJobAnalysis, AiJobAnalysisSchema, type AnalyzeJobRequest } from '@shared/contract.ts'
import { env } from '@/lib/env'

/** Swappable AI backend. The UI only depends on this interface. */
export interface AnalysisProvider {
  analyze(request: AnalyzeJobRequest): Promise<AiJobAnalysis>
}

export class AnalysisError extends Error {}

/** Calls the `analyze-job` Supabase Edge Function. */
export function createSupabaseProvider(url: string, anonKey: string, fetchImpl: typeof fetch = fetch): AnalysisProvider {
  return {
    async analyze(request) {
      const response = await fetchImpl(`${url.replace(/\/$/, '')}/functions/v1/analyze-job`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        body: JSON.stringify(request),
      })
      if (!response.ok) throw new AnalysisError(`AI analysis failed (${response.status}). Try again later.`)
      // Validate again on the client: the extension never trusts the network.
      return AiJobAnalysisSchema.parse(await response.json())
    },
  }
}

export function defaultProvider(): AnalysisProvider | null {
  return env.supabaseUrl && env.supabaseAnonKey ? createSupabaseProvider(env.supabaseUrl, env.supabaseAnonKey) : null
}
