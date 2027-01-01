import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Only the Phase 4A tables exposed directly to authenticated clients.
// RPC types will be generated from the reviewed database after application.
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { user_id: string; display_name: string; avatar_asset_id: string | null; created_at: string; updated_at: string }
        Insert: never
        Update: { display_name?: string }
        Relationships: []
      }
      memberships: {
        Row: { user_id: string; campus_id: string; status: 'pending' | 'verified' | 'suspended'; verified_at: string | null; expires_at: string | null; created_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
let client: SupabaseClient<Database> | undefined
export function getSupabaseClient(): SupabaseClient<Database> | null {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  if (!key.startsWith('sb_publishable_') && !isLegacyAnonKey(key)) throw new Error('A publishable Supabase key is required')
  client ??= createClient<Database>(url, key)
  return client
}
function isLegacyAnonKey(key: string): boolean {
  try {
    const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
    return payload.role === 'anon'
  } catch { return false }
}
