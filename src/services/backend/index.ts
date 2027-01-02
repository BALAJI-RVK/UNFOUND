import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../lib/database.types'

type Client = SupabaseClient<Database>
type RpcJson = { [key: string]: Json | undefined }
export type ImageKind = 'treasure-photos' | 'discovery-proofs' | 'avatars'
export type TreasureCategory = 'Letters' | 'Stories' | 'Art' | 'Objects'
export type TreasureInput = {
  title: string
  description: string
  category: TreasureCategory
  difficulty: 'Easy' | 'Moderate' | 'Challenging'
  anonymous: boolean
  expires_at: string
  safe_placement_confirmed: true
  clues: string[]
  photo_id?: string
  requires_confirmation?: boolean
  discovery_code_version?: 2
} & (
  | { placement_type: 'outdoor'; zone_preview_id: string }
  | { placement_type: 'indoor'; building_name: string; floor_label: string; indoor_area?: string; indoor_description?: string }
)
export type TreasureListing = {
  id: string; title: string; description: string; category: TreasureCategory
  difficulty: TreasureInput['difficulty']; state: 'active'; expires_at: string
  placement_type: 'outdoor' | 'indoor'; zone_lon: number | null; zone_lat: number | null
  radius: number | null; building_id: string | null; floor_id: string | null; photo_id: string | null
  creator_name: string | null; is_owner: boolean; clues: string[]
}
export type HistoryEntry = { id: string; title: string; state: string; created_at: string; claim_status: string | null; claim_id: string | null }
export type ClaimResult = { ok: true; claim_id: string; status: 'pending' | 'confirmed' } | { ok: false; error: string }

type ResponseData<R> = R extends { data: infer D } ? D : void
async function checked<R extends { error: { message: string } | null; data?: unknown }>(
  operation: PromiseLike<R>,
): Promise<ResponseData<R>> {
  const result = await operation
  if (result.error) throw new Error(result.error.message)
  return result.data as ResponseData<R>
}
function object(value: Json): RpcJson {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Unexpected server response')
  return value
}
function records<T>(values: Json[] | null): T[] {
  if (!values) throw new Error('Unexpected server response')
  return values.map(value => object(value) as unknown as T)
}
function callbackUrl(origin: string): string {
  const base = new URL(origin)
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname))) {
    throw new Error('A secure callback origin is required')
  }
  return new URL('/auth/callback', base.origin).href
}

