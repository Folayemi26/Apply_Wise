const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || null
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || null

/** Build-time configuration. Without a backend, ApplyWise runs in local-only mode. */
export const env = {
  supabaseUrl,
  supabaseAnonKey,
  backendConfigured: Boolean(supabaseUrl && supabaseAnonKey),
} as const
