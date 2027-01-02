import type { Treasure } from '../../demo/store'

export function treasureStatusLabel(t: Treasure, now: number) {
  if (t.hidden) return 'Removed'
  if (t.status === 'Missing') return 'Missing'
  if (t.status === 'Expired' || t.status === 'Active' && t.expires <= now) return 'Expired'
  if (t.status === 'Claimed') return 'Discovered'
  if (t.pendingDiscovery) return 'Discovery awaiting confirmation'
  return 'Available'
}
