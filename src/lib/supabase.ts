import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

let client: SupabaseClient<Database> | undefined

// The demo never calls this factory.
export function getSupabaseClient(): SupabaseClient<Database> | null {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  if (url !== 'https://zlscqmpfmkfrfjwqifsb.supabase.co') {
    throw new Error('The Supabase URL must match the approved UNFOUND development project')
  }
  if (!key.startsWith('sb_publishable_') && !isLegacyAnonKey(key)) {
    throw new Error('A publishable Supabase key is required')
  }
  client ??= createClient<Database>(url, key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  })
  return client
}

function isLegacyAnonKey(key: string): boolean {
  try {
    const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
    return payload.role === 'anon'
  } catch { return false }
}