// This factory is deliberately disconnected from the demo UI. Authorization
// remains in the database RPCs and the trusted image service.
export function createBackendServices(client: Client) {
  return {
    auth: {
      login: (email: string, password: string) => checked(client.auth.signInWithPassword({ email, password })),
      logout: () => checked(client.auth.signOut()),
      restore: () => checked(client.auth.getSession()),
      verifyUser: () => checked(client.auth.getUser()),
      subscribe: (listener: (event: AuthChangeEvent, session: Session | null) => void) =>
        client.auth.onAuthStateChange(listener).data.subscription,
      recover: (email: string, origin: string) =>
        checked(client.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl(origin) })),
      setPassword: (password: string) => checked(client.auth.updateUser({ password })),
      completeCallback: async (url: URL, expectedOrigin: string) => {
        if (url.origin !== new URL(callbackUrl(expectedOrigin)).origin || url.pathname !== '/auth/callback') {
          throw new Error('Unexpected authentication callback')
        }
        if (typeof window !== 'undefined' && window.location.origin === url.origin) {
          window.history.replaceState(null, '', url.pathname)
        }
        const code = url.searchParams.get('code')
        if (code) return checked(client.auth.exchangeCodeForSession(code))
        const token = url.searchParams.get('token_hash')
        const type = url.searchParams.get('type')
        if (token && (type === 'invite' || type === 'recovery')) {
          return checked(client.auth.verifyOtp({ token_hash: token, type }))
        }
        const fragment = new URLSearchParams(url.hash.slice(1))
        const access = fragment.get('access_token')
        const refresh = fragment.get('refresh_token')
        if (access && refresh && ['invite', 'recovery'].includes(fragment.get('type') ?? '')) {
          return checked(client.auth.setSession({ access_token: access, refresh_token: refresh }))
        }
        throw new Error('Invalid authentication callback')
      },
    },
    profile: {
      get: () => checked(client.from('profiles').select('*').maybeSingle()),
      updateName: (userId: string, displayName: string) =>
        checked(client.from('profiles').update({ display_name: displayName }).eq('user_id', userId).select().single()),
      setAvatar: (id: string) => checked(client.rpc('set_profile_avatar', { p_id: id })),
    },
    memberships: {
      mine: () => checked(client.from('memberships').select('*')),
      campuses: () => checked(client.rpc('available_campuses')),
      request: (campus: string) => checked(client.rpc('request_membership', { p_campus: campus })),
      reviewQueue: async (campus: string) => records<{
        user_id: string; display_name: string; status: string; created_at: string
      }>(await checked(client.rpc('membership_review_queue', { p_campus: campus }))),
      review: (campus: string, user: string, status: 'verified' | 'suspended' | 'pending', expires?: string) =>
        checked(client.rpc('admin_set_membership', { p_campus: campus, p_user: user, p_status: status, p_expires: expires })),
      access: (campus: string) => checked(client.rpc('campus_access', { p_campus: campus })),
      buildings: (campus: string) => checked(client.from('buildings').select('id,name').eq('campus_id', campus).eq('approved', true)),
      floors: () => checked(client.from('building_floors').select('id,building_id,label').eq('approved', true)),
    },
    treasures: {
      previewZone: async (campus: string, point: [number, number], radius: number) => {
        const value = await checked(client.rpc('preview_treasure_zone', { p_campus: campus, p_lon: point[0], p_lat: point[1], p_radius: radius }))
        if (!value) return null
        const result = object(value)
        if (typeof result.error === 'string') throw new Error('location:' + result.error)
        if (typeof result.id !== 'string' || typeof result.lon !== 'number' || typeof result.lat !== 'number' || typeof result.radius !== 'number') throw new Error('Unexpected location preview')
        return { id: result.id, center: [result.lon, result.lat] as [number, number], radius: result.radius }
      },
      list: async (campus: string) => records<TreasureListing>(await checked(client.rpc('explore_treasures', { p_campus: campus }))),
      publishOnce: async (campus: string, request: string, input: TreasureInput) => {
        const result = object(await checked(client.rpc('publish_treasure_once', {
          p_campus: campus, p_request: request, p_data: input as unknown as Json,
        })))
        if (typeof result.id !== 'string' || typeof result.discovery_code !== 'string') throw new Error('Unexpected publication response')
        return { id: result.id, discoveryCode: result.discovery_code }
      },
      edit: (id: string, title: string, description: string, clues: string[]) =>
        checked(client.rpc('edit_treasure', { p_treasure: id, p_title: title, p_description: description, p_clues: clues })),
      changeState: (id: string, state: 'missing' | 'expired') =>
        checked(client.rpc('change_treasure_state', { p_treasure: id, p_state: state })),
      history: async (campus: string) =>
        records<HistoryEntry>(await checked(client.rpc('my_treasure_history', { p_campus: campus }))),
      collection: async (campus: string) => records<Record<string, unknown>>(
        await checked(client.rpc('campus_collection', { p_campus: campus }))),
      detail: (id: string) => checked(client.rpc('treasure_detail', { p_id: id })),
      page: async (campus: string, scope: 'all' | 'mine' | 'owned', offset: number) =>
        records<Record<string, unknown>>(await checked(client.rpc('campus_collection_page', {
          p_campus: campus, p_scope: scope, p_offset: offset, p_limit: 50,
        }))),
      campusDetail: (campus: string, id: string) =>
        checked(client.rpc('campus_treasure_detail', { p_campus: campus, p_id: id })),
      stats: (campus: string) => checked(client.rpc('campus_stats', { p_campus: campus })),
    },
    discovery: {
      claim: async (id: string, code: string, proof?: string): Promise<ClaimResult> => {
        const result = object(await checked(client.rpc('claim_treasure', { p_treasure: id, p_code: code, p_proof: proof })))
        if (result.ok === true && typeof result.claim_id === 'string' && (result.status === 'pending' || result.status === 'confirmed')) {
          return { ok: true, claim_id: result.claim_id, status: result.status }
        }
        if (result.ok === false) return { ok: false, error: typeof result.error === 'string' ? result.error : 'Unable to claim treasure' }
        throw new Error('Unexpected claim response')
      },
      pending: async (id: string) => records<{ id: string; proof_id: string | null; created_at: string }>(
        await checked(client.rpc('pending_claims', { p_treasure: id }))),
      confirm: (id: string, accept: boolean) => checked(client.rpc('confirm_claim', { p_claim: id, p_accept: accept })),
    },
    moderation: {
      requestPlace: (campus: string, building: string, floor: string) => checked(client.rpc('request_indoor_place', { p_campus: campus, p_building: building, p_floor: floor })),
      placeQueue: async (campus: string) => records<{ id: string; building: string; floor: string }>(await checked(client.rpc('indoor_place_queue', { p_campus: campus }))),
      reviewPlace: (id: string, approve: boolean) => checked(client.rpc('review_indoor_place', { p_id: id, p_approve: approve })),
      associateBuilding: (campus: string, building: string, lon: number, lat: number, source: string) =>
        checked(client.rpc('associate_building_location', { p_campus: campus, p_building: building, p_lon: lon, p_lat: lat, p_source: source })),
      report: (id: string, reason: 'safety' | 'missing' | 'privacy' | 'abuse' | 'other', details = '') =>
        checked(client.rpc('report_treasure', { p_treasure: id, p_reason: reason, p_details: details })),
      queue: async (campus: string) => records<{
        id: string; treasure_id: string; reason: string; details: string; status: string; created_at: string
      }>(await checked(client.rpc('moderation_queue', { p_campus: campus }))),
      resolve: (id: string, action: 'dismissed' | 'removed', reason: string) =>
        checked(client.rpc('moderate_report', { p_report: id, p_action: action, p_reason: reason })),
    },
    images: {
      upload: (kind: ImageKind, file: Blob) => checked(client.functions.invoke<{
        id: string; width: number; height: number; bytes: number
      }>('image-service/upload', { body: file, headers: { 'x-image-kind': kind, 'Content-Type': 'application/octet-stream' } })),
      access: (id: string) => checked(client.functions.invoke<{ url: string; expiresIn: number }>(
        'image-service/access', { body: { id } })),
    },
  }
}
