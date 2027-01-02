import { z } from '../../lib/validation.ts'
import { categories, difficulties, type Treasure } from '../../demo/store.ts'

const cardSchema = z.object({
  id: z.string().uuid(), title: z.string(), description: z.string(),
  category: z.enum([...categories, 'Ceramic', 'Print', 'Sculpture', 'Metalwork', 'Books']).transform(value =>
    ({ Ceramic: 'Art', Print: 'Art', Sculpture: 'Art', Metalwork: 'Objects', Books: 'Stories' } as const)[value as 'Ceramic' | 'Print' | 'Sculpture' | 'Metalwork' | 'Books'] ?? value as typeof categories[number]),
  difficulty: z.enum(difficulties),
  state: z.enum(['active', 'claimed', 'missing', 'expired']),
  expires_at: z.string(), placement_type: z.enum(['outdoor', 'indoor']),
  zone_lon: z.number().nullable(), zone_lat: z.number().nullable(), radius: z.number().nullable(),
  building_id: z.string().nullable(), floor_id: z.string().nullable(), photo_id: z.string().nullable(),
  building_name: z.string().nullable().optional(), floor_label: z.string().nullable().optional(),
  indoor_area: z.string().nullable().optional(), indoor_description: z.string().nullable().optional(),
  building_lon: z.number().nullable().optional(), building_lat: z.number().nullable().optional(),
  creator_name: z.string().nullable(), is_owner: z.boolean(), clues: z.array(z.string()).nullable(),
  claimed_by_me: z.boolean().optional(), hidden: z.boolean().optional(),
  my_claim_status: z.enum(['pending', 'confirmed', 'rejected']).nullable().optional(),
  requires_confirmation: z.boolean().optional(), has_pending_claim: z.boolean().optional(),
})
export type Card = z.infer<typeof cardSchema>
export const accessSchema = z.object({
  member: z.boolean(), admin: z.boolean(), can_publish: z.boolean(), status: z.string().nullable(),
  publish_reason: z.string().optional(),
})
export const statsSchema = z.object({ created: z.number().int().nonnegative(), discovered: z.number().int().nonnegative() })
export const draftSchema = z.object({
  title: z.string().trim().min(3).max(80),
  story: z.string().trim().min(10).max(1000),
  clues: z.array(z.string().trim().min(1).max(200)).min(1).max(5),
  category: z.enum(categories), difficulty: z.enum(difficulties),
  expires: z.number().refine(n => n > Date.now() && n <= Date.now() + 90 * 86400000, 'Choose a future expiry within 90 days.'),
})
export const parseCards = (rows: unknown[]) => rows.map(row => cardSchema.parse(row))
export type LocationNames = { buildings: { id: string; name: string }[]; floors: { id: string; building_id: string; label: string }[] }
export function cardToTreasure(card: Card, user: string, names: LocationNames, image?: string): Treasure {
  return {
    id: card.id, title: card.title, story: card.description, category: card.category, difficulty: card.difficulty,
    clues: card.clues ?? [], creatorId: card.is_owner ? user : '',
    creatorName: card.creator_name ?? 'Anonymous', anonymous: !card.creator_name,
    image: image || '/artworks/placeholder.svg', code: '', hidden: card.hidden,
    status: ({ active: 'Active', claimed: 'Claimed', missing: 'Missing', expired: 'Expired' } as const)[card.state],
    pendingDiscovery: card.has_pending_claim, requiresConfirmation: card.requires_confirmation, claimStatus: card.my_claim_status,
    expires: Date.parse(card.expires_at),
    place: {
      mode: card.placement_type, center: [card.zone_lon ?? 0, card.zone_lat ?? 0],
      radius: card.radius ?? 0, building: card.building_name ?? names.buildings.find(b => b.id === card.building_id)?.name ?? '',
      floor: card.floor_label ?? names.floors.find(f => f.id === card.floor_id)?.label ?? '', room: card.indoor_area ?? '',
      description: card.indoor_description ?? '',
      buildingPosition: card.building_lon != null && card.building_lat != null ? [card.building_lon, card.building_lat] : undefined,
    },
  }
}
