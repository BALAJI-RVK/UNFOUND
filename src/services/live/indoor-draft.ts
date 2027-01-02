import type { Draft } from '../../demo/store'
import { categories, difficulties, defaultPlace } from '../../demo/store'
import { z } from '../../lib/validation'
import { ownerLabId } from '../../geo/owner-lab'

export type PendingIndoorDraft = { draft: Draft; buildingText: string; floorText: string; customFloor: boolean; confirmClaim: boolean; durationDays: number; savedAt: number }
const key = (user: string, campus: string) => `unfound.indoor-draft.${user}.${campus}`
// Drafts may be incomplete while being edited. Validate their shape on restore.
const pendingSchema = z.object({
  title: z.string().max(80), story: z.string().max(1000), clues: z.array(z.string().max(200)).max(5),
  category: z.enum(categories), difficulty: z.enum(difficulties), anonymous: z.boolean(),
  image: z.string().max(250000), expires: z.number().finite(),
  place: z.object({ mode: z.literal('indoor'), radius: z.number().min(5).max(100),
    building: z.string(), floor: z.string(), room: z.string().max(100), description: z.string().max(300).optional() }),
})
export function readIndoorDraft(user?: string, campus?: string): PendingIndoorDraft | null {
  if (!user || !campus) return null
  try {
    const raw = localStorage.getItem(key(user, campus)); if (!raw) return null
    const saved = JSON.parse(raw) as PendingIndoorDraft
    const age = Date.now() - saved.savedAt
    if (!Number.isFinite(age) || age < 0 || age > 7 * 86400000 ||
      !pendingSchema.safeParse(saved.draft).success || typeof saved.buildingText !== 'string' ||
      typeof saved.floorText !== 'string' || typeof saved.customFloor !== 'boolean') {
      localStorage.removeItem(key(user, campus)); return null
    }
    return { ...saved, draft: { ...saved.draft, place: { ...saved.draft.place,
      center: campus === ownerLabId ? [0, 0] : defaultPlace().center } } }
  } catch { return null }
}
export function saveIndoorDraft(user: string, campus: string, saved: PendingIndoorDraft) {
  try {
    // Pending drafts are scoped to this user and campus and never include a hiding point.
    const { mode, radius, building, floor, room, description } = saved.draft.place
    const draft = { ...saved.draft, place: { mode, radius, building, floor, room, description, center: [0, 0] },
      image: /^data:image\/(webp|jpeg|png);base64,/.test(saved.draft.image) ? saved.draft.image : '' }
    localStorage.setItem(key(user, campus), JSON.stringify({ ...saved, draft })); return true
  } catch { return false }
}
export function clearIndoorDraft(user?: string, campus?: string) {
  if (!user || !campus) return
  try { localStorage.removeItem(key(user, campus)) } catch { /* Storage unavailable. */ }
}
